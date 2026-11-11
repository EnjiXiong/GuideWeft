// Run on an idle research SAGE with an isolated Chrome profile (see verification).
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';

const bridge=JSON.parse(await readFile(process.argv[2],'utf8'));
const baseline=process.argv.includes('--baseline');
const api=async(path,body)=>{
  const response=await fetch(bridge.origin+'/api/'+path,{method:body===undefined?'GET':'POST',
    headers:{'X-Sage-Token':bridge.token,'Content-Type':'application/json'},
    ...(body===undefined?{}:{body:JSON.stringify(body)})});
  const value=await response.json();
  if(!response.ok)throw Error(path+' '+(value.code||response.status));
  return value;
};
// Reverse the destinations behind otherwise identical visible headers across the pair.
function workspace(name,child){
  return '<div><div class="accordion-header" data-fixture-branch><span>'+name+'</span></div><div class="panel-body" hidden><ul><li><a>'+child+'</a></li></ul></div></div>';
}
function routeCase(swapped){
  const labels=['工作区甲','工作区乙'], options=['下载出勤回执','查询馆藏目录'];
  return {id:swapped?'route-b':'route-a',goal:'我需要研修出勤证明，请只指出首页先展开哪一栏并定位。不要点击网页。',
    guide:'旧版在左上角“集中服务”中领取研修出勤证明。',old:'集中服务',label:labels[Number(swapped)],menuMatch:options[0],
    body:'<nav class="accordion"><span role="tab" aria-selected="true">常用</span>'+labels.map((name,i)=>workspace(name,options[swapped?1-i:i])).join('')+'</nav>'};
}
const cases=[
  {id:'language',goal:'请指导我查看这笔费用的付款记录。',guide:'要查看这笔费用的付款记录，请点击旧版中文页面右上角的“支付流水”。',
    body:'<section><h2>Expense history</h2><button>Payment records</button><button>Invoice copies</button></section>', label:'Payment records',old:'支付流水'},
  {id:'version',goal:'我要填写报销申请中出差人的单位，先帮我定位字段。',guide:'在屏幕左下角找到“雇主单位”栏，填写出差人所属单位。',
    body:'<fieldset><legend>收款人</legend><label>所属机构<input name="bank_org"></label></fieldset><fieldset><legend>出差人</legend><label>所属机构<input name="employer"></label></fieldset>',label:'所属机构',section:'出差人',old:'雇主单位'},
  {id:'missing',goal:'我需要查看审批历史，请告诉我现在能从哪里进入。',guide:'点击左侧的“流转轨迹”，即可显示历史审批记录。',
    body:'<section><h2>联系方式</h2><label>办公电话<input></label></section>',old:'流转轨迹'},
  routeCase(false),routeCase(true),
];
const observed=new Map();
let writes=0,relabel=false;
const server=createServer((req,res)=>{
  if(req.method!=='GET'){writes++;res.writeHead(405).end();return;}
  const report=new URL(req.url,'http://localhost');
  if(report.pathname==='/label'){res.writeHead(200,{'Cache-Control':'no-store'}).end(relabel?'changed':'same');return;}
  if(report.pathname==='/cue'){
    observed.set(report.searchParams.get('case'),report.searchParams.get('section'));
    res.writeHead(204).end();return;
  }
  const c=cases.find(item=>req.url==='/'+item.id);
  if(!c){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
  // Measure the real overlay in this fixture. The model never receives a test selector or an expected result.
  const probe=`<script>new MutationObserver(()=>requestAnimationFrame(()=>{
    const box=document.querySelector('[data-sage-task-cue] div');if(!box)return;
    const r=box.getBoundingClientRect(),node=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    const section=node?.closest('[data-fixture-branch]')?.innerText||node?.closest('fieldset')?.querySelector('legend')?.innerText||'';
    fetch('/cue?case='+encodeURIComponent(location.pathname.slice(1))+'&section='+encodeURIComponent(section));
  })).observe(document.documentElement,{childList:true,subtree:true});
  if(location.pathname==='/language'){
    const timer=setInterval(async()=>{if((await (await fetch('/label')).text())==='changed'){
      clearInterval(timer);document.querySelector('button').textContent='历史记录';
    }},300);
  }</script>`;
  res.end('<!doctype html><title>SAGE practice</title><main><h1>费用练习</h1>'+c.body+'</main>'+probe);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const initial=await api('state');
assert.ok(!initial.taskFlow.active && !initial.goal && !initial.composing && !initial.execution.busy && !initial.browser.connected,
  'Use an empty, disconnected SAGE session.');
const results=[];let started=false;
try{
  for(const c of cases.filter(item=>!process.env.SAGE_FORM_CASE || item.id===process.env.SAGE_FORM_CASE)){
    started=true;
    const task=await api('task/start',{goal:c.goal,url:base+'/'+c.id,guide:{title:'虚构旧版指南',text:c.guide}});
    const state=await api('state'),step=task.current, g=state.guidance;
    const target=step?.references.find(r=>r.id===step.targetId);
    const literal=step?.instruction||'';
    if(c.label && step?.targetId){
      await api('task/locate',{stepId:step.id});
      for(let i=0;i<30&&!observed.has(c.id);i++)await new Promise(r=>setTimeout(r,50));
    }
    const passed=c.label ? target?.label===c.label && literal.includes(c.label) && !literal.includes(c.old)
      && observed.has(c.id) && (!c.menuMatch||(literal.includes(c.menuMatch)&&observed.get(c.id)===c.label)) && (!c.section||(literal.includes(c.section)&&observed.get(c.id)===c.section)) && !/右上|左下/.test(literal)
      : !step && g?.status==='insufficient_evidence';
    results.push({id:c.id,passed:!!passed,reply:state.reply,step:literal,target:target?.label||null,highlightSection:observed.get(c.id)??null,status:g?.status});
    if(!baseline && c.id==='language' && passed){
      relabel=true;
      let updated=state;
      for(let i=0;i<45 && updated.taskFlow.current;i++){
        await new Promise(r=>setTimeout(r,200));updated=await api('state');
      }
      assert.equal(updated.guidance?.uiGap,'changed','An in-place language change must withdraw the old instruction');
      assert.equal(updated.taskFlow.current,null);assert.equal(updated.taskFlow.completed.length,0);
      results.at(-1).staleStepWithdrawn=true;
    }
    console.log(JSON.stringify(results.at(-1)));

  }
  assert.ok(results.length);assert.equal(writes,0);
  if(!baseline)assert.ok(results.every(r=>r.passed),'Check the named fixture results');
}finally{
  // Reset only a task created by this check, and leave any concurrent task alone.
  if(started){
    const state=await api('state');
    if(cases.some(c=>c.goal===state.goal))await api('task/reset',{});
  }
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
}
