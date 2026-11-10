import test from 'node:test';
import assert from 'node:assert/strict';
import {factCheckModel} from '../lib/fact-check-model.mjs';
import {taskIntentModel} from '../lib/task-intent-model.mjs';
import {createModelMetrics} from '../lib/model-metrics.mjs';
const input={question:{question:'Which subject?',kind:'user_fact'},userFacts:[{id:'task',text:'Use audit.'}],
 fields:[{id:'p0',kind:'form-field',label:'Subject',section:'',widget:'text',enabled:true,ambiguous:false,fieldState:{empty:true,invalid:false}}]};
function fixture({syncFailure=false,asyncFailure=false,abort,abortStage,selection={provider:'deepseek',model:'synthetic'}}={}){
 let streamEntries=0,iterations=0;const preparations=[];
 const metrics=createModelMetrics();
 const ctx={agentDefaultModel:{currentSelection:()=>selection},
 llm:{prepareCall:async(config,signal,configure)=>{preparations.push({config:{...config},configure});if(abortStage==='prepare')abort.abort();return {config,stream(){
  streamEntries++;if(syncFailure)throw Object.assign(Error('PRIVATE_SDK_ERROR'),{code:'INVALID_PREPARED_CALL'});
  return (async function*(){iterations++;if(asyncFailure)throw Error('PRIVATE_ASYNC_ERROR');
   yield {type:'text-delta',index:0,text:JSON.stringify({availability:'missing',targetId:'p0',candidates:[],reason:'Not supplied.'})};
   yield {type:'finish',reason:{kind:'stop'}};})();
 }};}},
 sessions:{create:()=>({id:'synthetic',append(){},deriveMessages:()=>[]}),flush:async()=>{if(abortStage==='flush')abort.abort();}}};
 return {ctx,metrics,preparations,counts:()=>({streamEntries,iterations})};
}
test('fact-check and intent count only stream entries accepted by the runtime',async()=>{
 for(const kind of ['factCheck','intent'])for(const asyncFailure of [false,true]){
  const h=fixture({syncFailure:!asyncFailure,asyncFailure}),abort=new AbortController();
  const model=kind==='factCheck'?factCheckModel(h.ctx,h.metrics):taskIntentModel(h.ctx,'/synthetic',h.metrics);
  await assert.rejects(model(kind==='factCheck'?input:{text:'Continue',goal:'Prepare',facts:[]},abort.signal));
  assert.equal(h.metrics.state()[kind],asyncFailure?1:0);assert.equal(h.metrics.state().total,asyncFailure?1:0);
  assert.deepEqual(h.counts(),{streamEntries:1,iterations:asyncFailure?1:0});
  if(kind==='factCheck')assert.equal(h.metrics.factCheckDiagnostics()[0].dispatched,asyncFailure);
 }
});
test('cancelled preparation or intent session flush cannot enter the runtime or increment counters',async()=>{
 for(const kind of ['factCheck','intent'])for(const abortStage of kind==='intent'?['prepare','flush']:['prepare']){
  const abort=new AbortController(),h=fixture({abort,abortStage});
  const model=kind==='factCheck'?factCheckModel(h.ctx,h.metrics):taskIntentModel(h.ctx,'/synthetic',h.metrics);
  await assert.rejects(model(kind==='factCheck'?input:{text:'Continue',goal:'Prepare',facts:[]},abort.signal),{name:'AbortError'});
  assert.equal(h.metrics.state().total,0);assert.deepEqual(h.counts(),{streamEntries:0,iterations:0});
 }
});

test('intent and fact checking retain the selected reasoning controls and provider defaults',async()=>{
 for(const kind of ['factCheck','intent'])for(const effort of [undefined,'off','high']){
  const selection={provider:'deepseek',model:'synthetic',...(effort?{reasoningEffort:effort}:{})};
  const h=fixture({selection});
  const model=kind==='factCheck'?factCheckModel(h.ctx,h.metrics):taskIntentModel(h.ctx,'/synthetic',h.metrics);
  await model(kind==='factCheck'?input:{text:'Continue',goal:'Prepare',facts:[]},new AbortController().signal);
  assert.equal(h.preparations.length,1);
  const prepared=h.preparations[0];
  assert.equal(prepared.configure,undefined);
  assert.deepEqual(prepared.config,{...selection,maxTokens:kind==='factCheck'?4096:2400});
 }
});
