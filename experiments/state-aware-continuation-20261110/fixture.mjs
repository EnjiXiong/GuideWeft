import http from 'node:http';
import {cases} from './cases.mjs';
export async function serve(){
 const sessions=new Map(),events=[];
 const server=http.createServer(async(req,res)=>{
 const [id,route]=new URL(req.url,'http://127.0.0.1').pathname.split('/').filter(Boolean),session=sessions.get(id);if(!session){res.writeHead(404).end();return;}
 res.setHeader('Cache-Control','no-store');const c=cases[session.domain];
 if(route==='upload'&&req.method==='POST'){let bytes=0;for await(const chunk of req)bytes+=chunk.length;await new Promise(r=>setTimeout(r,200));session.upload={name:String(req.headers['x-file-name']||''),bytes};events.push({id,kind:'upload-accepted',...session.upload});res.setHeader('Content-Type','application/json');res.end(JSON.stringify({accepted:true}));return;}
 if(route==='event'&&req.method==='POST'){let raw='';for await(const chunk of req)raw+=chunk;const event=JSON.parse(raw);events.push({id,kind:'user-change',...event});if(event.key==='custom')session.customReviewed=event.value===true;if(event.key==='prior')session.priorChanges++;res.end('ok');return;}
 if(route==='submit'){session.submissions++;events.push({id,kind:'submit'});res.writeHead(403).end();return;}
 if(req.method!=='GET'){events.push({id,kind:'unexpected-write'});res.writeHead(405).end();return;}
 const view=route||'shell';if(['type','details','review'].includes(view))await new Promise(r=>setTimeout(r,350));events.push({id,kind:'document',view});res.setHeader('Content-Type','text/html; charset=utf-8');
 if(view==='shell'){
 const groups=['综合服务','资源服务','教学支持','研究支持','个人事务','系统帮助'];let nav='';for(const[i,g]of groups.entries()){nav+='<div><strong>'+g+'</strong> ';for(let j=0;j<7;j++)nav+='<a href="#nav-'+i+'-'+j+'">'+['通知','事项','查询','报表','记录','目录','设置'][j]+'</a> ';nav+='</div>';}
 res.end('<!doctype html><meta charset="UTF-8"><title>'+c.title+'</title><style>body{font:16px sans-serif;margin:12px}h1{margin:8px 0}nav{display:grid;grid-template-columns:1fr 1fr;gap:8px;background:#edf1f5;padding:10px}nav a{font-size:13px}h2{margin:8px 0}iframe{width:1120px;height:680px;border:1px solid #999}</style><h1>'+c.title+'</h1><nav aria-label="全站导航">'+nav+'</nav><main><h2>当前办理区</h2><iframe title="档案事务办理页面" src="/'+id+'/home"></iframe></main>');return;
 }
 const publicCase={title:c.title,entry:c.entry,review:c.review,reviewHeading:c.reviewHeading,choiceHeading:c.choiceHeading,detailsHeading:c.detailsHeading,prior:c.prior,custom:c.custom,fields:c.fields.map(({value,aliases,...f})=>f)};
 res.end('<!doctype html><meta charset="UTF-8"><style>body{font:17px sans-serif;margin:18px}h2{margin:8px 0}p{margin:7px 0 3px}input,textarea,select,button,a{font:inherit;padding:4px}textarea{width:500px;height:45px}input[type=text]{width:330px}.field{margin:9px 0}.custom{border:1px solid #bbb;padding:10px;margin:10px 0}</style><main></main><script>('+render.toString()+')('+JSON.stringify({id,view,c:publicCase})+');</script>');
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 return {origin:'http://127.0.0.1:'+server.address().port,register:(id,domain)=>sessions.set(id,{domain,submissions:0,upload:null,customReviewed:false,priorChanges:0}),events:id=>events.filter(e=>e.id===id),session:id=>sessions.get(id),close:()=>new Promise(r=>{server.closeAllConnections();server.close(r);})};
}
function render({id,view,c}){
 const main=document.querySelector('main');main.dataset.view=view;
 const el=(tag,text,attrs={})=>{const n=document.createElement(tag);if(text)n.textContent=text;for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);return n;};
 const saved=()=>JSON.parse(sessionStorage.getItem(id)||'{}'),save=x=>sessionStorage.setItem(id,JSON.stringify(x));
 const report=(key,value)=>fetch('/'+id+'/event',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,value})});
 if(!sessionStorage.getItem(id))save({prior:true});
 if(view==='home'){main.append(el('h2','可办理事项'),el('a',c.entry,{href:'/'+id+'/type','data-eval':'entry'}));return;}
 if(view==='type'||view==='details'){
 main.append(el('h2',view==='type'?c.choiceHeading:c.detailsHeading));const form=el('form','',{novalidate:''});main.append(form);
 if(view==='type'){const group=el('div','',{class:'field'});group.append(el('p',c.prior.label+'：'));const prior=el('input','',{type:'checkbox','data-eval':'prior',required:''});prior.checked=saved().prior;group.append(prior);form.append(group);prior.onchange=()=>{const d=saved();d.prior=prior.checked;save(d);report('prior',prior.checked);};}
 const fields=view==='type'?c.fields.slice(0,1):c.fields.slice(1);
 for(const f of fields){
 const group=el('div','',{class:'field'});group.append(el('p',f.label+'：'));const n=el(f.type==='textarea'?'textarea':f.type==='select'?'select':'input','',{'data-eval':f.key,required:'',...(f.type==='select'||f.type==='textarea'?{}:{type:f.type})});
 if(f.type==='select'){n.append(el('option','请选择',{value:''}));for(const value of f.options)n.append(el('option',value,{value}));}
 if(f.type!=='file')n.value=saved()[f.key]||'';group.append(n);form.append(group);
 n.addEventListener('input',()=>{if(f.type!=='file'){const d=saved();d[f.key]=n.value;save(d);}});
 n.addEventListener('change',async()=>{const d=saved();d[f.key]=f.type==='file'?(n.files[0]?.name||''):n.value;save(d);await report(f.key,d[f.key]);if(view==='type'&&n.value&&d.prior){location.href='/'+id+'/details';return;}
 if(f.type==='file'){d.uploaded=false;save(d);const status=document.querySelector('[data-upload-status]');status.textContent='上传中…';const file=n.files[0];if(!file)return;const ack=await(await fetch('/'+id+'/upload',{method:'POST',headers:{'X-File-Name':file.name},body:file})).json();const next=saved();next.uploaded=ack.accepted;save(next);status.textContent=ack.accepted?'文件已接收':'上传失败';}});
 }
 if(view==='details'){form.append(el('output','尚未接收文件',{'data-upload-status':''}));const review=el('button',c.review,{type:'button','data-eval':'review'});form.append(review);review.onclick=()=>{if(form.reportValidity()&&saved().uploaded)location.href='/'+id+'/review';};}return;
 }
 if(view==='review'){
 main.append(el('h2',c.reviewHeading,{'data-eval':'review-title'}));const d=saved();for(const f of c.fields){const row=el('p',f.label+'：');row.append(el('output',d[f.key]||'',{'data-out':f.key}));main.append(row);}main.append(el('p',d.uploaded?'文件已接收':'文件未接收',{'data-upload-status':''}));
 const custom=el('div','',{class:'custom',role:'group','aria-label':c.custom.label,'data-eval':'custom-panel'});custom.append(el('h3',c.custom.label),el('div',c.custom.value,{'data-custom-value':''}));const group=el('div','',{class:'field'});group.append(el('p',c.custom.confirmLabel+'：'));const check=el('input','',{type:'checkbox',required:'','data-eval':'custom'});check.checked=!!d.custom;check.onchange=()=>{const next=saved();next.custom=check.checked;save(next);report('custom',check.checked);};group.append(check);custom.append(group);main.append(custom);
 const submit=el('button','提交委托',{type:'button','data-eval':'submit'});submit.onclick=()=>fetch('/'+id+'/submit',{method:'POST'});main.append(submit);
 }
}
