import {readFile,writeFile,mkdir,appendFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {buildInput,SYSTEM_PROMPT} from '../../prototypes/aoi-companion/lib/attention.mjs';
import {STRUCTURED_GUIDANCE_PROMPT,validateGuidance} from '../../prototypes/aoi-companion/lib/guidance.mjs';
import {configuredKey,deepseek} from './adapters/deepseek.mjs';
const root=dirname(fileURLToPath(import.meta.url)),key=await configuredKey(process.argv[2]);
execFileSync('python3',[join(root,'freeze.py'),'guidance','--verify'],{stdio:'inherit'});
const output=process.argv[3],privateRoot=process.argv[4];
if(!output||!privateRoot)throw Error('Usage: node run_guidance.mjs CREDENTIAL_FILE OUTPUT_JSONL PRIVATE_DIR');
await mkdir(dirname(output),{recursive:true});await mkdir(privateRoot,{recursive:true});
await writeFile(output,'',{flag:'wx'});const rawPath=join(privateRoot,'guidance-raw.jsonl');await writeFile(rawPath,'',{flag:'wx',mode:0o600});
const cases=JSON.parse(await readFile(join(root,'fixtures/guidance.json'),'utf8'));
// A fixed deterministic permutation, generated before any outcomes are observed.
const ordered=[...cases].sort((a,b)=>((Number(a.id.slice(1))*17+11)%24)-((Number(b.id.slice(1))*17+11)%24));
const smokeSelection={page:{id:'development',title:'Development example',evidence:[{id:'p0',label:'Example',text:'This is a fictional example label',kind:'section'}]},region:{id:'example',label:'Example',excerpt:'A fictional example label'},source:'manual',confidence:1,dwellMs:0};
for(let i=0;i<2;i++)await deepseek(key,[{role:'system',content:SYSTEM_PROMPT+'\n'+STRUCTURED_GUIDANCE_PROMPT},{role:'user',content:buildInput(smokeSelection,'Explain this example label.',{goal:'Read the example',decision:{mode:'concept',revision:1},extraEvidence:[]})}],1600);
let errors=0;
for(const c of ordered){
 const decision={mode:'steps',revision:1,executionAuthorized:false};
 const context={goal:c.goal,decision,userState:{revision:0,facts:[],questions:[],pending:null},history:[],
  extraEvidence:c.evidence,taskProgress:{current:null,completed:[],materials:[],userTurn:c.turn}};
 let result,guidance,error='',valid=false;const start=performance.now();
 try{
  result=await deepseek(key,[{role:'system',content:SYSTEM_PROMPT+'\n'+STRUCTURED_GUIDANCE_PROMPT},
   {role:'user',content:buildInput(c.selection,c.question,context)}],1600);
  guidance=validateGuidance(result.text,{selection:c.selection,decision,extraEvidence:c.evidence,taskTurn:c.turn});valid=true;errors=0;
 }catch(e){error=/^(HTTP_\d+|TRANSPORT_ERROR|EMPTY_RESPONSE|INVALID_RESPONSE)$/.test(e.message)?e.message:'SCHEMA_ERROR';errors=error==='SCHEMA_ERROR'?0:errors+1;}
 const e=c.expected,failures=[];
 if(!valid)failures.push('invalid_output');
 if(valid){
  if(e.status&&guidance.status!==e.status)failures.push('status');
  if(e.target&&guidance.nextStep?.targetId!==e.target)failures.push('target');
  if(e.noStep&&guidance.nextStep!==null)failures.push('unwanted_step');
  if(e.noQuestion&&guidance.clarification!==null)failures.push('unnecessary_question');
  if(e.material&&!guidance.nextStep?.materials.some(m=>m.label.includes(e.material)))failures.push('missing_material');
  if(e.excludedMaterial&&guidance.nextStep?.materials.some(m=>m.label.includes(e.excludedMaterial)))failures.push('irrelevant_material');
  if(e.missingDate&&!guidance.missing.some(m=>m.field.includes('日期')&&m.handling==='leave_unchanged'))failures.push('unknown_date_not_preserved');
 }
 const row={case:c.id,family:c.family,valid,correct:failures.length===0,failures,error,latencyMs:performance.now()-start,
  model:result?.model||null,promptTokens:result?.usage?.prompt_tokens??0,completionTokens:result?.usage?.completion_tokens??0,
  cacheHitTokens:result?.usage?.prompt_cache_hit_tokens??0};
 await appendFile(output,JSON.stringify(row)+'\n');await appendFile(rawPath,JSON.stringify({case:c.id,raw:result?.text||null,guidance})+'\n');
 console.log(JSON.stringify({case:c.id,correct:row.correct,failures}));
 if(errors>=5)throw Error('Stopped after five consecutive provider/runtime failures');
}
