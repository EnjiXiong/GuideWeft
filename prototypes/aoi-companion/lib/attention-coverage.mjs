// Session-local region aggregates, never a fixation/reading probability.
export const COVERAGE_POLICY=Object.freeze({id:'region-dwell-v1',minExposureMs:1500,
  minDwellMs:750,maxGapMs:600,maxContributionMs:300,tolerancePx:24,maxPages:6});

export function createAttentionCoverage({now=Date.now}={}) {
  const pages=new Map();let snapshot=null,page=null,previous=null,lastAt=0;
  const key=s=>JSON.stringify([s.key,s.scopeId]);
  function regions(s){
    const result=new Map();
    for(const item of s?.items||[]){const r=item.attentionRegion;if(r&&!result.has(r.id))result.set(r.id,r);}
    return [...result.values()].slice(0,120);
  }
  function lost(){previous=null;lastAt=0;}
  function update(s){
    if(snapshot&&(key(snapshot)!==key(s)||snapshot.geometry!==s.geometry))lost();
    snapshot=s;const k=key(s);
    if(!pages.has(k))pages.set(k,new Map());
    page=pages.get(k);pages.delete(k);pages.set(k,page);
    while(pages.size>COVERAGE_POLICY.maxPages)pages.delete(pages.keys().next().value);
    const current=regions(s);
    for(const [id,c] of page)if(!current.some(r=>r.id===id&&r.contentKey===c.contentKey)){page.delete(id);lost();}
    for(const r of current)if(!page.has(r.id))page.set(r.id,{contentKey:r.contentKey,exposedMs:0,dwellMs:0});
  }
  function sample({frameKey,layoutKey,point,capturedAt}){
    if(!snapshot||!snapshot.focused||!snapshot.visible||snapshot.frameKey!==frameKey||snapshot.layoutKey!==layoutKey
      ||!Number.isFinite(capturedAt)||now()-capturedAt>1000||capturedAt>now()+100
      ||now()-snapshot.observedAt>2000||!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite)){
      lost();return false;
    }
    if(previous&&capturedAt<=previous.at)return false;
    const active=regions(snapshot).filter(r=>r.exposed&&r.visibleFraction>=.6);
    // A sample contributes to at most one region. Blur is display-only.
    const candidates=active.map(r=>({r,d:Math.hypot(Math.max(r.rect.x-point[0],0,point[0]-r.rect.right),
      Math.max(r.rect.y-point[1],0,point[1]-r.rect.bottom))})).filter(x=>x.d<=COVERAGE_POLICY.tolerancePx).sort((a,b)=>a.d-b.d);
    const hit=candidates.length&&(candidates.length===1||candidates[1].d-candidates[0].d>8)?candidates[0].r.id:null;
    const gap=previous?capturedAt-previous.at:0;
    const dt=gap>0&&gap<=COVERAGE_POLICY.maxGapMs?Math.min(gap,COVERAGE_POLICY.maxContributionMs):0;
    for(const r of active){
      const c=page.get(r.id);
      if(previous?.regions.includes(r.id))c.exposedMs+=dt;
      if(hit===r.id&&previous?.hit===hit)c.dwellMs+=dt;
    }
    previous={at:capturedAt,hit,regions:active.map(r=>r.id)};lastAt=now();return true;
  }
  function state(){
    return {policy:COVERAGE_POLICY,scope:'estimated-region-attention',live:!!lastAt&&now()-lastAt<1500,
      regions:regions(snapshot).map(r=>{
        const c=page?.get(r.id)||{exposedMs:0,dwellMs:0};
        const status=c.exposedMs<COVERAGE_POLICY.minExposureMs?'unknown':c.dwellMs>=COVERAGE_POLICY.minDwellMs?'covered':'limited';
        return {id:r.id,label:r.label,contentKey:r.contentKey,status,exposedMs:Math.round(c.exposedMs),dwellMs:Math.round(c.dwellMs),
          intensity:Math.min(1,c.dwellMs/1500),rect:r.rect,exposed:r.exposed};
      })};
  }
  return {update,sample,state,lost,reset(){pages.clear();snapshot=page=null;lost();}};
}
