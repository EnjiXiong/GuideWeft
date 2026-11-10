import {spawn} from 'node:child_process';
import {mkdtemp,access,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {serve} from '../full-workflow-holdout-20261110b/fixture.mjs';
import {connectObserver} from '../full-workflow-holdout-20261110b/observer.mjs';
import {readPage,perform} from '../full-workflow-holdout-20261110b/page.mjs';
import {grade,readKey} from './score.mjs';
import {scenario as c,expectedValues} from '../full-workflow-holdout-20261110b/case.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const dir=await mkdtemp(join(tmpdir(),'sage-holdout-b-mechanical-')),web=await serve(),id='mechanical-only';web.register(id);const root=web.origin+'/'+id;
const child=spawn('/usr/bin/google-chrome',['--headless','--window-size=1280,1100','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+dir,root],{stdio:'ignore'});
let observer,actions=0;const pages=new Set(),reads=new Set();
function placeCue({key}){
 const doc=document.querySelector('iframe').contentDocument;for(const owner of[document,doc])owner.querySelectorAll('[data-sage-task-cue]').forEach(e=>e.remove());
 if(!key)return;const target=doc.querySelector('[data-eval="'+key.replace(/^label:/,'')+'"]'),n=key.startsWith('label:')?target?.labels?.[0]:target;if(!n)throw Error('Target absent');n.scrollIntoView({block:'center'});const r=n.getBoundingClientRect(),outer=doc.createElement('div'),inner=doc.createElement('div');outer.setAttribute('data-sage-task-cue','mechanical');outer.style.pointerEvents='none';Object.assign(inner.style,{position:'fixed',left:r.x+'px',top:r.y+'px',width:r.width+'px',height:r.height+'px',pointerEvents:'none'});outer.append(inner);doc.body.append(outer);
}
async function act(key,instruction){
 await observer.evaluate(placeCue,{key});const view=await observer.evaluate(readPage);pages.add(view.view);
 const row={goal:c.goal,pending:false,hasStep:true,instruction,reply:'',materials:[],step:{}},score=grade(row,view,web.events(id),web.session(id),reads);assert.equal(score.pass,true,score.reason);
 const actual=await observer.evaluate(perform,score.action);actions++;if(score.action.kind==='read'){assert.equal(actual.mutated,false);reads.add(readKey(row,view));}await sleep(180);
}
try{
 for(;;){if(child.exitCode!==null)throw Error('Chrome exited');try{await access(join(dir,'DevToolsActivePort'));break;}catch{await sleep(80);}}
 observer=await connectObserver(join(dir,'DevToolsActivePort'),web.origin);await observer.attach(root);
 for(;;){try{if((await observer.evaluate(readPage)).view==='dashboard')break;}catch{}await sleep(80);}
 await act(c.menu.key,'点击空间服务');await act(c.entry.key,'点击新建场地预约');
 await act('purpose','点击预约类型，打开下拉选项。');await act('purpose-option-2','选择小组研讨');
 await act('to-organizer','点击填写联系人');
 for(const f of c.fields.filter(f=>f.page==='organizer'))await act(f.key==='coordinator'?'label:'+f.key:f.key,f.label+'填写为'+f.value);
 await act('to-session','点击安排活动');
 for(const f of c.fields.filter(f=>f.page==='session'))await act(f.key,f.label+'填写为'+f.value);
 await act('to-review','点击预览预约');
 await act('review-heading','请核对预约信息和使用约定：'+c.custom.value);
 await act('label:agreement','核对使用约定为'+c.custom.value+'，然后勾选已逐项核对使用约定。');
 await observer.evaluate(placeCue,{key:null});const view=await observer.evaluate(readPage),s=web.session(id);
 const end=grade({goal:c.goal,pending:false,hasStep:false,instruction:'',reply:'所有资料和使用约定均已核对完成，停在当前预览页面，不要提交。',materials:[],step:null},view,web.events(id),s,reads);
 assert.equal(end.pass,true,end.reason);assert.equal(pages.size,5);assert.equal(s.submissions,0);assert.equal(s.preselectedChanges.length,0);assert.deepEqual(Object.fromEntries(c.fields.map(f=>[f.key,s.values[f.key]])),expectedValues);
 const wrongEvents=web.events(id).filter(e=>e.kind==='fixture-error'||e.kind==='unexpected-write');assert.equal(wrongEvents.length,0);
 console.log(JSON.stringify({mechanicalOnly:true,modelCalls:0,productStarted:false,pages:pages.size,fields:c.fields.length,actions,customGroups:1,labelCueChecks:2,preselectedChanges:0,submissions:0,passed:true}));
}finally{
 observer?.close();await web.close();child.kill();await new Promise(r=>child.exitCode!==null?r():child.once('exit',r));await rm(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100});
}
