import {randomUUID} from 'node:crypto';
import {createAttentionCoverage} from './attention-coverage.mjs';

export const isReviewRequest=text=>/^(?:请|帮我|请帮我)?\s*(?:检查|核对|复查)(?:一下|一遍)?(?:表单|填写|遗漏|漏项)?[。？！!?]?$/u.test(text.trim())
  ||/^(?:please\s+)?(?:check|review)(?:\s+(?:the\s+)?(?:form|missing fields|my entries))?[.!?]?$/i.test(text.trim());

// Local policy only. Page state and optional gaze are not model prompts.
export function createTaskReview({now=Date.now,cooldownMs=20000,idleMs=1800}={}) {
  const attention=createAttentionCoverage({now});
  let snapshot=null,notice=null,boundary=0,lastShown=-Infinity,serial=0;
  const dismissed=new Map(),shown=new Map(),coverage=new Map();let gazeAt=0,previousGaze=0;
  const signature=i=>i.signature||JSON.stringify([i.label,i.problem,i.candidate]);
  const problemText=i=>i.problem==='required_empty'?`「${i.label}」为必填，尚未填写`:`「${i.label}」未通过页面校验`;
  function reset({keepCoverage=false}={}){if(!keepCoverage)attention.reset();attention.lost();snapshot=null;notice=null;boundary=0;lastShown=-Infinity;serial++;dismissed.clear();shown.clear();coverage.clear();gazeAt=previousGaze=0;}
  function issues(requirements=[]) {
    const items=(snapshot?.items||[]).filter(i=>i.problem||i.candidate).map(i=>({...i,level:i.problem?'problem':'review',
      text:i.problem?problemText(i):`请核对「${i.label}」的上传结果`,sources:['page']}));
    for(const m of requirements.slice(0,5)) {
      if(!m.sourceIds?.some(id=>id.startsWith('d'))||items.some(i=>i.label===m.label))continue;
      // An unmatched guide requirement stays unresolved, never "missing".
      items.push({id:'guide:'+m.sourceIds.join('|')+':'+m.label,label:m.label,level:'review',
        text:`请核对指南要求的「${m.label}」`,sources:m.sourceIds,signature:JSON.stringify(m),exposed:false});
    }
    const aggregate=attention.state();
    // Without any coherent on-content record, limited hits cannot distinguish
    // skipped content from an off-content mapping. Suppress gaze-only advice;
    // preserve the measured ledger/heatmap and ordinary page/guide checks.
    const hasCoveredRegion=aggregate.regions.some(r=>r.status==='covered');
    for(const r of hasCoveredRegion?aggregate.regions.filter(r=>r.status==='limited'):[]){
      const members=(snapshot?.items||[]).filter(i=>i.attentionRegion?.id===r.id);
      if(!members.length||members.some(i=>i.empty||i.problem||i.candidate)||items.some(i=>members.some(n=>n.id===i.id)))continue;
      const i=members[0];
      if(dismissed.get(i.id)===signature(i))continue;
      items.push({...i,level:'review',text:`可复查「${r.label}」：关注记录较少`,sources:['page','gaze-aggregate']});
    }
    const live=now()-gazeAt<1500;
    const rank=i=>{if(!live)return 0;const c=coverage.get(i.id);return c&&c.exposedMs>=1500&&c.hitMs<250?1:0;};
    return items.sort((a,b)=>(a.level==='problem'?0:1)-(b.level==='problem'?0:1)||(a.level==='review'?rank(b)-rank(a):0));
  }
  function reconcile(){
    if(!notice||!snapshot)return;
    if(snapshot.observedAt!==undefined&&now()-snapshot.observedAt>5000){notice=null;return;}
    if(notice.pageKey!==snapshot.key||notice.scopeId!==snapshot.scopeId){notice=null;return;}
    if(notice.items.some(i=>i.target&&!snapshot.items.some(n=>n.id===i.id&&signature(n)===signature(i))))notice=null;
    // The cue follows the same live control through scroll and layout changes.
  }
  return {
    reset,
    state(){reconcile();return {notice:notice?structuredClone(notice):null,scope:snapshot?.scope||'unknown',
      unknown:snapshot?.unknown||0,checked:snapshot?.items.length||0,attention:attention.state(),gazeAvailable:attention.state().live||!!gazeAt&&now()-gazeAt<1500};},
    invalidate(){notice=null;serial++;},
    update(next){
      if(snapshot&&(snapshot.key!==next.key||snapshot.scopeId!==next.scopeId))reset({keepCoverage:true});
      snapshot=next;attention.update(next);reconcile();
      for(const [id,c]of coverage)if(!next.items.some(i=>i.id===id&&signature(i)===c.signature))coverage.delete(id);
    },
    select({explicit=false,quiet=false,requirements=[]}={}) {
      if(!snapshot)return null;
      if(!explicit&&(quiet||!snapshot.focused||!snapshot.visible||!snapshot.boundary||snapshot.boundary===boundary
        ||now()-snapshot.lastInputAt<idleMs||now()-lastShown<cooldownMs))return null;
      if(!explicit)boundary=snapshot.boundary;
      let items=issues(requirements);
      if(!explicit)items=items.filter(i=>i.group===snapshot.leftGroup&&i.level==='problem'&&dismissed.get(i.id)!==signature(i)&&shown.get(i.id)!==signature(i));
      if(!explicit&&!items.length)return null;
      const message=items.length?items.slice(0,3).map(i=>i.text).join('；')+(items.length>3?`；另有 ${items.length-3} 项待核对。`:'。'):
        snapshot.scope!=='form'?'当前页面无法确定要检查的表单。':`已检查 ${snapshot.items.length} 项，未发现可检测的必填空项或格式错误。${snapshot.unknown?'部分控件需自行核对。':'内容是否符合要求仍需核对。'}`;
      const instruction=items.length?(items[0].text.length<=110?items[0].text+'。':`有 ${items.length} 项待核对，请查看文字提醒。`):message;
      notice={id:'review-'+randomUUID(),serial:++serial,pageKey:snapshot.key,scopeId:snapshot.scopeId,geometry:snapshot.geometry,
        items, message,instruction,explicit,createdAt:now(),targetId:items.find(i=>i.target)?.id||null};
      for(const i of items)shown.set(i.id,signature(i));
      lastShown=now();return structuredClone(notice);
    },
    dismiss(id){if(notice&&notice.id===id){for(const i of notice.items)dismissed.set(i.id,signature(i));notice=null;serial++;}},
    target(id){reconcile();if(!notice||notice.id!==id)return null;const i=notice.items.find(i=>i.id===notice.targetId);return i?.target?structuredClone(i):null;},
    gaze({frameKey,layoutKey,point,radius,capturedAt}) {
      if(!snapshot||snapshot.frameKey!==frameKey||snapshot.layoutKey!==layoutKey||!snapshot.focused||!snapshot.visible
        ||now()-capturedAt>1000||capturedAt>now()+100){this.signalLost();return false;}
      if(previousGaze&&capturedAt<=previousGaze)return false;
      const elapsed=previousGaze&&capturedAt-previousGaze<=1000?Math.min(500,capturedAt-previousGaze):0;
      previousGaze=capturedAt;gazeAt=now();
      for(const i of snapshot.items.filter(i=>i.exposed)){
        const c=coverage.get(i.id)||{signature:signature(i),exposedMs:0,hitMs:0};c.exposedMs+=elapsed;
        const r=i.rect;if(point[0]-radius>=r.x&&point[0]+radius<=r.right&&point[1]-radius>=r.y&&point[1]+radius<=r.bottom)c.hitMs+=elapsed;
        coverage.set(i.id,c);
      }
      return true;
    },
    coverage:sample=>attention.sample(sample),
    clearCoverage(){attention.reset();if(snapshot)attention.update(snapshot);},
    signalLost(){attention.lost();gazeAt=previousGaze=0;},
  };
}
