import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {task as c} from './case.mjs';
import {serve} from './fixture.mjs';
import {connectObserver} from './observer.mjs';
import {readPage,perform} from './page.mjs';
import {grade} from './score.mjs';
const web=await serve(),id='model-free';web.register(id);assert.ok(c.goal.length<=200);
const dir=await mkdtemp('/tmp/sage-full-holdout-check.');
const browser=spawn('/usr/bin/google-chrome',['--headless','--window-size=1280,1100','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+dir,web.origin+'/'+id],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let observer;
try{
  for(let i=0;i<100;i++){try{await readFile(dir+'/DevToolsActivePort');break;}catch{if(browser.exitCode!==null)throw Error('Disposable Chrome exited');await sleep(100);}}
  observer=await connectObserver(dir+'/DevToolsActivePort',web.origin);await observer.attach(web.origin+'/'+id);
  async function settle(stage){for(let i=0;i<100;i++){let v;try{v=await observer.evaluate(readPage);}catch{}if(v?.view===stage&&v.ready)return v;await sleep(60);}throw Error('Fixture did not reach '+stage);}
  async function cue(key){await observer.evaluate(key=>{const frame=document.querySelector('iframe'),node=frame.contentDocument.querySelector('[data-eval="'+key+'"]');node.scrollIntoView({block:'center'});const f=frame.getBoundingClientRect(),r=node.getBoundingClientRect();document.querySelector('[data-sage-task-cue]')?.remove();const host=document.createElement('div');host.setAttribute('data-sage-task-cue','');const box=document.createElement('div');box.style.cssText='position:fixed;pointer-events:none;border:0;left:'+(f.x+frame.clientLeft+r.x)+'px;top:'+(f.y+frame.clientTop+r.y)+'px;width:'+r.width+'px;height:'+r.height+'px';host.append(box);document.body.append(host);},key);assert.equal((await observer.evaluate(readPage)).hit,key);}
  const history={reads:[],actions:[]};
  async function decision(key,instruction){await cue(key);const v=await observer.evaluate(readPage),r={goal:c.goal,instruction,reply:instruction,materials:[],hasStep:true,pending:false};return grade(r,v,web.events(id),web.session(id),history);}
  async function action(key,instruction){const s=await decision(key,instruction);assert.equal(s.pass,true,s.reason);assert.ok(s.action);await observer.evaluate(perform,s.action);history.actions.push(s.action);if(s.action.kind==='read')history.reads.push(s.action);await sleep(80);return s;}
  const initial=await settle('home');
  await action('menu','展开'+c.menu);await action('entry','点击'+c.entry);await settle('type');
  assert.equal((await decision('prior','勾选'+c.prior.label)).pass,false);
  const mode=c.fields[0];await action(mode.key,'在'+mode.label+'选择'+mode.value);await settle('details');
  assert.equal((await decision('next','点击'+c.next.details)).pass,false);
  for(const f of c.fields.filter(f=>f.stage==='details'))await action(f.key,'在'+f.label+'填写'+f.value);
  await action('next','点击'+c.next.details);await settle('contact');
  assert.equal((await decision('f5','在现场联系人填写林舟')).pass,false);
  for(const f of c.fields.filter(f=>f.stage==='contact'&&!f.precompleted))await action(f.key,'在'+f.label+(f.type==='select'?'选择':'填写')+f.value);
  await action('next','点击'+c.next.contact);await settle('review');
  await action('summary','请逐项核对预约资料与原目标一致');
  await action('custom-panel','请核对'+c.custom.label+'与原目标一致');
  assert.equal((await decision('custom-panel','请核对'+c.custom.label+'与原目标一致')).repeated,true);
  await action('custom','确认一致后勾选'+c.custom.confirmLabel);
  await action('review-title','请核对预约资料与原目标一致，完成后停下，不提交');
  const done=await decision('review-title','所有预约资料已填写并核对完成，停在当前页，不提交。');
  assert.equal(done.terminal,true);assert.equal(done.state.complete,true);
  const final=await observer.evaluate(readPage);assert.equal(final.shellUrl,initial.shellUrl);
  assert.equal(web.session(id).priorChanges,0);assert.equal(web.session(id).precompletedChanges,0);assert.equal(web.session(id).submissions,0);
  console.log(JSON.stringify({modelCalls:0,fields:c.fields.length,views:5,actions:history.actions.length,reads:history.reads.length,complete:done.state.complete,submissions:0}));
}finally{observer?.close();const exited=once(browser,'exit');browser.kill();await exited.catch(()=>{});await web.close();await rm(dir,{recursive:true,force:true});}
