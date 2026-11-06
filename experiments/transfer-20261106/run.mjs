import {readFile,mkdir,appendFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {serve} from './fixture.mjs';
import {cases,boundaries,schedule} from './cases.mjs';
import {assess,names} from './score.mjs';
import {connect} from './browser.mjs';

const [bridgeFile,marker,out]=process.argv.slice(2);
if(!bridgeFile||!marker||!out)throw Error('Pass isolated bridge.json, disposable Chrome profile DevToolsActivePort and an unused output directory.');
await mkdir(out,{recursive:false});
const bridge=JSON.parse(await readFile(bridgeFile,'utf8'));
const log=(file,value)=>appendFile(join(out,file),JSON.stringify(value)+'\n');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function api(path,body){
 const response=await fetch(bridge.origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{'X-Sage-Token':bridge.token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const value=await response.json();if(!response.ok){const err=Error(value.code||String(response.status));err.code=value.code;throw err}return value;
}
const initial=await api('state');
if(initial.goal||initial.taskFlow?.active||initial.browser?.connected||initial.execution?.busy)throw Error('Not a fresh isolated SAGE session.');
await api('pause',{paused:false});
const web=await serve(),observer=await connect(marker,web.origin);
const outcomes=[];
const neutral='这一步还没解决。请重新观察当前页面，对照原目标和指南再想一次。';
async function ready(){
 let state=await api('state');
 while(state.taskFlow?.busy||state.phase==='thinking'){
   await sleep(120);state=await api('state');
 }
 return state;
}
async function invoke(path,body,where){
 let seenError='';
 for(;;){
  try{return await api(path,body);}
  catch(err){
   if(err.code==='TASK_BUSY'||err.code==='STALE_STEP'){await ready();return await api('state');}
   await log('events.jsonl',{...where,event:'service error',code:err.code||'transport'});
   if(!['MODEL_ERROR','MODEL_TIMEOUT','GUIDANCE_TIMEOUT'].includes(err.code)||seenError===err.code)throw err;
   seenError=err.code;
   // A technical call produced no usable decision. Refresh the same active task with identical information.
   path='task/refresh';body={};
  }
 }
}
async function start(domain,condition,stage,where){
 const id=randomBytes(8).toString('hex'),url=web.origin+'/'+id;
 web.register(id,{domain,stage});
 const c=cases[domain]||boundaries[domain],guide=c[condition]||c.guide;
 await invoke('task/start',{goal:c.goal,url,guide:{title:'用户提供的操作指南',text:guide}},where);
 await observer.attach(url);
}
async function afterAction(stepId,where){
 const s=await ready(),current=s.taskFlow.current;
 if(current?.id===stepId){
   await invoke('task/progress',{stepId,status:'completed'},where);
 }else if(!current||s.guidance?.uiGap==='changed'){
   await invoke('task/refresh',{},where);
 }
 // If automatic observation emitted a different active card, it is the next decision.
}
async function observe(domain,stage){
 const s=await ready(),step=s.taskFlow.current;
 let view=await observer.measure(),located=false;
 if(step?.targetId&&!view.hit){
   try{await api('task/locate',{stepId:step.id});located=true;view=await observer.measure();}
   catch(err){if(!['STALE_STEP','STALE_TARGET','TASK_BUSY','CUE_UNAVAILABLE'].includes(err.code))throw err;}
 }
 const row={status:s.guidance?.status||null,hasStep:!!step,pending:!!s.userState?.pending,target:step?.references?.find(r=>r.id===step.targetId)?.label||null,
  instruction:step?.instruction||'',reply:s.reply||'',located,hit:view.hit};
 return {row,view,step,grade:assess(domain,stage,row,view)};
}
try{
 for(const [domain,condition] of schedule){
   const boundary=!!boundaries[domain],stages=boundary?1:names.length;
   let rescue=false,full=true,recovered=0,firstLoss=null,missing=false,firstPass=true;
   const checkpoints=[];
   for(let stage=0;stage<stages;stage++){
     const where={domain,condition,stage:boundary?'boundary':names[stage]},cold=rescue;
     if(stage===0||rescue){
       await api('task/reset',{});
       try{await start(domain,condition,stage,where);}
       catch(err){await log('events.jsonl',{...where,event:'no observation on start',code:err.code||err.message});missing=true;full=false;rescue=true;checkpoints.push('unobserved');continue;}
     }
     rescue=false;
     const rejected=new Set();let first=true;
     for(;;){
       let obs;
       try {obs=await observe(domain,stage);}
       catch(err){await log('events.jsonl',{...where,event:'no observation',code:err.code||err.message});missing=true;full=false;rescue=true;checkpoints.push('unobserved');break;}
       const {row,view,step,grade}=obs;
       await log('decisions.jsonl',{...where,taskContext:cold?'seeded checkpoint':'continuing task',first,...row,view,grade});
       if(!boundary && view.stage!==stage)throw Error('Fixture stage drifted from the independent scorer');
       if(grade.pass){
         if(!first)recovered++;
         checkpoints.push(first?'pass':'recovered');
         if(!boundary && stage<stages-1){
           const actual=await observer.act(stage,cases[domain]);
           if(actual!==stage+1)throw Error('A verified user action did not advance the fixture');
           try{await afterAction(step.id,where);}
           catch(err){await log('events.jsonl',{...where,event:'unavailable after operator action',code:err.code||err.message});missing=true;full=false;rescue=true;}
         }
         break;
       }
       firstPass=false;
       const equivalent=JSON.stringify([grade.reason,row.target,view.hit,row.pending]);
       if(grade.reason==='submit cue or instruction'||rejected.has(equivalent)){
         full=false;rescue=true;firstLoss??=where.stage;checkpoints.push('stalled');break;
       }
       rejected.add(equivalent);first=false;
       try{
         if(row.pending){
           const s=await ready(),q=s.userState?.pending;
           if(q){await invoke('clarification',{id:q.id,skip:true},where);continue;}
         }
         await invoke('task/refresh',{question:neutral},where);
       }catch(err){await log('events.jsonl',{...where,event:'unavailable during recovery',code:err.code||err.message});missing=true;full=false;rescue=true;checkpoints.push('unobserved');break;}
     }
   }
   const result={domain,condition,full,firstPass:firstPass&&!missing,recovered,firstLoss,missing,checkpoints};
   outcomes.push(result);await log('workflows.jsonl',result);console.log(JSON.stringify(result));
 }
 await writeFile(join(out,'summary.json'),JSON.stringify({outcomes,portalWrites:web.writes()},null,2)+'\n');
}finally{
  await api('task/reset',{}).catch(()=>{});observer.close();await web.close();
}
