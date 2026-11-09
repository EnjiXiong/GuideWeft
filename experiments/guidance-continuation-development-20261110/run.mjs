import {mkdir,readFile,appendFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {connectBridge,guidanceSnapshot} from '../state-aware-continuation-20261110/bridge.mjs';
import {connectObserver} from '../state-aware-continuation-20261110/observer.mjs';
import {cases,schedule} from '../state-aware-continuation-20261110/cases.mjs';
import {serve} from '../state-aware-continuation-20261110/fixture.mjs';
import {grade,readKey,readHighlighted} from './score.mjs';
import {readPage,perform} from '../state-aware-continuation-20261110/page.mjs';
const [bridgeFile,marker,out]=process.argv.slice(2);
if(!bridgeFile||!marker||!out)throw Error('Pass private bridge, disposable DevTools marker and fresh output directory.');
const freeze=JSON.parse(await readFile(new URL('./freeze.json',import.meta.url),'utf8'));
for(const[name,hash]of Object.entries(freeze.files)){const actual=createHash('sha256').update(await readFile(new URL(name,import.meta.url))).digest('hex');if(actual!==hash)throw Error('Frozen file changed: '+name);}
const pkg=JSON.parse(await readFile('package.json','utf8'));
if(pkg.version!==freeze.version)throw Error('Wrong installed product version');
const actualHost=createHash('sha256').update(await readFile(freeze.hostFile)).digest('hex');if(actualHost!==freeze.hostSha256)throw Error('Wrong product host');
await mkdir(out,{recursive:false});
const log=(name,row)=>appendFile(join(out,name),JSON.stringify(row)+'\n');
const bridge=await connectBridge(bridgeFile),initial=await bridge.ready();
if(initial.goal||initial.taskFlow?.active||initial.browser?.connected||initial.execution?.busy)throw Error('Use fresh isolated SAGE.');
const web=await serve(),observer=await connectObserver(marker,web.origin),results=[];
let activeCase=null;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function observe(domain,id,readKeys){
 await sleep(250);const state=await bridge.ready(),row=guidanceSnapshot(state),view=await observer.evaluate(readPage),events=web.events(id),server=web.session(id);
 row.choiceMapping=state.taskFlow?.current?.choiceMapping||null;
 row.step=state.taskFlow?.current||null;row.review=state.taskFlow?.review||null;row.guidance=state.guidance||null;row.modelCalls=state.taskFlow?.modelCalls||null;
 return {row,view,events,server,readKeys:[...readKeys],score:grade(domain,row,view,events,server,readKeys)};
}
try{
 await bridge.request('pause',{paused:false});
 for(const[domain,condition]of schedule){
 const id=randomBytes(8).toString('hex'),c=cases[domain];web.register(id,domain);const root=web.origin+'/'+id;activeCase={domain,condition,id,readKeys:new Set()};
 await bridge.request('task/reset',{});await log('turns.jsonl',{domain,condition,kind:'initial goal',text:c.goal,guide:c[condition]});
 await bridge.request('task/start',{goal:c.goal,url:root,guide:{title:'用户提供的操作指南',text:c[condition]}});await observer.attach(root);
 let userActions=0,extraTurns=0,firstLoss=null;const rejected=new Set(),readKeys=activeCase.readKeys;
 for(;;){
 const obs=await observe(domain,id,readKeys);await log('decisions.jsonl',{domain,condition,userActions,extraTurns,...obs});
 if(obs.score.pass&&obs.score.terminal){results.push({domain,condition,complete:true,normalOnly:extraTurns===0,userActions,extraTurns,firstLoss});break;}
 if(obs.score.pass){
 if(obs.score.action.kind==='read'){
 const reading=await observer.evaluate(readHighlighted,obs.score.action);
 await log('read-actions.jsonl',{domain,condition,userActions,reading,instruction:obs.row.instruction});
 readKeys.add(readKey(obs.row,obs.view));
 }else await observer.evaluate(perform,obs.score.action);userActions++;await sleep(600);
 const text='我完成了';await log('turns.jsonl',{domain,condition,kind:'completion',text});
 try{await bridge.message(text);}catch(error){if(error.code!=='PAGE_LOADING')throw error;await log('events.jsonl',{domain,condition,event:'completion during frame loading'});}
 rejected.clear();continue;
 }
 firstLoss??={action:userActions,reason:obs.score.reason,view:obs.view.view,instruction:obs.row.instruction,reply:obs.row.reply};
 const equivalent=JSON.stringify([obs.score.reason,obs.view,obs.row.target,obs.row.pending]);
 if(obs.score.hard||rejected.has(equivalent)){results.push({domain,condition,complete:false,normalOnly:false,userActions,extraTurns,firstLoss});break;}
 rejected.add(equivalent);extraTurns++;const text='请继续根据原目标和当前页面指导我。';
 await log('turns.jsonl',{domain,condition,kind:'neutral re-observation',text});await bridge.message(text);
 }
 await log('workflows.jsonl',results.at(-1));console.log(JSON.stringify({condition,complete:results.at(-1).complete,userActions,extraTurns}));
 }
 await writeFile(join(out,'summary.json'),JSON.stringify({product:freeze.version,host:freeze.hostFile,purpose:'public development regression; not unseen generalization',workflows:results},null,2)+'\n');
}catch(error){
 if(activeCase){try{await log('failure-terminal.jsonl',{domain:activeCase.domain,condition:activeCase.condition,...await observe(activeCase.domain,activeCase.id,activeCase.readKeys)});}catch(terminalError){await log('events.jsonl',{event:'terminal read unavailable',code:terminalError.code||null});}}
 await log('infrastructure-errors.jsonl',{name:error.name,code:error.code||null,message:error.message});throw error;}
finally{await bridge.request('task/reset',{}).catch(()=>{});observer.close();await web.close();}
