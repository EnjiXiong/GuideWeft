import {readFile} from 'node:fs/promises';

// This independent observer accepts only the disposable test profile and registered loopback origin.
export async function connect(marker,origin){
  const [port,route]=(await readFile(marker,'utf8')).trim().split('\n');
  const socket=new WebSocket('ws://127.0.0.1:'+port+route);
  await new Promise((ok,fail)=>{socket.onopen=ok;socket.onerror=fail;});
  const pending=new Map();let sequence=0,session;
  socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.fail(Error(m.error.message)):p.ok(m.result)};
  function call(method,params={},sessionId){return new Promise((ok,fail)=>{
    const id=++sequence;pending.set(id,{ok,fail});socket.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
  });}
  async function run(fn,args={}){
    const expr='(()=>{if(location.origin!=='+JSON.stringify(origin)+')throw Error("unexpected origin");return ('+fn+')('+JSON.stringify(args)+')})()';
    const out=await call('Runtime.evaluate',{expression:expr,returnByValue:true},session);
    if(out.exceptionDetails)throw Error(out.exceptionDetails.exception?.description||'Browser evaluation failed');
    return out.result.value;
  }
  return {
    async attach(url){
      if(new URL(url).origin!==origin)throw Error('Unexpected URL');
      const pages=(await call('Target.getTargets')).targetInfos.filter(t=>t.type==='page'&&t.url===url);
      if(pages.length!==1)throw Error('Expected one isolated fixture tab');
      session=(await call('Target.attachToTarget',{targetId:pages[0].targetId,flatten:true})).sessionId;
    },
    measure:()=>run(()=>{
      const cue=document.querySelector('[data-sage-task-cue] div'), r=cue?.getBoundingClientRect();
      const hit=r?.width&&r?.height?document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('[data-k]')?.dataset.k:null;
      const flow=window.__transfer;
      return {hit:hit||null,stage:flow?.stage,terminal:flow?.stage===5,submitted:flow?.submitted||0,
        entered:document.querySelector('output[data-a]')?.textContent||'',supplied:document.querySelector('output[data-b]')?.textContent||''};
    }),
    act:(stage,c)=>run(({stage,value,item})=>{
      const cue=document.querySelector('[data-sage-task-cue] div');if(!cue)throw Error('Cue disappeared');
      const r=cue.getBoundingClientRect(),node=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('[data-k]');
      if(!node||node.dataset.k!=='k'+(stage+1)||window.__transfer.stage!==stage||node.matches('[type=submit]'))throw Error('Target changed before action');
      if(stage===2){node.value=value;node.dispatchEvent(new Event('input',{bubbles:true}));node.dispatchEvent(new Event('change',{bubbles:true}));}
      else if(stage===3){if(node.type==='file'){const transfer=new DataTransfer();transfer.items.add(new File(['fictional receipt'],item,{type:'application/pdf'}));node.files=transfer.files;}
        else {node.value=item;}node.dispatchEvent(new Event('change',{bubbles:true}));}
      else node.click();
      return window.__transfer.stage;
    },{stage,value:c.value,item:c.item}),
    close:()=>socket.close()
  };
}
