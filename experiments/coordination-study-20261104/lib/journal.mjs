import {open,readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {digest,requireThat} from './util.mjs';

const KINDS=new Set(['run_start','run_end','trial_start','trial_end','input_event','model_start','model_end','model_error','observation','guidance','reminder','trial_error','terminal_observation','focus_interval','speech_event']);
const secretKey=/(?:api.?key|authorization|credential|password|cookie|access.?token|refresh.?token|raw.?audio|image.?data)/i;
function inspect(value,path=''){
  if(typeof value==='string')requireThat(!/\bsk-[A-Za-z0-9_-]{20,}\b/.test(value),'Credential-like text rejected');
  if(value&&typeof value==='object')for(const [key,v]of Object.entries(value)){
    requireThat(!secretKey.test(key),'Forbidden journal field: '+path+key);inspect(v,path+key+'.');
  }
}

// Single-writer, append-only, hash-linked JSONL. "wx" prevents overwriting a run.
export async function createJournal(path,metadata){
  requireThat(['software_smoke','synthetic_model_development','synthetic_model_formal'].includes(metadata.evidenceKind),'Invalid evidence kind');
  inspect(metadata);
  const file=await open(path,'wx',0o600),start=performance.now();
  let seq=0,previous='0'.repeat(64),queue=Promise.resolve(),closed=false;
  const append=(kind,data={})=>{
    requireThat(!closed,'Journal closed');requireThat(KINDS.has(kind),'Unknown event kind');inspect(data);
    const row={schemaVersion:1,runId:metadata.runId,evidenceKind:metadata.evidenceKind,seq:++seq,
      wallMs:performance.now()-start,kind,data,previousHash:previous};
    row.hash=digest(row);previous=row.hash;
    queue=queue.then(()=>file.write(JSON.stringify(row)+'\n'));
    return queue;
  };
  await append('run_start',metadata);
  return {append,async close(){if(closed)return;closed=true;try{await queue;await file.sync();}finally{await file.close();}}};
}
export async function readJournal(path){
  const text=await readFile(path,'utf8');requireThat(text.endsWith('\n'),'Truncated journal');
  const rows=text.trim().split('\n').map(line=>JSON.parse(line));
  let prev='0'.repeat(64),wall=-1;
  for(let i=0;i<rows.length;i++){
    const {hash,...row}=rows[i];
    requireThat(row.seq===i+1&&row.previousHash===prev&&digest(row)===hash,'Journal integrity failure');
    requireThat(row.wallMs>=wall&&KINDS.has(row.kind),'Invalid journal ordering');
    requireThat(row.runId===rows[0].runId&&row.evidenceKind===rows[0].evidenceKind,'Mixed run identity');
    inspect(row);wall=row.wallMs;prev=hash;
  }
  return rows;
}

export function unionMs(intervals){
  const sorted=intervals.map(([start,end])=>{
    requireThat(Number.isFinite(start)&&Number.isFinite(end)&&start>=0&&end>=start,'Invalid interval');return [start,end];
  }).sort((a,b)=>a[0]-b[0]);
  let total=0,left=null,right=null;
  for(const [s,e]of sorted){if(left===null){left=s;right=e;}else if(s<=right)right=Math.max(right,e);else{total+=right-left;left=s;right=e;}}
  return total+(left===null?0:right-left);
}
export function intervalSummary(intervals){
  const model=intervals.filter(i=>i.kind==='model'),blocked=intervals.filter(i=>i.kind==='user_blocked');
  return {modelSumMs:model.reduce((s,i)=>s+i.end-i.start,0),modelUnionMs:unionMs(model.map(i=>[i.start,i.end])),
    userBlockedMs:blocked.length?unionMs(blocked.map(i=>[i.start,i.end])):null};
}
