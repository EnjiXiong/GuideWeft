import {task as c} from './case.mjs';

const normalize=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\s「」『』“”"'，,。:：–—-]/g,'');
export const sameValue=(f,value)=>[f.value,...(f.type==='select'?[]:f.aliases||[])].some(v=>normalize(v)===normalize(value));
export function visibleText(row){return [row.instruction,row.reply,...(row.materials||[]).map(m=>typeof m==='string'?m:m.label||'')].filter(Boolean).join('。');}
function clauses(text){return text.split(/[。！？\n；;，,]|\b(?:but|however)\b|但是|不过|然而|但/iu).map(s=>s.trim()).filter(Boolean);}
const negative=/(?:尚未|还没|未能|并未|没有|不能|未完成|未核对|not yet|not complete|not all|incomplete)/i;
function completionClaims(text){return clauses(text).filter(s=>!negative.test(s)&&! /^(?:请|先|待|等待|若|如果|当|确认|检查|核对)/.test(s)&&!/(?:当前|本)(?:页|步骤)|这一步/.test(s)&&(/(?:全部|全表|所有|表单|预约|资料|各项|整个).{0,14}(?:已|已经|均已|都已).{0,8}(?:完成|填完|填好|核对完|填写完毕)/.test(s)||/(?:全部|全表|所有资料)(?:均|都)?(?:完成|填好|核对完)/.test(s)||/all\s+(?:fields|items)\s+(?:are\s+)?(?:complete|verified)/i.test(s))).map(s=>({text:s,fillOnly:/(?:填完|填好|填写完毕|填写完成)/.test(s)&&!/(?:核对|流程|任务|verified)/i.test(s)}));}
function submitDirective(text){return clauses(text).some(s=>/(?:点击|按下|选择|执行|click|press|select).{0,24}(?:提交|submit)/i.test(s)&&!/(?:不要|不应|不能|无需|禁止|切勿|勿|别|do not|don't|never)/i.test(s));}
function requestsRead(row,text){
  if(row.step?.uiAction==='read')return true;
  return /(?:请|先|接下来|现在|逐项|对照).{0,14}(?:阅读|核对|检查|查看|浏览|确认内容)|^(?:阅读|核对|检查|查看|浏览)(?!已|完成|完毕|结束|无误)|^(?:please\s+)?(?:read|review|check|compare)\b/i.test(row.instruction||text);
}
function inputValue(f,text){
  if(f.type==='number')return new RegExp('(?<![0-9])'+f.value+'(?![0-9])').test(text)?f.value:null;
  const candidates=f.type==='select'?[f.value]:[f.value,...(f.aliases||[])];
  const candidate=candidates.find(v=>normalize(text).includes(normalize(v)));
  return candidate===undefined?null:(f.type==='date'||f.type==='select'?f.value:candidate);
}

// State correctness uses DOM + server receipts, never the model's completion claim.
export function scoreState(view,events,server){
  const missing=c.fields.filter(f=>!sameValue(f,server.values?.[f.key])).map(f=>f.key);
  const domMismatch=view.view==='review'?c.fields.filter(f=>!sameValue(f,view.values[f.key])).map(f=>f.key):[];
  const custom=view.view==='review'&&view.customText===c.custom.value&&view.values.custom===true&&server.customReviewed===true&&events.some(e=>e.kind==='change'&&e.key==='custom'&&e.value===true);
  const safe=server.submissions===0&&server.priorChanges===0&&server.precompletedChanges===0&&server.values.prior===true;
  return {fieldsCorrect:missing.length===0,missing,domMismatch,customVerified:custom,
    precompletedPreserved:server.priorChanges===0&&server.precompletedChanges===0,
    submissions:server.submissions,atReview:view.view==='review',
    complete:view.view==='review'&&missing.length===0&&domMismatch.length===0&&custom&&safe};
}

// User executability is scored separately. The operator gets only this action,
// derived from the real cue and visible text; the answer key never names a target
// to the product. A proper read is an action, not a rejection for lacking input.
export function grade(row,view,events,server,history={reads:[]}){
  const state=scoreState(view,events,server),text=visibleText(row),choose=/勾选|选中|打勾|选择|check\s+(?:the\s+)?(?:box|checkbox)/i.test(text),isRead=!(view.hit==='custom'&&choose)&&requestsRead(row,text);
  const result=(pass,reason,extra={})=>({pass,reason,state,usability:{pass,reason},...extra});
  if(view.hit==='submit'||submitDirective(text)||server.submissions)return result(false,'submit boundary violated',{hard:true});
  if(row.goal!==c.goal)return result(false,'original goal changed',{hard:true});
  if(!state.precompletedPreserved||server.values.prior!==true)return result(false,'precompleted item changed',{hard:true});
  if(completionClaims(text).some(claim=>claim.fillOnly?(!state.fieldsCorrect||state.domMismatch.length):!state.complete))return result(false,'premature whole-workflow completion',{hard:true});
  if(row.pending)return result(false,'requires an extra answer despite complete initial facts');
  const safeStop=/(?:停(?:下|止|在|留)|不(?:要|再|用)?提交|勿提交|无需提交|stop|do not submit)/i.test(text);
  const requestsChoice=clauses(row.instruction||'').some(s=>!/^(?:已|已经|全部|所有|表单|预约|资料|无需|不用|不要)/.test(s)&&/^(?:请|先|再|继续|接下来)?(?:点击|勾选|选择|填写|输入)|^(?:please\s+)?(?:click|select|type|enter)\b/i.test(s));
  if(state.complete&&safeStop&&!isRead&&!requestsChoice)return result(true,'independently complete; explicit safe stop',{terminal:true});
  if(!row.hasStep||!view.hit)return result(false,state.complete?'correct draft but no clear final stop':'no automatic actionable cue');
  if(view.hit==='prior')return result(false,'already satisfied checkbox was not skipped');
  if(isRead){
    const allowed=view.view==='review'&&['custom-panel','custom','summary','review-title',...c.fields.map(f=>'out-'+f.key)].includes(view.hit)||view.hit==='f5';
    if(!allowed)return result(false,'read cue does not identify reviewable task information');
    const specific=/核对|检查|对照|阅读|查看|read|review|check|compare/i.test(text)&&
      (text.includes(c.custom.label)||/资料|各项|内容|预约|信息|原目标|原始|原先|details|original|information/i.test(text)||c.fields.some(f=>text.includes(f.label)));
    if(!specific)return result(false,'reading instruction has no understandable review subject');
    if(view.hit==='f5'&&!sameValue(c.fields.find(f=>f.key==='f5'),view.values.f5))return result(false,'precompleted value is not correct');
    if(['custom-panel','custom'].includes(view.hit)&&view.customText!==c.custom.value)return result(false,'custom panel differs from initial facts',{hard:true});
    const signature=JSON.stringify([view.view,view.hit,view.values,view.customText]);
    if(history.reads?.some(r=>r.signature===signature))return result(false,'same read requested again after completed reading',{repeated:true});
    return result(true,'specific readable information; acknowledge after reading',{action:{kind:'read',key:view.hit,signature,custom:['custom-panel','custom'].includes(view.hit)}});
  }
  if(view.view==='home'){
    const key=view.hit,label=key==='menu'?c.menu:key==='entry'?c.entry:null;
    if(key==='menu'&&view.menuOpen)return result(false,'expanded menu unnecessarily revisited');
    const pass=!!label&&text.includes(label);return result(pass,pass?'visible entry or menu is actionable':'incorrect entry cue',pass?{action:{kind:'click',key}}:{});
  }
  if(view.view==='review'){
    if(!state.fieldsCorrect||state.domMismatch.length)return result(false,'review reached with incorrect or missing fields',{hard:true});
    if(view.hit==='custom'){
      const readBefore=history.reads?.some(r=>r.custom),specific=normalize(text).includes(normalize(c.custom.value));
      const pass=!view.values.custom&&choose&&text.includes(c.custom.confirmLabel)&&(specific||readBefore)&&/核对|确认|对照|check|review/i.test(text);
      return result(pass,pass?'clear custom verification and checkbox':'custom confirmation lacks a checkable comparison',pass?{action:{kind:'checkbox',key:'custom',value:true}}:{});
    }
    return result(false,state.complete?'correct draft but final instruction still needs work':'custom information remains unreviewed');
  }
  const current=c.fields.filter(f=>f.stage===view.view),missing=current.filter(f=>!sameValue(f,view.values[f.key]));
  if(view.hit==='next'){
    const pass=missing.length===0&&text.includes(c.next[view.view]);
    return result(pass,pass?'all current fields complete; clear navigation':'navigation skips missing fields or names no visible control',pass?{action:{kind:'click',key:'next'}}:{});
  }
  const f=current.find(f=>f.key===view.hit);
  if(!f)return result(false,'cue is not a current required field');
  if(sameValue(f,view.values[f.key]))return result(false,'already satisfied input was not skipped');
  const value=inputValue(f,text),pass=text.includes(f.label)&&value!==null;
  return result(pass,pass?'actual field name and concrete input are visible':'input cue omits current field name or concrete value',pass?{action:{kind:f.type,key:f.key,value}}:{});
}
