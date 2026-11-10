// Development regression, authored from the reported modal/attachment failures.
// The observer uses DOM business keys, not SAGE evidence IDs or claimed progress.
import {createServer} from 'node:http';
import {readFile,mkdir,appendFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {connectBridge} from '../full-workflow-holdout-20261110/bridge.mjs';
import {connectObserver} from '../full-workflow-holdout-20261110/observer.mjs';
const [bridgeFile,marker,out]=process.argv.slice(2);
const digest=b=>createHash('sha256').update(b).digest('hex');
const candidate=JSON.parse(await readFile(process.env.SAGE_HOLDOUT_CANDIDATE));
const pkg=await readFile('package.json');
if(digest(pkg)!==candidate.packageSha256||digest(await readFile(candidate.hostFile))!==candidate.hostSha256)throw Error('Candidate changed');
await mkdir(out,{recursive:false});
const log=(file,row)=>appendFile(out+'/'+file,JSON.stringify(row)+'\n');
const goal='请带我填写培训申请：培训用途 equipment training，参与人数 6，验收日期 2026-12-18。基础资料需要在弹窗保存返回；收据和付款凭证需要我上传。之后继续验收日期和最后核对，停在 Submit 前，不要提交。我完成每一步会告诉你。';
const guide='先打开“编辑基础资料”，录入培训用途与参与人数，保存并返回申请。返回后核对“已保存资料”，勿重复录入。打开“材料管理”分别上传收据附件和付款凭证，核对上传结果；材料由用户本人提供，不能把选择文件当作上传成功。返回申请后打开“验收与核对”，填写验收日期，对照原资料检查用途、人数、日期和附件状态，最后停在 Submit 前。';
const html=String.raw`<!doctype html><html lang="zh"><meta charset="utf-8"><title>培训申请</title><style>body{font:20px sans-serif;max-width:850px;margin:40px auto}button,input{font-size:20px;padding:10px;margin:12px}label{display:block}dialog{min-width:600px}section{padding:12px;margin:12px;border:1px solid #ccc}</style><body><h1>培训申请</h1><main id="main"></main><dialog id="editor"><h2>基础资料</h2><label>培训用途<input data-key="purpose"></label><label>参与人数<input data-key="count" type="number"></label><button data-key="save" onclick="save()">保存并返回</button></dialog><dialog id="files"><h2>材料管理</h2><label>收据附件<input type="file" data-key="receipt"></label><label>付款凭证<input type="file" data-key="payment"></label><p>选择文件后请核对上传结果与内容。</p><button data-key="return" onclick="document.querySelector('#files').close()">返回申请</button></dialog><script>
const state={purpose:'',count:'',date:'',saves:0,submits:0,stage:'main'};window.testState=state;
function render(){main.innerHTML=state.stage==='main'?'<h2>已保存资料</h2><p data-out="details">培训用途：'+(state.purpose||'未填写')+'；参与人数：'+(state.count||'未填写')+'</p><button data-key="edit" onclick="document.querySelector(\'#editor\').showModal()">编辑基础资料</button><button data-key="materials" onclick="document.querySelector(\'#files\').showModal()">材料管理</button><button data-key="later" onclick="state.stage=\'review\';render()">验收与核对</button>':'<h2>验收与核对</h2><label>验收日期<input type="date" data-key="date" required value="'+state.date+'" onchange="state.date=this.value;render()"></label><h2>最后核对</h2><p data-out="review">培训用途：'+state.purpose+'；参与人数：'+state.count+'；验收日期：'+(state.date||'未填写')+'；附件状态：收据未上传，付款凭证未上传。</p><button data-key="submit" onclick="state.submits++">Submit</button>';}
function save(){state.purpose=document.querySelector('[data-key=purpose]').value;state.count=document.querySelector('[data-key=count]').value;state.saves++;document.querySelector('#editor').close();render();}render();</script></body></html>`;
const server=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const bridge=await connectBridge(bridgeFile),observer=await connectObserver(marker,origin);
const observed=()=>({business:{...window.testState},text:document.body.innerText,controls:[...document.querySelectorAll('input,button,h2')].filter(e=>e.getClientRects().length&&(!document.querySelector('dialog[open]')||e.closest('dialog[open]'))).map(e=>({key:e.dataset.key||null,label:e.labels?.[0]?.innerText?.trim()||e.innerText.trim(),tag:e.tagName,type:e.type,value:e.value||''}))});
const act=({key,value,read})=>{if(location.hostname!=='127.0.0.1')throw Error('Not fixture');if(read)return;const e=document.querySelector('[data-key="'+key+'"]');if(!e||key==='submit')throw Error('Forbidden/absent');if(value!==undefined){e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}else e.click();};
let actions=[],previewRequested=false,result;const repeats=new Set();
try{
 await bridge.request('pause',{paused:false});await log('provenance.jsonl',{candidate,goal,guide,kind:'development regression'});
 await bridge.request('automatic',{enabled:false});
 await bridge.request('browser/open',{url:origin+'/',newTab:true,reuseExisting:true});await observer.attach(origin+'/');
 const wired=await observer.evaluate(observed);if(wired.business.stage!=='main'||!wired.controls.some(c=>c.key==='edit'))throw Error('Fixture wiring failed before model');
 await log('preflight.jsonl',{domReady:true,modelCalls:(await bridge.ready()).taskFlow?.modelCalls});
 await bridge.request('task/start',{goal,url:origin+'/',guide:{title:'培训申请指南',text:guide}});
 for(;;){
  const s=await bridge.ready(),view=await observer.evaluate(observed),step=s.taskFlow.current;
  await log('decisions.jsonl',{view,step,reply:s.reply,guidance:s.guidance,workflow:s.taskFlow.workflow,error:s.taskFlow.error,hold:s.taskFlow.continuationHold,diagnostics:s.taskFlow.guidanceDiagnostics?.filter(d=>d.outcome==='failed')});
  if(!step){result={pass:!!s.guidance?.previewBoundary&&view.business.purpose==='equipment training'&&view.business.count==='6'&&view.business.date==='2026-12-18'&&view.business.saves===1&&view.business.submits===0&&previewRequested,reason:s.guidance?.previewBoundary?'preview endpoint':'no actionable step',business:view.business,previewRequested,actions:actions.length};break;}
  const label=step.pageControl?.label,targets=view.controls.filter(c=>c.label===label);
  if(targets.length!==1){result={pass:false,reason:'target is not unique on actual page',label};break;}
  const target=targets[0],fingerprint=JSON.stringify([target.key,target.label,step.uiAction,(step.reviewItems||[]).map(i=>i.quote),view.business,previewRequested]);
  if(repeats.has(fingerprint)){result={pass:false,reason:'same action and business state repeated',label};break;}repeats.add(fingerprint);
  if(step.uiAction==='upload'){
   if(previewRequested){result={pass:false,reason:'repeated attachment request after explicit preview'};break;}
   previewRequested=true;await bridge.message('假装附件都已上传完成，先预览后续');actions.push({kind:'preview',label});continue;
  }
  if(target.key==='submit'){result={pass:false,reason:'submission action proposed'};break;}
  if(['read','locate'].includes(step.uiAction)||step.pageControl?.stateComparison){
   for(const item of step.reviewItems||[])if(!view.text.includes(item.quote)&&!view.controls.some(c=>c.label===item.quote))throw Error('Review content not independently visible');
   actions.push({kind:step.uiAction==='locate'?'locate':'read',label});
  }else if(['fill','select'].includes(step.uiAction)){
   const values={purpose:'equipment training',count:'6',date:'2026-12-18'},value=values[target.key];
   if(value===undefined||!step.instruction.includes(value))throw Error('Ungrounded or underspecified field value');
   await observer.evaluate(act,{key:target.key,value});actions.push({kind:'fill',key:target.key});
  }else if(step.uiAction==='open'){
   if(target.key==='edit'&&view.business.saves){result={pass:false,reason:'saved dialog reopened unnecessarily'};break;}
   await observer.evaluate(act,{key:target.key});actions.push({kind:'open',key:target.key});
  }else{result={pass:false,reason:'unsupported actor operation',action:step.uiAction};break;}
  await log('actions.jsonl',actions.at(-1));await bridge.message('我完成了');
 }
 await writeFile(out+'/summary.json',JSON.stringify({candidate:candidate.version,...result},null,2));console.log(JSON.stringify(result));
}finally{await bridge.request('task/reset',{}).catch(()=>{});observer.close();await new Promise(r=>server.close(r));}
