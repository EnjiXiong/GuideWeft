import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync,statSync,rmSync,renameSync,symlinkSync,unlinkSync} from 'node:fs';
import {basename} from 'node:path';
import {pathToFileURL} from 'node:url';
const base='/home/enjixiong/academics/AIAA3800-sage/runtime';
const release=base+'/continuation-0210-20261109/candidate-0244-raw-diagnostic-02/prototypes/aoi-companion';
const baseline=base+'/continuation-0210-20261109/candidate-release-0244/prototypes/aoi-companion';
const original=await import(pathToFileURL(baseline+'/lib/guidance.mjs'));
const diagnostic=await import(pathToFileURL(release+'/lib/guidance.mjs'));
const trace=await import(pathToFileURL(release+'/lib/diagnostic-trace.mjs'));
assert.throws(()=>trace.enableDiagnosticTrace(),/explicit isolated synthetic mode/);
const browser=mkdtempSync(base+'/continuation-0210-20261109/browser.diagnostic-smoke.');mkdirSync(browser+'/profile');
process.env.SAGE_SYNTHETIC_GUIDANCE_DIAGNOSTIC='0244-isolated-only';
process.env.SAGE_CHROME_CONFIG=browser+'/config.json';
process.env.SAGE_SYNTHETIC_GUIDANCE_TRACE_FILE=base+'/raw-guidance-diagnostic-20261110/smoke-02.jsonl';
writeFileSync(process.env.SAGE_CHROME_CONFIG,JSON.stringify({cli:'/home/enjixiong/academics/AIAA3800-sage/deepseek-harness/packages/experimental/browser-use-chrome-devtools-mcp/node_modules/chrome-devtools-mcp/build/src/bin/chrome-devtools-mcp.js',userDataDir:browser+'/profile'}),{mode:0o600});
const validConfig=JSON.parse(readFileSync(process.env.SAGE_CHROME_CONFIG,'utf8'));
for(const invalid of [{...validConfig,cli:'/bin/false'},{...validConfig,userDataDir:browser+'/../'+basename(browser)+'/profile'}]){
 writeFileSync(process.env.SAGE_CHROME_CONFIG,JSON.stringify(invalid));assert.throws(()=>trace.enableDiagnosticTrace(),/shared browser configuration/);
}
writeFileSync(process.env.SAGE_CHROME_CONFIG,JSON.stringify(validConfig));
renameSync(browser+'/profile',browser+'/real-profile');symlinkSync(browser+'/real-profile',browser+'/profile');
assert.throws(()=>trace.enableDiagnosticTrace(),/shared browser configuration/);unlinkSync(browser+'/profile');renameSync(browser+'/real-profile',browser+'/profile');
trace.enableDiagnosticTrace();
const field={id:'p0',kind:'form-field',label:'Synthetic confirmation',text:'Form field: Synthetic confirmation',ui:{enabled:true,ambiguous:false,naming:'visible',section:'Fixture group',widget:'checkbox',fieldState:{empty:true,invalid:false,required:true,checked:false}}};
const selection={page:{id:'synthetic-page',evidence:[field]},region:{id:'synthetic-region'}};
const formContext={knownText:['请完成合成核对，不要提交。'],userFacts:[{id:'task',text:'请完成合成核对，不要提交。'}],taskProgress:{pageKey:'synthetic-document'}};
const options={selection,decision:{mode:'steps'},formContext};
const raw={status:'ready',mode:'steps',summary:'请核对当前合成项。',sourceIds:['p0'],clarification:null,missing:[],nextStep:{instruction:'核对合成项',expectedObservation:'可见核对项',preconditions:[],sourceIds:['p0'],targetId:'p0',materials:[],uiAction:'read',reviewItems:[{sourceId:'p0',quote:'Synthetic confirmation'}]}};
const variants=[
 ['normal-read',()=>{}],['unsupported-action',(r)=>r.nextStep.uiAction='click'],['raw-gap',r=>r.uiGap='unseen'],
 ['uncited-target',r=>r.nextStep.sourceIds=['region']],['missing-target',r=>r.nextStep.targetId=null],
 ['disabled-target',(_r,o)=>o.selection.page.evidence[0].ui.enabled=false],['ambiguous-target',(_r,o)=>o.selection.page.evidence[0].ui.ambiguous=true],
 ['invalid-menu-match',r=>r.nextStep.menuMatch='not present'],['summary-only-action',r=>{r.nextStep=null;r.summary='打开未定位的页面。';}],
 ['real-select',r=>{r.nextStep.uiAction='select';r.nextStep.checked=true;}],['wrong-source-quote',r=>{r.nextStep.stopBeforeSubmit=true;r.nextStep.reviewItems[0].quote='not observed';}],
 ['schema-error',r=>r.sourceIds=['absent']]
];
function result(call){try{return {ok:true,value:call()};}catch(e){return {ok:false,error:{name:e.name,code:e.code,status:e.status,message:e.message}};}}
try{
 for(const [name,mutate]of variants){
  const input=structuredClone(raw),ctx=structuredClone(options);mutate(input,ctx);
  const expected=result(()=>original.validateGuidance(input,ctx));
  const actual=await trace.diagnosticGuidance(()=>({url:'http://127.0.0.1/synthetic'}),{name,selection:ctx.selection},async()=>{
   trace.diagnosticEvent('raw-candidate',{attempt:0,text:JSON.stringify(input)});
   const value=result(()=>diagnostic.validateGuidance(input,ctx));trace.diagnosticEvent('validated-candidate',{result:value});return {guidance:value};
  });
  assert.deepEqual(actual.guidance,expected,name);
 }
 let currentUrl='http://127.0.0.1/synthetic';
 await trace.diagnosticGuidance(()=>({url:currentUrl}),{phase:'page-change-test'},async()=>{currentUrl='https://private.example/record';trace.diagnosticEvent('must-not-record-after-change',{privateSentinel:'must-not-record'});return {guidance:null};});
 const before=readFileSync(process.env.SAGE_SYNTHETIC_GUIDANCE_TRACE_FILE,'utf8');
 assert.ok(!before.includes('privateSentinel'));
 await assert.rejects(trace.diagnosticGuidance(()=>({url:'https://private.example/record'}), {mustNotRecord:'not a synthetic page'},async()=>{}),/loopback synthetic page/);
 assert.equal(readFileSync(process.env.SAGE_SYNTHETIC_GUIDANCE_TRACE_FILE,'utf8'),before);
 const rows=before.trim().split('\n').map(JSON.parse),branches=rows.filter(row=>row.event==='form-gap');
 assert.ok(branches.length>=7);assert.ok(branches.every(row=>row.site.file==='lib/form-guidance.mjs'&&Number.isInteger(row.site.line)));
 assert.equal(statSync(process.env.SAGE_SYNTHETIC_GUIDANCE_TRACE_FILE).mode&0o777,0o600);
 const receipt={diagnosticOnly:true,inferenceCalls:0,browserStarts:0,variants:variants.length,identicalResults:true,branchEvents:branches.length,productionUrlRejectedBeforeTrace:true,pageChangeStopsTrace:true,nonCanonicalOrSymlinkProfileRejected:true,unapprovedCliRejected:true,traceMode:'0600'};
 writeFileSync(base+'/raw-guidance-diagnostic-20261110/parity-result-02.json',JSON.stringify(receipt,null,2)+'\n',{mode:0o600});console.log(JSON.stringify(receipt));
}finally{rmSync(browser,{recursive:true,force:true});}
