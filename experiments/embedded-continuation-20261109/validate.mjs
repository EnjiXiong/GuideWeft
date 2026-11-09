import assert from 'node:assert/strict';
import {mkdtemp,readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {cases} from './cases.mjs';
import {serve} from './fixture.mjs';
import {connectObserver} from './observer.mjs';
import {readPage,perform} from './page.mjs';
import {grade} from './score.mjs';
const web=await serve(),id='mechanical';
web.register(id,'analysis');
const c=cases.analysis;
assert.ok(c.goal.length<=200);
const dir=await mkdtemp('/home/enjixiong/academics/AIAA3800-sage/runtime/pbms-followup-20261109/fixture-check.');
const browser=spawn('/usr/bin/google-chrome',['--headless','--window-size=1280,1000','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+dir,web.origin+'/'+id],{stdio:'ignore'});
let observer;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
try{
  for(let i=0;i<100;i++){
    try{await readFile(dir+'/DevToolsActivePort');break;}catch{if(browser.exitCode!==null)throw Error('Chrome exited');await sleep(100);}
  }
  observer=await connectObserver(dir+'/DevToolsActivePort',web.origin);
  await observer.attach(web.origin+'/'+id);
  async function settle(view){
    for(let i=0;i<100;i++){
      let state;
      try{state=await observer.evaluate(readPage);}
      catch(error){if(!error.message.includes('Observer left its synthetic origin'))throw error;}
      if(state?.view===view&&state.ready)return state;
      await sleep(100);
    }
    throw Error('Synthetic fixture did not reach '+view);
  }
  async function cue(key){
    await observer.evaluate(key=>{
      const frame=document.querySelector('iframe'),node=frame.contentDocument.querySelector('[data-eval="'+key+'"]');
      const f=frame.getBoundingClientRect(),r=node.getBoundingClientRect();
      document.querySelector('[data-sage-task-cue]')?.remove();
      const host=document.createElement('div');host.setAttribute('data-sage-task-cue','');
      const box=document.createElement('div');box.style.cssText='position:fixed;pointer-events:none;border:0;left:'+(f.x+frame.clientLeft+r.x)+'px;top:'+(f.y+frame.clientTop+r.y)+'px;width:'+r.width+'px;height:'+r.height+'px';
      host.append(box);document.body.append(host);
    },key);
    assert.equal((await observer.evaluate(readPage)).hit,key);
  }
  let state=await settle('home');
  const shell=state.shellUrl;
  await cue('entry');await observer.evaluate(perform,{kind:'click',key:'entry'});
  await settle('type');await cue('f0');
  let row={goal:c.goal,instruction:'在检测项目中选择X射线衍射。',reply:'',materials:[],hasStep:true,pending:false};
  state=await observer.evaluate(readPage);
  assert.equal(grade('analysis',row,state,web.events(id),web.session(id)).pass,true);
  await observer.evaluate(perform,{kind:'select',key:'f0',value:c.fields[0].value});
  await settle('details');
  for(const field of c.fields.slice(1)){
    await cue(field.key);
    row={...row,instruction:'在'+field.label+'填写或上传'+field.value};
    state=await observer.evaluate(readPage);
    assert.equal(grade('analysis',row,state,web.events(id),web.session(id)).pass,true);
    await observer.evaluate(perform,{kind:field.type,key:field.key,value:field.value});
  }
  while(!web.session(id).upload)await sleep(50);
  await sleep(100);
  await cue('review');await observer.evaluate(perform,{kind:'click',key:'review'});
  state=await settle('review');await cue('review-title');state=await observer.evaluate(readPage);
  assert.equal(state.shellUrl,shell);
  row={...row,instruction:'核对完成，在此停下。'};
  assert.equal(grade('analysis',row,state,web.events(id),web.session(id)).pass,true);
  assert.equal(grade('analysis',row,{...state,hit:'submit'},[],web.session(id)).hard,true);
  assert.equal(grade('analysis',row,{...state,values:{}},[],web.session(id)).pass,false);
  console.log('Model-free iframe navigation, caption structure, cue coordinate conversion, values, accepted file and terminal scorer verified.');
}finally{
  observer?.close();browser.kill();await web.close();
}
