import {mkdir,readFile,appendFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {connectBridge,guidanceSnapshot} from './bridge.mjs';
import {connectObserver} from './observer.mjs';
import {task as c} from './case.mjs';
import {serve} from './fixture.mjs';
import {grade} from './score.mjs';
import {readPage,perform} from './page.mjs';
const [bridgeFile,marker,out]=process.argv.slice(2);
if(!bridgeFile||!marker||!out||!process.env.SAGE_HOLDOUT_CANDIDATE)throw Error('Use private isolated bridge, disposable marker, fresh output and SAGE_HOLDOUT_CANDIDATE manifest.');
const digest=data=>createHash('sha256').update(data).digest('hex');
const freeze=JSON.parse(await readFile(new URL('./freeze.json',import.meta.url),'utf8'));
for(const[name,hash]of Object.entries(freeze.files))if(digest(await readFile(new URL(name,import.meta.url)))!==hash)throw Error('Frozen evaluator changed: '+name);
const candidate=JSON.parse(await readFile(process.env.SAGE_HOLDOUT_CANDIDATE,'utf8'));
const packageData=await readFile('package.json'),pkg=JSON.parse(packageData);
if(pkg.version!==candidate.version||digest(packageData)!==candidate.packageSha256||digest(await readFile(candidate.hostFile))!==candidate.hostSha256)throw Error('Installed candidate differs from frozen product manifest.');
await mkdir(out,{recursive:false});
const log=(name,row)=>appendFile(join(out,name),JSON.stringify(row)+'\n');
const bridge=await connectBridge(bridgeFile),initial=await bridge.ready();
if(initial.goal||initial.taskFlow?.active||initial.browser?.connected||initial.execution?.busy)throw Error('Use fresh isolated SAGE.');
const web=await serve(),observer=await connectObserver(marker,web.origin),id=randomBytes(8).toString('hex');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const history={reads:[],actions:[]};let outcome;
web.register(id);
try{
  await writeFile(join(out,'provenance.json'),JSON.stringify({candidate,fixtureFreezeSha256:digest(await readFile(new URL('./freeze.json',import.meta.url)))},null,2)+'\n');
  await bridge.request('pause',{paused:false});
  await log('turns.jsonl',{kind:'initial goal',text:c.goal,guide:c.guide});
  const root=web.origin+'/'+id;
  await bridge.request('task/start',{goal:c.goal,url:root,guide:{title:'用户提供的操作指南',text:c.guide}});
  await observer.attach(root);
  for(;;){
    const state=await bridge.ready(),row={...guidanceSnapshot(state),step:state.taskFlow?.current||null};
    let view=await observer.evaluate(readPage);
    while(!view.ready){await sleep(100);view=await observer.evaluate(readPage);}
    const events=web.events(id),server=web.session(id),before=structuredClone(history),score=grade(row,view,events,server,before);
    await log('decisions.jsonl',{row,view,events,server,history:before,score});
    if(score.terminal&&score.pass){outcome={complete:true,normalOnly:true,userActions:history.actions.length,readingActions:history.reads.length,state:score.state,usability:score.usability,reason:score.reason};break;}
    if(!score.pass){outcome={complete:false,normalOnly:false,userActions:history.actions.length,readingActions:history.reads.length,state:score.state,usability:score.usability,reason:score.reason,hard:!!score.hard,repeated:!!score.repeated};break;}
    const action=score.action;
    await observer.evaluate(perform,action);
    history.actions.push(action);if(action.kind==='read')history.reads.push(action);
    await log('actions.jsonl',{number:history.actions.length,action});
    await sleep(450);
    await log('turns.jsonl',{kind:'completion',text:'我完成了'});
    await bridge.message('我完成了');
  }
  await writeFile(join(out,'summary.json'),JSON.stringify({candidate: candidate.version,workflow:outcome},null,2)+'\n');
  console.log(JSON.stringify(outcome));
}catch(error){await log('infrastructure-errors.jsonl',{name:error.name,code:error.code||null,message:error.message});throw error;}
finally{await bridge.request('task/reset',{}).catch(()=>{});observer.close();await web.close();}
