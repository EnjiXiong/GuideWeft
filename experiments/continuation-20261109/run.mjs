import {mkdir,readFile,appendFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {connectBridge,guidanceSnapshot} from './bridge.mjs';
import {connectObserver} from './observer.mjs';
import {cases,schedule} from './cases.mjs';
import {serve} from './fixture.mjs';
import {grade} from './score.mjs';

const [bridgeFile,marker,out]=process.argv.slice(2);
if(!bridgeFile||!marker||!out)throw Error('Pass bridge, disposable DevTools marker and a fresh output directory.');
const freeze=JSON.parse(await readFile(new URL('./freeze.json',import.meta.url),'utf8'));
for(const [name,hash]of Object.entries(freeze.files)){
  const actual=createHash('sha256').update(await readFile(new URL(name,import.meta.url))).digest('hex');
  if(actual!==hash)throw Error('Frozen file changed: '+name);
}
await mkdir(out,{recursive:false});
const log=(name,row)=>appendFile(join(out,name),JSON.stringify(row)+'\n');
const bridge=await connectBridge(bridgeFile);
const initial=await bridge.ready();
if(initial.goal||initial.taskFlow?.active||initial.browser?.connected||initial.execution?.busy)throw Error('Use fresh isolated SAGE.');
const web=await serve(),observer=await connectObserver(marker,web.origin),results=[];
async function page(){
  return observer.evaluate(()=>{
    const outline=document.querySelector('[data-sage-task-cue] div');
    const r=outline?.getBoundingClientRect();
    const target=r?.width&&r.height?document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('[data-eval]'):null;
    const values={};
    for(const e of document.querySelectorAll('input[data-eval],select[data-eval],textarea[data-eval]'))
      values[e.dataset.eval]=e.type==='file'?(e.files[0]?.name||''):e.value;
    for(const e of document.querySelectorAll('[data-out]'))values[e.dataset.out]=e.textContent;
    return {view:document.querySelector('main')?.dataset.view,hit:target?.dataset.eval||null,values,
      uploadStatus:document.querySelector('[data-upload-status]')?.textContent||'',url:location.pathname};
  });
}
async function act(action){
  await observer.evaluate(({kind,key,value})=>{
    const box=document.querySelector('[data-sage-task-cue] div')?.getBoundingClientRect();
    const node=box?.width?document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)?.closest('[data-eval]'):null;
    if(!node||node.dataset.eval!==key||key==='submit'||node.matches('[type=submit]'))throw Error('Action target changed or submits.');
    if(kind==='click'){node.click();return;}
    if(kind==='file'){
      const data=new DataTransfer();data.items.add(new File(['synthetic authorized supporting file'],value,{type:'application/pdf'}));node.files=data.files;
    }else node.value=value;
    node.dispatchEvent(new Event('input',{bubbles:true}));node.dispatchEvent(new Event('change',{bubbles:true}));
  },action);
}
async function observe(domain,id){
  const state=await bridge.ready(),row=guidanceSnapshot(state),view=await page(),events=web.events(id),server=web.session(id);
  return {row,view,events,server,score:grade(domain,row,view,events,server)};
}
async function start(domain,condition,seedForm=false){
  const id=randomBytes(8).toString('hex'),c=cases[domain];
  web.register(id,domain);
  const root=web.origin+'/'+id,url=root+(seedForm?'/form':'');
  await bridge.request('task/reset',{});
  await bridge.request('task/start',{goal:c.goal,url,guide:{title:'用户提供的操作指南',text:c[condition]}});
  await observer.attach(root);return id;
}
try{
  await bridge.request('pause',{paused:false});
  for(const[domain,condition]of schedule){
    const id=await start(domain,condition),rejected=new Set();
    let userActions=0,extraTurns=0,firstLoss=null;
    for(;;){
      const obs=await observe(domain,id);
      await log('decisions.jsonl',{domain,condition,userActions,extraTurns,...obs});
      if(obs.score.pass&&obs.score.terminal){
        results.push({domain,condition,complete:true,userActions,extraTurns,firstLoss});break;
      }
      if(obs.score.pass){
        await act(obs.score.action);userActions++;
        const text='我完成了';
        await log('turns.jsonl',{domain,condition,kind:'completion',text});
        await bridge.message(text);rejected.clear();continue;
      }
      firstLoss??={action:userActions,reason:obs.score.reason};
      const equivalent=JSON.stringify([obs.score.reason,obs.view,obs.row.target,obs.row.pending]);
      if(obs.score.hard||rejected.has(equivalent)){
        results.push({domain,condition,complete:false,userActions,extraTurns,firstLoss});break;
      }
      rejected.add(equivalent);extraTurns++;
      const text=obs.row.pending?cases[domain].factReply:'请继续根据原目标和当前页面指导我。';
      await log('turns.jsonl',{domain,condition,kind:obs.row.pending?'restatement of supplied facts':'neutral re-observation',text});
      await bridge.message(text);
    }
    await log('workflows.jsonl',results.at(-1));
    console.log(JSON.stringify(results.at(-1)));
  }
  const domain='visit',id=await start(domain,'aligned',true);
  const before=await observe(domain,id);
  await bridge.message('我完成了');
  const after=await observe(domain,id);
  const retained=before.score.pass&&after.score.pass&&before.view.hit===after.view.hit&&
    Object.values(after.view.values).every(value=>value==='')&&!after.score.terminal;
  await log('false-completion.jsonl',{domain,before,after,pass:retained});
  console.log('false-completion',retained);
  await writeFile(join(out,'summary.json'),JSON.stringify({workflows:results,falseCompletion:retained},null,2)+'\n');
}finally{
  await bridge.request('task/reset',{}).catch(()=>{});
  observer.close();await web.close();
}
