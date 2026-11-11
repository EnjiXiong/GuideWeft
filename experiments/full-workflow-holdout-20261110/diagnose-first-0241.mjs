import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {serve} from './fixture.mjs';
import {connectObserver} from './observer.mjs';
import {readPage} from './page.mjs';
import {PAGE_STATE,pageObservationScript} from '../../prototypes/aoi-companion/lib/chrome-observer.mjs';
import {menuExplorationScript} from '../../prototypes/aoi-companion/lib/menu-exploration.mjs';

const sourceCommit='95136e497b9439c6c9d2d19017431c994735ad82';
const repo='/home/enjixiong/academics/AIAA3800-sage/sage';
const hashes={};
for(const name of ['chrome-observer.mjs','menu-exploration.mjs','page-label.mjs','page-surface.mjs']){
  const path='prototypes/aoi-companion/lib/'+name,current=await readFile(repo+'/'+path),frozen=execFileSync('git',['show',sourceCommit+':'+path],{cwd:repo});
  assert.deepEqual(current,frozen);hashes[name]=createHash('sha256').update(current).digest('hex');
}
const web=await serve(),id='model-free-diagnostic';web.register(id);
const dir=await mkdtemp('/tmp/sage-heldout-diagnostic.');
const browser=spawn('/usr/bin/google-chrome',['--headless','--window-size=1280,1100','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+dir,web.origin+'/'+id],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let observer;
try{
  for(let i=0;i<100;i++){try{await readFile(dir+'/DevToolsActivePort');break;}catch{if(browser.exitCode!==null)throw Error('Disposable browser exited');await sleep(100);}}
  observer=await connectObserver(dir+'/DevToolsActivePort',web.origin);await observer.attach(web.origin+'/'+id);
  let view;while(!view?.ready){try{view=await observer.evaluate(readPage);}catch(error){if(!error.message.includes('Observer left its synthetic origin'))throw error;}if(!view?.ready)await sleep(100);}
  const evaluate=code=>observer.evaluate(code=>(0,eval)('('+code+')')(),code);
  const before=await evaluate(PAGE_STATE);
  const automatic=await evaluate(menuExplorationScript({url:before.url,epoch:before.epoch,visited:[]}));
  const observation=await evaluate(pageObservationScript(true));
  const targets=observation.evidence.filter(e=>e.ui?.expanded===false);
  assert.equal(targets.length,1);
  const target=targets[0];
  const targeted=await evaluate(menuExplorationScript({url:before.url,epoch:before.epoch,visited:[],target}));
  const after=await evaluate(PAGE_STATE);
  const result={kind:'separate model-free diagnosis after failed first run',sourceCommit,sourceHashes:hashes,
    modelCalls:0,automaticExploration:automatic,targetedExploration:targeted,
    observedTarget:{kind:target.kind,widget:target.ui.widget,expanded:target.ui.expanded,enabled:target.ui.enabled},
    sameTopDocument:before.url===after.url&&before.epoch===after.epoch,
    menuRemainsClosed:!(await observer.evaluate(readPage)).menuOpen,
    serverChangeEvents:web.events(id).filter(e=>e.kind==='change').length,submissions:web.session(id).submissions,
    inference:'A stable disclosure was exposed as an expandable target but rejected by the navigation-only expansion script. The initial HTTP error alone does not retain enough information to prove the exact original branch or count model requests.'};
  await writeFile(new URL('./diagnosis-first-0241.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result));
}finally{observer?.close();const exited=once(browser,'exit');browser.kill();await exited.catch(()=>{});await web.close();await rm(dir,{recursive:true,force:true});}
