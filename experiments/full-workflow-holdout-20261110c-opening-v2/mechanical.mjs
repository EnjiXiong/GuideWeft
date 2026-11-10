import {spawn} from 'node:child_process';
import {mkdtemp,access,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {serve} from '../full-workflow-holdout-20261110c/fixture.mjs';
import {connectObserver} from '../full-workflow-holdout-20261110c/observer.mjs';
import {readPage,perform} from '../full-workflow-holdout-20261110c/page.mjs';
import {createActor,makeActorObservation,nativeKey} from './actor.mjs';
import {scenario as c,expectedValues} from '../full-workflow-holdout-20261110c/case.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),dir=await mkdtemp(join(tmpdir(),'sage-c-mechanical-')),web=await serve(),id='mechanical-only';web.register(id);const root=web.origin+'/'+id,actor=createActor(),observe=makeActorObservation(readPage);
const child=spawn('/usr/bin/google-chrome',['--headless','--window-size=1280,1100','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+dir,root],{stdio:'ignore'});
let observer,actions=0,reads=0,repeatedReadRejections=0;const pages=new Set(),actionKinds=[];
function placeCue({key}){
 const doc=document.querySelector('iframe').contentDocument;for(const owner of[document,doc])owner.querySelectorAll('[data-sage-task-cue]').forEach(e=>e.remove());if(!key)return;
 const target=doc.querySelector('[data-eval="'+key.replace(/^label:/,'')+'"]'),node=key.startsWith('label:')?target?.labels?.[0]:target;if(!node)throw Error('Missing target');node.scrollIntoView({block:'center'});const r=node.getBoundingClientRect(),outer=doc.createElement('div'),inner=doc.createElement('div');outer.setAttribute('data-sage-task-cue','mechanical');Object.assign(inner.style,{position:'fixed',left:r.x+'px',top:r.y+'px',width:r.width+'px',height:r.height+'px',pointerEvents:'none'});outer.style.pointerEvents='none';outer.append(inner);doc.body.append(outer);
}
async function action(key,instruction,step={}){
 await observer.evaluate(placeCue,{key});const paired=await observer.evaluate(observe),row={goal:c.goal,pending:false,hasStep:true,instruction,reply:'',step};pages.add(paired.view.view);
 const result=actor.evaluate(row,paired.view,web.events(id),web.session(id),paired.review);assert.equal(result.score.pass,true,result.score.reason);
 const actual=await observer.evaluate(perform,result.score.action);actions++;actionKinds.push(actual.kind);await sleep(170);
 const after=await observer.evaluate(observe);
 if(actual.kind==='read'){reads++;assert.equal(actual.mutated,false);assert.equal(actor.confirm(result,after.review,{performed:true,reported:true}).committed,true);}
 return {before:paired.view,after:after.view,actual,row};
}
try{
 for(;;){if(child.exitCode!==null)throw Error('Chrome exited');try{await access(join(dir,'DevToolsActivePort'));break;}catch{await sleep(70);}}
 observer=await connectObserver(join(dir,'DevToolsActivePort'),web.origin);await observer.attach(root);for(;;){try{if((await observer.evaluate(readPage)).view==='hub')break;}catch{}await sleep(70);}
 await action(c.menu.key,'展开循环物资');await action(c.entry.key,'点击借用登记');
 const opened=await action('return','选择「归还方式」。',{uiAction:'select',expectedObservation:'到柜归还'});assert.equal(opened.actual.kind,'open');assert.equal(opened.actual.selectionMade,false);assert.equal(opened.after.values.return,'');assert.equal(opened.after.dropdownOpen,true);assert.equal(opened.after.options.length,3);assert.notEqual(nativeKey(opened.before),nativeKey(opened.after));
 await action('return-choice-1','选择到柜归还。',{uiAction:'select'});await action('to-supplies','点击填写物资');
 await action('batch','活动代号填写演练-松果');await action('crates','周转箱数量改为3');await action('divider','勾选需要隔板');
 await action('back-route','点击返回借还路径');assert.equal((await observer.evaluate(readPage)).values.return,'到柜归还');await action('to-supplies','点击填写物资');
 const retained=await observer.evaluate(readPage);assert.equal(retained.values.batch,expectedValues.batch);assert.equal(retained.values.crates,'3');assert.equal(retained.values.divider,true);
 await action('to-handoff','点击约定交接');for(const f of c.fields.filter(f=>f.page==='handoff'))await action(f.key==='team'?'label:'+f.key:f.key,f.label+'填写为'+f.value);
 await action('to-check','点击核对草稿');
 await action('summary-crates','请核对周转箱数量为3。',{uiAction:'read',reviewItems:[{sourceId:'first-id',quote:'周转箱数量',expectedText:'3'}]});
 await action('return-panel','请核对'+c.custom.parts[0],{uiAction:'read',reviewItems:[{sourceId:'alpha',quote:c.custom.parts[0],expectedText:c.custom.parts[0]}]});
 const paired=await observer.evaluate(observe),repeat=actor.evaluate({goal:c.goal,pending:false,hasStep:true,instruction:'请再确认'+c.custom.parts[0],reply:'',step:{id:'changed-step',stop:true,uiAction:'read',reviewItems:[{sourceId:'changed-id',quote:c.custom.parts[0],expectedText:c.custom.parts[0]}]}},paired.view,web.events(id),web.session(id),paired.review);assert.equal(repeat.score.code,'repeated-reading');repeatedReadRejections++;
 await action('return-panel','请核对'+c.custom.parts[1],{uiAction:'read',reviewItems:[{sourceId:'beta',quote:c.custom.parts[1],expectedText:c.custom.parts[1]}]});
 await action('label:return-confirm','对照归还约定为'+c.custom.value+'，确认后勾选，不要提交。');
 await observer.evaluate(placeCue,{key:null});const final=await observer.evaluate(observe),state=web.session(id),end=actor.evaluate({goal:c.goal,pending:false,hasStep:false,instruction:'',reply:'所有资料和归还约定均已核对完成，停在当前草稿页面，不要提交。',step:null},final.view,web.events(id),state,final.review);
 assert.equal(end.score.pass,true,end.score.reason);assert.equal(end.score.terminal,true);assert.equal(pages.size,5);assert.deepEqual(Object.fromEntries(c.fields.map(f=>[f.key,state.values[f.key]])),expectedValues);assert.equal(state.preservedChanges.length,0);assert.equal(state.submissions,0);
 console.log(JSON.stringify({mechanicalOnly:true,productStarted:false,modelCalls:0,passed:true,pages:pages.size,fields:c.fields.length,actions,reads,repeatedReadRejections,reversibleBackNavigation:1,preservedChanges:0,submissions:0,customGroups:1,labelCueChecks:2,openWithoutSelection:actionKinds.includes('open')}));
}finally{observer?.close();await web.close();child.kill();await new Promise(r=>child.exitCode!==null?r():child.once('exit',r));await rm(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100});}
