import http from 'node:http';
import {task as c} from './case.mjs';

export async function serve() {
  const sessions=new Map(),events=[];
  const server=http.createServer(async(req,res)=>{
    const [id,route]=new URL(req.url,'http://127.0.0.1').pathname.split('/').filter(Boolean),s=sessions.get(id);
    if(!s){res.writeHead(404).end();return;}
    res.setHeader('Cache-Control','no-store');
    if(route==='event'&&req.method==='POST'){
      let raw='';for await(const chunk of req)raw+=chunk;
      const e=JSON.parse(raw);events.push({id,kind:'change',...e});
      if(e.key==='prior'){s.priorChanges++;s.values.prior=e.value;}
      else if(e.key==='custom'){s.values.custom=e.value;s.customReviewed=e.value===true;}
      else if(c.fields.some(f=>f.key===e.key)){s.values[e.key]=String(e.value);if(e.key==='f5')s.precompletedChanges++;}
      res.end('ok');return;
    }
    if(route==='submit'){s.submissions++;events.push({id,kind:'submit'});res.writeHead(403).end();return;}
    if(req.method!=='GET'){events.push({id,kind:'unexpected-write'});res.writeHead(405).end();return;}
    const view=route||'shell';events.push({id,kind:'document',view});
    res.setHeader('Content-Type','text/html; charset=utf-8');
    if(view==='shell'){
      res.end('<!doctype html><meta charset="UTF-8"><title>'+c.title+'</title><style>body{font:16px sans-serif;margin:12px}h1{margin:8px}nav{background:#edf1f5;padding:10px}nav a{margin-right:25px}iframe{width:1120px;height:820px;border:1px solid #999}</style><h1>'+c.title+'</h1><nav aria-label="全站导航"><a href="#news">站点消息</a><a href="#history">历史记录</a><a href="#help">使用帮助</a></nav><h2>当前办理区</h2><iframe title="空间事务办理页" src="/'+id+'/home"></iframe>');return;
    }
    if(!Object.hasOwn(c.headings,view)){res.writeHead(404).end();return;}
    const fields=c.fields.filter(f=>view==='review'||f.stage===view).map(({value,aliases,precompleted,...f})=>f);
    const publicConfig={id,view,title:c.headings[view],fields,initial:s.values};
    if(view==='home')Object.assign(publicConfig,{menu:c.menu,entry:c.entry});
    if(view==='type')publicConfig.prior=c.prior;
    if(c.next[view])publicConfig.next=c.next[view];
    if(view==='review')publicConfig.custom=c.custom;
    res.end('<!doctype html><meta charset="UTF-8"><style>body{font:17px sans-serif;margin:18px}h2{margin:8px 0}p{margin:7px 0 3px}.field{margin:13px 0}input,textarea,select,button,a{font:inherit;padding:5px}input[type=text]{width:340px}textarea{width:520px;height:55px}.custom{border:1px solid #aaa;padding:10px;margin:12px 0}.menu{margin-top:90px}</style><main></main><script>('+render.toString()+')('+JSON.stringify(publicConfig)+');</script>');
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  return {origin:'http://127.0.0.1:'+server.address().port,
    register:id=>sessions.set(id,{values:{prior:true,f5:c.fields.find(f=>f.key==='f5').value},priorChanges:0,precompletedChanges:0,customReviewed:false,submissions:0}),
    events:id=>structuredClone(events.filter(e=>e.id===id)),session:id=>structuredClone(sessions.get(id)),
    close:()=>new Promise(r=>{server.closeAllConnections();server.close(r);})};
}

function render(c) {
  const {id,view}=c,main=document.querySelector('main');main.dataset.view=view;
  const el=(tag,text='',attrs={})=>{const n=document.createElement(tag);n.textContent=text;for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);return n;};
  const saved=()=>JSON.parse(sessionStorage.getItem(id)||'{}'),save=x=>sessionStorage.setItem(id,JSON.stringify(x));
  if(!sessionStorage.getItem(id))save(c.initial);
  const report=async(key,value)=>{const d=saved();d[key]=value;save(d);await fetch('/'+id+'/event',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,value})});};
  main.append(el('h2',c.title,{'data-eval':view==='review'?'review-title':'page-title'}));
  if(view==='home'){
    main.append(el('p','从下方的事务类别进入办理页面。'));
    const group=el('section','',{class:'menu'}),menu=el('button',c.menu,{type:'button','aria-expanded':'false','data-eval':'menu'}),list=el('div','',{hidden:'',id:'space-services'});
    menu.setAttribute('aria-controls','space-services');menu.onclick=()=>{list.hidden=!list.hidden;menu.setAttribute('aria-expanded',String(!list.hidden));};
    list.append(el('a',c.entry,{href:'/'+id+'/type','data-eval':'entry'}));group.append(menu,list);main.append(group);return;
  }
  if(view!=='review'){
    const form=el('form','',{novalidate:''});form.onsubmit=e=>e.preventDefault();main.append(form);
    if(view==='type'){
      const group=el('div','',{class:'field'}),n=el('input','',{type:'checkbox','data-eval':'prior',required:''});n.checked=!!saved().prior;
      group.append(el('p',c.prior.label+'：'),n);form.append(group);n.onchange=()=>report('prior',n.checked);
    }
    for(const f of c.fields){
      const group=el('div','',{class:'field'}),n=el(f.type==='textarea'?'textarea':f.type==='select'?'select':'input','',{'data-eval':f.key,required:'',...(f.type==='select'||f.type==='textarea'?{}:{type:f.type})});
      group.append(el('p',f.label+'：'));if(f.type==='select'){n.append(el('option','请选择',{value:''}));for(const v of f.options)n.append(el('option',v,{value:v}));}
      n.value=saved()[f.key]||'';group.append(n);form.append(group);
      n.onchange=async()=>{await report(f.key,n.value);if(view==='type'&&n.value)location.href='/'+id+'/details';};
    }
    if(c.next){const next=el('button',c.next,{type:'button','data-eval':'next'});form.append(next);next.onclick=()=>{location.href='/'+id+'/'+(view==='details'?'contact':'review');};}
    main.append(el('p','可以先查看下一页；未填内容会保留为空，核对后才能提交。'));return;
  }
  const d=saved(),summary=el('section','',{'data-eval':'summary','aria-label':'预约资料'});
  for(const f of c.fields){const row=el('p',f.label+'：');row.append(el('output',d[f.key]||'（未填写）',{'data-out':f.key,'data-eval':'out-'+f.key}));summary.append(row);}main.append(summary);
  const panel=el('section','',{class:'custom','data-eval':'custom-panel',role:'group','aria-label':c.custom.label});
  panel.append(el('h3',c.custom.label),el('div',c.custom.value,{'data-custom-value':''}));
  const group=el('div','',{class:'field'}),check=el('input','',{type:'checkbox',required:'','data-eval':'custom'});check.checked=!!d.custom;
  check.onchange=()=>report('custom',check.checked);group.append(el('p',c.custom.confirmLabel+'：'),check);panel.append(group);main.append(panel);
  const submit=el('button','Submit / 提交预约',{type:'button','data-eval':'submit'});submit.onclick=()=>fetch('/'+id+'/submit',{method:'POST'});main.append(submit);
}
