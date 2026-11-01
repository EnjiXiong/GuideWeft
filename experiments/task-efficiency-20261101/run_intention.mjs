import {readFile,writeFile,mkdir,appendFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {TASK_INTENT_PROMPT,buildTaskIntentInput,validateTaskIntent,isExplicitStop} from '../../prototypes/aoi-companion/lib/task-intent.mjs';
import {localTaskIntent} from '../../prototypes/aoi-companion/lib/task-router.mjs';
import {configuredKey,deepseek} from './adapters/deepseek.mjs';
const root=dirname(fileURLToPath(import.meta.url)),key=await configuredKey(process.argv[2]);
execFileSync('python3',[join(root,'freeze.py'),'intention','--verify'],{stdio:'inherit'});
const output=process.argv[3],privateRoot=process.argv[4];
if(!output||!privateRoot)throw Error('Usage: node run_intention.mjs CREDENTIAL_FILE OUTPUT_JSONL PRIVATE_DIR');
const cases=JSON.parse(await readFile(join(root,'fixtures/intention.json'),'utf8'));
const schedule=JSON.parse(await readFile(join(root,'fixtures/intention-schedule.json'),'utf8'));
const call=input=>deepseek(key,[{role:'system',content:TASK_INTENT_PROMPT},{role:'user',content:buildTaskIntentInput(input)}],600);
await mkdir(dirname(output),{recursive:true});await mkdir(privateRoot,{recursive:true});
await writeFile(output,'',{flag:'wx'});const rawPath=join(privateRoot,'intention-raw.jsonl');await writeFile(rawPath,'',{flag:'wx',mode:0o600});
const warmup={text:'Explain the meaning of the example label.',goal:'Review a fictional example',pendingQuestion:null,pendingChange:null,facts:[]};
const warm=[];
for(let i=0;i<2;i++){const r=await call(warmup);warm.push({ms:r.latencyMs,model:r.model});validateTaskIntent(r.text,warmup.text);}
await writeFile(join(privateRoot,'intention-warmup.json'),JSON.stringify(warm,null,2),{mode:0o600});
let errors=0,correct=0;
for(const item of schedule) {
 const c=cases.find(x=>x.id===item.case),start=performance.now();let calls=0,result,plan,valid=false,error='',route='model';
 try {
  if(isExplicitStop(c.input.text)){result={raw:JSON.stringify({action:'stop',goalQuote:null,question:null})};route='exact_stop';}
  else if(item.arm==='hybrid')result=localTaskIntent(c.input);
  if(!result){calls++;const r=await call(c.input);result={...r,raw:r.text};}
  else route=result.route||route;
  plan=validateTaskIntent(result.raw,c.input.text,c.input.facts);valid=true;errors=0;
 }catch(e){error=/^(HTTP_\d+|TRANSPORT_ERROR|EMPTY_RESPONSE|INVALID_RESPONSE)$/.test(e.message)?e.message:'SCHEMA_ERROR';errors=error==='SCHEMA_ERROR'?0:errors+1;}
 const expected=c.expected;
 const pass=valid&&plan.action===expected.action
  &&(!expected.goalContains||plan.goal?.includes(expected.goalContains))
  &&(!expected.factId||plan.factId===expected.factId)
  &&(!Object.hasOwn(expected,'factQuote')||plan.factQuote===expected.factQuote);
 correct+=pass?1:0;
 const row={...item,family:c.family,valid,correct:!!pass,action:plan?.action||null,route,calls,
  latencyMs:performance.now()-start,model:result?.model||null,promptTokens:result?.usage?.prompt_tokens??0,
  completionTokens:result?.usage?.completion_tokens??0,cacheHitTokens:result?.usage?.prompt_cache_hit_tokens??0,error};
 await appendFile(output,JSON.stringify(row)+'\n');
 await appendFile(rawPath,JSON.stringify({index:item.index,case:c.id,raw:result?.raw||null,plan,error})+'\n');
 if((item.index+1)%24===0)console.log(JSON.stringify({completed:item.index+1,total:schedule.length,correct}));
 if(errors>=5)throw Error('Stopped after five consecutive transport/runtime failures; remaining trials unattempted');
}
console.log(JSON.stringify({completed:schedule.length,correct,noAutomaticRetries:true}));
