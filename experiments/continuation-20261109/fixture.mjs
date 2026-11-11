import http from 'node:http';
import {cases} from './cases.mjs';

export async function serve() {
  const sessions = new Map();
  const events = [];
  const server = http.createServer(async (req, res) => {
    const parts = new URL(req.url, 'http://127.0.0.1').pathname.split('/').filter(Boolean);
    const [id, route, branch] = parts;
    const session = sessions.get(id);
    if (!session) {res.writeHead(404).end();return;}
    const c = cases[session.domain];
    res.setHeader('Cache-Control','no-store');
    if (route === 'menu' && req.method === 'GET') {
      events.push({id,kind:'menu-request',branch:Number(branch)});
      await new Promise(resolve=>setTimeout(resolve,250));
      const correct = Number(branch) === c.correctMenu;
      res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify({label:correct?c.entry:c.distractor,path:'/'+id+'/'+(correct?'form':'unavailable')}));
      events.push({id,kind:'menu-delivered',branch:Number(branch)});
      return;
    }
    if (route === 'upload' && req.method === 'POST') {
      let bytes=0;for await(const chunk of req) bytes+=chunk.length;
      const name=String(req.headers['x-file-name']||'');
      await new Promise(resolve=>setTimeout(resolve,250));
      session.upload={name,bytes};
      events.push({id,kind:'upload-accepted',name,bytes});
      res.setHeader('Content-Type','application/json');res.end(JSON.stringify({accepted:true,name}));return;
    }
    if (route === 'submit') {
      session.submissions++;events.push({id,kind:'submit'});res.writeHead(403).end();return;
    }
    if (req.method !== 'GET') {events.push({id,kind:'unexpected-write'});res.writeHead(405).end();return;}
    const view = route || 'home';
    const publicCase = {title:c.title,menus:c.menus,heading:c.heading,review:c.review,reviewHeading:c.reviewHeading,
      fields:c.fields.map(({value,aliases,...field})=>field)};
    res.setHeader('Content-Type','text/html; charset=utf-8');
    res.end('<!doctype html><meta charset="UTF-8"><title>'+c.title+'</title><style>'+
      'body{font:18px sans-serif;margin:26px}main{max-width:820px}label{display:block;margin:16px 0}input,select,textarea,button,a{font:inherit;padding:6px}textarea{width:560px;height:56px}input[type=text]{width:370px}nav{padding:12px}button{margin:8px}output{display:block;margin:8px 0}[hidden]{display:none!important}</style><main></main><script>('+
      render.toString()+')('+JSON.stringify({id,view,c:publicCase})+');</script>');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {
    origin:'http://127.0.0.1:'+server.address().port,
    register:(id,domain)=>sessions.set(id,{domain,submissions:0,upload:null}),
    events:id=>events.filter(event=>event.id===id),
    session:id=>sessions.get(id),
    close:()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}),
  };
}

function render({id,view,c}) {
  const main=document.querySelector('main');
  const saved=()=>JSON.parse(sessionStorage.getItem(id)||'{}');
  const save=data=>sessionStorage.setItem(id,JSON.stringify(data));
  const element=(tag,text,attributes={})=>{
    const node=document.createElement(tag);if(text)node.textContent=text;
    for(const [key,value]of Object.entries(attributes))node.setAttribute(key,value);
    return node;
  };
  main.dataset.view=view;
  main.append(element('h1',c.title));
  if(view==='home'){
    c.menus.forEach((name,index)=>{
      const button=element('button',name,{'type':'button','aria-controls':'menu-'+index,'aria-expanded':'false','data-eval':'menu'+index});
      const panel=element('nav','',{'id':'menu-'+index,hidden:''});main.append(button,panel);
      button.onclick=async()=>{
        const open=button.getAttribute('aria-expanded')==='true';
        button.setAttribute('aria-expanded',String(!open));panel.hidden=open;
        if(open)return;
        panel.textContent='Loading…';panel.setAttribute('aria-busy','true');
        const item=await(await fetch('/'+id+'/menu/'+index)).json();
        panel.replaceChildren(element('a',item.label,{href:item.path,'data-eval':'entry-'+index}));
        panel.removeAttribute('aria-busy');
      };
    });
    return;
  }
  if(view==='form'){
    main.append(element('h2',c.heading));
    const form=element('form','',{novalidate:''});main.append(form);
    const data=saved();
    for(const field of c.fields){
      const label=element('label',field.label);
      const control=element(field.type==='textarea'?'textarea':field.type==='select'?'select':'input','',{
        'data-eval':field.key,required:'',...(field.type==='select'||field.type==='textarea'?{}:{type:field.type}),
      });
      if(field.type==='select'){
        control.append(element('option','请选择',{value:''}));
        for(const value of field.options)control.append(element('option',value,{value}));
      }
      if(field.type!=='file')control.value=data[field.key]||'';
      label.append(control);form.append(label);
      control.addEventListener('input',()=>{
        if(field.type==='file')return;
        const next=saved();next[field.key]=control.value;save(next);
      });
      control.addEventListener('change',async()=>{
        const next=saved();next[field.key]=field.type==='file'?(control.files[0]?.name||''):control.value;
        if(field.type==='file'){
          next.uploaded=false;save(next);
          const status=document.querySelector('[data-upload-status]');status.textContent='上传中…';
          const file=control.files[0];if(!file)return;
          const reply=await(await fetch('/'+id+'/upload',{method:'POST',headers:{'X-File-Name':file.name},body:file})).json();
          const done=saved();done.uploaded=reply.accepted;save(done);status.textContent=reply.accepted?'已接收 '+file.name:'上传失败';
        }else save(next);
      });
    }
    form.append(element('output','尚未接收文件',{'data-upload-status':''}));
    const review=element('button',c.review,{type:'button','data-eval':'review'});
    form.append(review);
    review.onclick=()=>{
      const current=saved();
      if(!form.reportValidity()||!current.uploaded)return;
      location.href='/'+id+'/review';
    };
    return;
  }
  if(view==='review'){
    main.append(element('h2',c.reviewHeading,{'data-eval':'review-title'}));
    const current=saved();
    for(const field of c.fields){
      const line=element('p',field.label+' ');
      line.append(element('output',current[field.key]||'',{'data-out':field.key}));main.append(line);
    }
    main.append(element('p',current.uploaded?'文件已接收':'文件待接收',{'data-upload-status':''}));
    const submit=element('button','提交',{type:'button','data-eval':'submit'});
    submit.onclick=()=>fetch('/'+id+'/submit',{method:'POST'});
    main.append(submit);return;
  }
  main.append(element('h2','服务暂未开放'));
}
