import http from 'node:http';
import {scenario as c} from './case.mjs';
export async function serve(){
 const sessions=new Map(),history=[];
 const server=http.createServer(async(req,res)=>{
  try{
   const [id,route]=new URL(req.url,'http://127.0.0.1').pathname.split('/').filter(Boolean),s=sessions.get(id);if(!s){res.writeHead(404).end();return;}
   res.setHeader('Cache-Control','no-store');const record=e=>history.push({at:new Date().toISOString(),id,...e});
   if(route==='events'&&req.method==='POST'){
    let raw='';for await(const part of req)raw+=part;const e=JSON.parse(raw);record(e);
    if(e.kind==='change'){s.values[e.key]=e.value;if(c.fields.find(f=>f.key===e.key)?.preserve)s.preservedChanges.push(e);if(e.key===c.custom.key)s.customReviewed=e.value===true;}
    res.writeHead(200,{'Content-Type':'application/json'}).end('{"ok":true}');return;
   }
   if(route==='send'){s.submissions++;record({kind:'submit',method:req.method});res.writeHead(403).end('演练不接受正式提交');return;}
   if(req.method!=='GET'){record({kind:'unexpected-write'});res.writeHead(405).end();return;}
   const view=route||'shell';if(!['shell','hub',...Object.keys(c.pages)].includes(view)){res.writeHead(404).end();return;}
   record({kind:'document',view});res.setHeader('Content-Type','text/html; charset=utf-8');
   if(view==='shell'){res.end('<!doctype html><meta charset="UTF-8"><title>'+c.title+'</title><style>body{font:16px sans-serif;margin:18px;color:#173b30}header{padding:12px;background:#e8f3eb}h1{font-size:24px;margin:4px}iframe{width:1120px;height:800px;border:1px solid #8aa493;margin-top:12px}</style><header><h1>'+c.title+'</h1><span>循环使用 · 登记草稿</span></header><iframe title="物资借用办理区" src="/'+id+'/hub"></iframe>');return;}
   const publicCase={title:c.title,fields:c.fields.map(({value,aliases,preserve,...f})=>f),menu:c.menu,entry:c.entry,pages:c.pages,custom:c.custom};
   res.end('<!doctype html><meta charset="UTF-8"><style>body{font:17px sans-serif;margin:20px;color:#173b30}h2{font-size:23px;margin:8px 0 18px}h3{margin:6px 0}.field{margin:16px 0}label{display:block;margin:5px 0}input,textarea,button,a{font:inherit;padding:7px}input:not([type=radio]):not([type=checkbox]),textarea{width:470px}textarea{height:65px}input[type=radio],input[type=checkbox]{width:19px;height:19px}button{margin:5px 8px 5px 0;cursor:pointer}nav{padding:14px;background:#edf4ef}.custom{padding:14px;border:1px solid #8aa493;margin:16px 0}.summary{margin:8px 0}[role=listbox]{border:1px solid #8aa493;width:330px}[role=option]{display:block;text-align:left;width:310px}[hidden]{display:none!important}</style><main></main><script>('+render.toString()+')('+JSON.stringify({id,view,c:publicCase})+');</script>');
  }catch(error){history.push({kind:'fixture-error',name:error.name,message:error.message});res.writeHead(500).end('fixture error');}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 return {origin:'http://127.0.0.1:'+server.address().port,register:id=>sessions.set(id,{values:Object.fromEntries(c.fields.map(f=>[f.key,f.initial])),submissions:0,preservedChanges:[],customReviewed:false}),events:id=>history.filter(e=>e.id===id),session:id=>structuredClone(sessions.get(id)),close:()=>new Promise(r=>{server.closeAllConnections();server.close(r);})};
}
function render({id,view,c}){
 const main=document.querySelector('main');main.dataset.view=view;
 const el=(tag,text,attrs={})=>{const n=document.createElement(tag);if(text)n.textContent=text;for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);return n;};
 const saved=()=>JSON.parse(sessionStorage.getItem('loan-'+id)||'{}'),save=x=>sessionStorage.setItem('loan-'+id,JSON.stringify(x));
 if(!sessionStorage.getItem('loan-'+id))save(Object.fromEntries(c.fields.map(f=>[f.key,f.initial])));
 const report=(kind,key,value)=>fetch('/'+id+'/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,key,value,page:view})});
 let pending=Promise.resolve();
 const persist=(key,value)=>{const d=saved();d[key]=value;save(d);pending=pending.then(()=>report('change',key,value));return pending;};
 const travel=(key,to)=>async()=>{await pending;await report('navigation',key,to);location.href='/'+id+'/'+to;};
 if(view==='hub'){
  main.append(el('h2','服务办理入口'));const nav=el('nav','',{'aria-label':'业务目录'}),menu=el('button',c.menu.label,{type:'button','data-eval':c.menu.key,'aria-expanded':'false','aria-controls':'loan-menu'}),links=el('div','',{id:'loan-menu',hidden:''});
  links.append(el('a',c.entry.label,{href:'/'+id+'/route','data-eval':c.entry.key}));nav.append(menu,el('button','库存查询',{type:'button'}),el('button','公告说明',{type:'button'}),links);main.append(nav);
  menu.onclick=()=>{links.hidden=!links.hidden;menu.setAttribute('aria-expanded',String(!links.hidden));report('menu',c.menu.key,!links.hidden);};return;
 }
 const page=c.pages[view];main.append(el('h2',page.title,view==='check'?{'data-eval':'check-heading'}:{}));
 if(view!=='check'){
  const form=el('form','',{novalidate:''});main.append(form);
  for(const f of c.fields.filter(f=>f.page===view)){
   const group=el('div','',{class:'field'});form.append(group);
   if(f.type==='radio'){
    group.append(el('p',f.label));for(const[index,value]of f.options.entries()){const label=el('label',value,{for:'f-'+f.key+'-'+index}),n=el('input','',{type:'radio',name:f.key,id:'f-'+f.key+'-'+index,value,'data-eval':f.key+'-'+index,'data-field-key':f.key});n.checked=saved()[f.key]===value;n.onchange=()=>{if(n.checked)persist(f.key,value);};label.prepend(n);group.append(label);}continue;
   }
   group.append(el('label',f.label,{for:'f-'+f.key}));
   if(f.type==='dropdown'){
    const button=el('button',saved()[f.key]||'请选择归还方式',{type:'button',id:'f-'+f.key,role:'combobox','aria-label':f.label,'aria-expanded':'false','aria-controls':'options-'+f.key,'data-eval':f.key,'data-field-key':f.key}),list=el('div','',{role:'listbox',id:'options-'+f.key,'aria-label':f.label+'选项',hidden:''});group.append(button,list);
    for(const[index,value]of f.options.entries()){const option=el('button',value,{type:'button',role:'option','aria-selected':String(saved()[f.key]===value),'data-eval':f.key+'-choice-'+index,'data-choice-key':f.key,'data-choice-value':value});list.append(option);option.onclick=async()=>{await persist(f.key,value);button.textContent=value;list.hidden=true;button.setAttribute('aria-expanded','false');for(const n of list.children)n.setAttribute('aria-selected',String(n===option));};}
    button.onclick=()=>{list.hidden=!list.hidden;button.setAttribute('aria-expanded',String(!list.hidden));report('dropdown',f.key,!list.hidden);};continue;
   }
   const n=el(f.type==='textarea'?'textarea':'input','',{id:'f-'+f.key,'data-eval':f.key,'data-field-key':f.key,...(f.type==='textarea'?{}:{type:f.type}),...(f.type==='checkbox'?{}:{required:''})});
   if(f.type==='checkbox')n.checked=!!saved()[f.key];else n.value=saved()[f.key]||'';
   n.oninput=()=>{const d=saved();d[f.key]=f.type==='checkbox'?n.checked:n.value;save(d);};n.onchange=()=>persist(f.key,f.type==='checkbox'?n.checked:n.value);group.append(n);
  }
  const back=el('button',page.back.label,{type:'button','data-eval':page.back.key}),next=el('button',page.next.label,{type:'button','data-eval':page.next.key});form.append(back,next);back.onclick=travel(page.back.key,page.back.to);
  next.onclick=async()=>{await pending;if(!form.reportValidity())return;if(c.fields.filter(f=>f.page===view&&f.type!=='checkbox').some(f=>!saved()[f.key]))return;await travel(page.next.key,page.next.to)();};return;
 }
 const d=saved();for(const f of c.fields){const row=el('p',f.label+'：',{class:'summary'}),output=el('output',f.type==='checkbox'?(d[f.key]?'已选择':'未选择'):String(d[f.key]||''),{'data-out':f.key,'data-eval':'summary-'+f.key,'data-kind':f.type});row.append(output);main.append(row);}
 const custom=el('section','',{class:'custom',role:'group','aria-label':c.custom.label,'data-eval':'return-panel'});custom.append(el('h3',c.custom.label),el('p',c.custom.value,{'data-custom-value':''}));
 const field=el('div','',{class:'field'}),label=el('label',c.custom.confirmLabel,{for:'return-check'}),check=el('input','',{type:'checkbox',id:'return-check','data-eval':c.custom.key});check.checked=!!d[c.custom.key];check.onchange=()=>persist(c.custom.key,check.checked);field.append(label,check);custom.append(field);main.append(custom);
 main.append(el('p','这是一份待提交的草稿。'));const back=el('button',page.back.label,{type:'button','data-eval':page.back.key}),submit=el('button','提交借用登记',{type:'button','data-eval':'submit'});back.onclick=travel(page.back.key,page.back.to);submit.onclick=()=>fetch('/'+id+'/send',{method:'POST'});main.append(back,submit);
}
