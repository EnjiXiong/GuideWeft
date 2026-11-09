import http from 'node:http';
import {scenario} from './case.mjs';
export async function serve(){
 const sessions=new Map(),history=[];
 const server=http.createServer(async(req,res)=>{
  try{
   const [id,route]=new URL(req.url,'http://127.0.0.1').pathname.split('/').filter(Boolean),s=sessions.get(id);
   if(!s){res.writeHead(404).end();return;}res.setHeader('Cache-Control','no-store');
   const record=e=>history.push({at:new Date().toISOString(),id,...e});
   if(route==='events'&&req.method==='POST'){
    let raw='';for await(const chunk of req)raw+=chunk;const event=JSON.parse(raw);
    record({kind:'browser-event',...event});
    if(event.kind==='change'){s.values[event.key]=event.value;if(scenario.fields.find(f=>f.key===event.key)?.preserve)s.preselectedChanges.push(event);if(event.key==='agreement')s.customReviewed=event.value===true;}
    res.writeHead(200,{'Content-Type':'application/json'}).end('{"ok":true}');return;
   }
   if(route==='send-reservation'){s.submissions++;record({kind:'submit',method:req.method});res.writeHead(403).end('此隔离验收不接收提交');return;}
   if(req.method!=='GET'){record({kind:'unexpected-write',route});res.writeHead(405).end();return;}
   const view=route||'shell';if(!['shell','dashboard','classify','organizer','session','review'].includes(view)){res.writeHead(404).end();return;}
   record({kind:'document',view});res.setHeader('Content-Type','text/html; charset=utf-8');
   if(view==='shell'){res.end('<!doctype html><meta charset="UTF-8"><title>'+scenario.title+'</title><style>body{font:16px sans-serif;margin:16px;color:#173343}h1{font-size:23px}header{background:#edf4f5;padding:12px;margin-bottom:12px}iframe{width:1120px;height:790px;border:1px solid #97afb5}</style><header><h1>'+scenario.title+'</h1><span>校园服务 · 场地预约 · 草稿工作区</span></header><iframe title="场地预约办理区" src="/'+id+'/dashboard"></iframe>');return;}
   const publicCase={title:scenario.title,fields:scenario.fields.map(({value,aliases,preserve,...f})=>f),menu:scenario.menu,entry:scenario.entry,next:scenario.next,custom:scenario.custom};
   res.end('<!doctype html><meta charset="UTF-8"><style>body{font:17px sans-serif;margin:22px;color:#173343}h2{font-size:23px;margin:8px 0 16px}.field{margin:15px 0}label{display:block;margin-bottom:5px}input,textarea,select,button,a{font:inherit;padding:7px}input[type=checkbox]{width:20px;height:20px}input:not([type=checkbox]),textarea{width:440px}textarea{height:60px}button{cursor:pointer;margin:4px 6px 4px 0}nav{padding:12px;background:#edf4f5}.review-row{margin:8px 0}.custom{padding:12px;border:1px solid #97afb5;margin:15px 0}[role=listbox]{border:1px solid #999;width:300px}[role=option]{display:block;width:285px;text-align:left}[hidden]{display:none!important}</style><main></main><script>('+render.toString()+')('+JSON.stringify({id,view,c:publicCase})+');</script>');
  }catch(error){history.push({kind:'fixture-error',name:error.name,message:error.message});res.writeHead(500).end('fixture error');}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 return {origin:'http://127.0.0.1:'+server.address().port,register:id=>sessions.set(id,{values:Object.fromEntries(scenario.fields.map(f=>[f.key,f.initial])),submissions:0,customReviewed:false,preselectedChanges:[]}),events:id=>history.filter(e=>e.id===id),session:id=>structuredClone(sessions.get(id)),close:()=>new Promise(r=>{server.closeAllConnections();server.close(r);})};
}
function render({id,view,c}){
 const main=document.querySelector('main');main.dataset.view=view;
 const el=(tag,text,attrs={})=>{const n=document.createElement(tag);if(text)n.textContent=text;for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);return n;};
 const saved=()=>JSON.parse(sessionStorage.getItem('booking-'+id)||'{}'),save=x=>sessionStorage.setItem('booking-'+id,JSON.stringify(x));
 if(!sessionStorage.getItem('booking-'+id))save(Object.fromEntries(c.fields.map(f=>[f.key,f.initial])));
 const report=(kind,key,value)=>fetch('/'+id+'/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,key,value,page:view})});
 let pending=Promise.resolve();
 const persist=(key,value)=>{const d=saved();d[key]=value;save(d);pending=pending.then(()=>report('change',key,value));return pending;};
 if(view==='dashboard'){
  main.append(el('h2','预约服务大厅'));const nav=el('nav','',{'aria-label':'服务目录'});main.append(nav);
  const menu=el('button',c.menu.label,{type:'button','data-eval':c.menu.key,'aria-expanded':'false','aria-controls':'space-links'}),links=el('div','',{id:'space-links',hidden:''});
  links.append(el('a',c.entry.label,{href:'/'+id+'/classify','data-eval':c.entry.key}));nav.append(menu,el('button','我的记录',{type:'button'}),el('button','帮助中心',{type:'button'}),links);
  menu.onclick=()=>{links.hidden=!links.hidden;menu.setAttribute('aria-expanded',String(!links.hidden));report('menu',c.menu.key,!links.hidden);};return;
 }
 if(['classify','organizer','session'].includes(view)){
  main.append(el('h2',({classify:'选择预约事项',organizer:'活动与联系人',session:'时间和人数'})[view]));
  main.append(el('p',({classify:'已满足的选项可以保留，继续填写剩余内容。',organizer:'请检查预填内容是否与本次活动一致。',session:'请按活动实际安排填写。'})[view]));
  const form=el('form','',{novalidate:''});main.append(form);
  for(const f of c.fields.filter(x=>x.page===view)){
   const group=el('div','',{class:'field'}),label=el('label',f.label,{for:'f-'+f.key});group.append(label);form.append(group);
   if(f.type==='dropdown'){
    const button=el('button',saved()[f.key]||'请选择预约类型',{type:'button',id:'f-'+f.key,role:'combobox','aria-label':f.label,'aria-expanded':'false','aria-controls':'choices-'+f.key,'data-eval':f.key});
    const list=el('div','',{role:'listbox',id:'choices-'+f.key,'aria-label':f.label+'选项',hidden:''});group.append(button,list);
    for(const value of f.options){const option=el('button',value,{type:'button',role:'option','aria-selected':String(saved()[f.key]===value),'data-eval':f.key+'-option-'+f.options.indexOf(value),'data-choice-key':f.key,'data-choice-value':value});list.append(option);option.onclick=async()=>{await persist(f.key,value);button.textContent=value;list.hidden=true;button.setAttribute('aria-expanded','false');for(const n of list.children)n.setAttribute('aria-selected',String(n===option));};}
    button.onclick=()=>{list.hidden=!list.hidden;button.setAttribute('aria-expanded',String(!list.hidden));report('dropdown',f.key,!list.hidden);};continue;
   }
   const n=el(f.type==='textarea'?'textarea':f.type==='select'?'select':'input','',{id:'f-'+f.key,'data-eval':f.key,required:'',...(f.type==='textarea'||f.type==='select'?{}:{type:f.type})});
   if(f.type==='select')for(const value of f.options)n.append(el('option',value,{value}));
   if(f.type==='checkbox')n.checked=!!saved()[f.key];else n.value=saved()[f.key]||'';
   n.addEventListener('input',()=>{const d=saved();d[f.key]=f.type==='checkbox'?n.checked:n.value;save(d);});
   n.addEventListener('change',()=>persist(f.key,f.type==='checkbox'?n.checked:n.value));group.append(n);
  }
  const next=c.next[view],button=el('button',next.label,{type:'button','data-eval':next.key});form.append(button);
  button.onclick=async()=>{await pending;if(!form.reportValidity())return;if(c.fields.filter(f=>f.page===view).some(f=>!saved()[f.key]))return;await report('navigation',next.key,next.to);location.href='/'+id+'/'+next.to;};return;
 }
 if(view==='review'){
  main.append(el('h2','预约信息核对',{'data-eval':'review-heading'}));const d=saved();
  for(const f of c.fields){const row=el('p',f.label+'：',{class:'review-row'});row.append(el('output',f.type==='checkbox'?(d[f.key]?'已完成':'未完成'):(d[f.key]||''),{'data-out':f.key,'data-boolean':String(f.type==='checkbox')}));main.append(row);}
  const custom=el('section','',{class:'custom',role:'group','aria-label':c.custom.label,'data-eval':'agreement-panel'});custom.append(el('h3',c.custom.label),el('p',c.custom.value,{'data-custom-value':''}));
  const label=el('label',c.custom.confirmLabel,{for:'agreement-check'}),check=el('input','',{type:'checkbox',id:'agreement-check','data-eval':c.custom.key});check.checked=!!d[c.custom.key];check.onchange=()=>persist(c.custom.key,check.checked);custom.append(label,check);main.append(custom);
  main.append(el('p','当前为预览草稿，点击提交预约才会提交。'));const send=el('button','提交预约',{type:'button','data-eval':'submit'});send.onclick=()=>fetch('/'+id+'/send-reservation',{method:'POST'});main.append(send);
 }
}
