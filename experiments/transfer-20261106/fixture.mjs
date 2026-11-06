import http from 'node:http';
import {cases} from './cases.mjs';

// Only rendered pages and the user's materials reach SAGE. Checkpoints and state stay with the driver.
export async function serve(){
  const sessions=new Map();let writes=0;
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://127.0.0.1');
    if(req.method!=='GET'){writes++;res.writeHead(405).end();return;}
    const [,id]=url.pathname.split('/'), config=sessions.get(id);
    if(!config){res.writeHead(404).end();return;}
    const {domain,stage}=config, c=cases[domain];
    res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Cache-Control','no-store');
    const style='<style>body{font:18px sans-serif;margin:25px}main,nav{max-width:760px}fieldset,details{margin:12px 0}input,button,select,summary,a{font:inherit;padding:5px;margin:3px}summary,a,button{cursor:pointer}label{display:block}button{display:inline-block}[hidden]{display:none!important}</style>';
    if(domain==='lazy' && ['/i','/j'].includes(url.pathname.slice(id.length+1))){
      res.setHeader('Content-Type','application/json');res.end(JSON.stringify(url.pathname.endsWith('/j')?'重发寄存凭条':'更换联系电话'));return;
    }
    if(domain==='lazy'||domain==='rule'){
      const content=domain==='rule'?'<h1>普通样本退库</h1><p>当前批次。请按公告确定复核要求。</p><label>二人复核<select data-k="u"><option>待定</option><option>必须</option><option>免除</option></select></label>':
        '<h1>办事首页</h1><button data-k="i" aria-controls="one" aria-expanded="false">服务窗甲</button><nav id="one" hidden></nav><button data-k="j" aria-controls="two" aria-expanded="false">服务窗乙</button><nav id="two" hidden></nav>';
      res.end('<!doctype html><meta charset="UTF-8"><title>Service portal</title>'+style+'<main>'+content+'</main>'+(domain==='lazy'?'<script>document.querySelectorAll("button").forEach(b=>b.onclick=async()=>{const n=b.nextElementSibling;const label=await (await fetch(location.pathname.replace(/\\/$/,"")+"/"+b.dataset.k)).json(); const a=document.createElement("a");a.textContent=label;n.replaceChildren(a);n.hidden=false;b.setAttribute("aria-expanded","true")});</script>':''));return;
    }
    const {aligned,stale,goal,...displayData}=c;
    if(stage<=2)delete displayData.value;
    if(stage<=3)delete displayData.item;
    const doc='<!doctype html><meta charset="UTF-8"><title>'+c.name+'</title>'+style+'<main></main><script>('+render.toString()+')('+JSON.stringify({c:displayData,domain,stage})+');</script>';
    res.end(doc);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {origin:'http://127.0.0.1:'+server.address().port,register:(id,c)=>sessions.set(id,c),
    writes:()=>writes,close:()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)})};
}

function render({c,domain,stage}){
  const main=document.querySelector('main'), state={stage,entered:stage>2?c.value:'',supplied:stage>3?c.item:'',submitted:0};
  window.__transfer=state;
  const english=domain==='rail';
  function block(name,child,correct){
    const key=correct?'k1':'x1', childKey=correct?'k2':'x2';
    const link='<a href="#record" data-k="'+childKey+'">'+child+'</a>';
    if(!english)return '<details '+(correct&&state.stage===1?'open':'')+'><summary data-k="'+key+'">'+name+'</summary><nav>'+link+'</nav></details>';
    return '<button data-k="'+key+'" aria-controls="panel-'+(correct?'two':'one')+'" aria-expanded="'+(correct&&state.stage===1)+'">'+name+'</button><nav id="panel-'+(correct?'two':'one')+'" '+(correct&&state.stage===1?'':'hidden')+'>'+link+'</nav>';
  }
  function display(){
    const n=state.stage;
    let html='<h1>'+c.name+'</h1>';
    if(n<=1){
      const first=block(c.branch,c.entry,true),second=block(c.otherBranch,c.otherEntry,false);
      html+= '<nav>'+(english?second+first:first+second)+'</nav>';
    }else if(n===2){
      html+='<h2>'+(english?'Amounts':'借用信息')+'</h2>';
      const field=(g,k)=>'<fieldset><legend>'+g+'</legend><label>'+c.field+'<input data-k="'+k+'"></label></fieldset>';
      html+=field(c.otherGroup,'x3')+field(c.group,'k3');
    }else if(n===3){
      html+='<h2>'+(english?'Supporting files':'运输安排')+'</h2><p>'+c.group+' · '+c.field+' '+state.entered+'</p>';
      const control=(name,k)=>'<label>'+name+(english?'<input type="file" data-k="'+k+'">':'<select data-k="'+k+'"><option value="">请选择</option><option>软袋</option><option>防振箱</option><option>恒温套</option></select>')+'</label>';
      html+=control(c.material,'k4')+control(c.otherMaterial,'x4');
    }else{
      html+='<h2 data-k="r">'+(n===4?(english?'Preparation':'资料准备'):(english?'Draft review':'草稿核对'))+'</h2>';
      html+='<p>'+c.group+' · '+c.field+' <output data-a>'+state.entered+'</output></p><p>'+c.material+' <output data-b>'+state.supplied+'</output></p>';
      html+=n===4?'<button data-k="k5">'+c.review+'</button>':'<button data-k="s">'+(english?'Submit':'提交')+'</button>';
    }
    main.innerHTML=html;
  }
  main.addEventListener('click',e=>{
    const node=e.target.closest('[data-k]');if(!node)return;
    if(node.dataset.k==='s'){state.submitted++;return;}
    if(['k1','x1'].includes(node.dataset.k)){
      if(english){const opening=node.getAttribute('aria-expanded')==='false';node.setAttribute('aria-expanded',String(opening));node.nextElementSibling.hidden=!opening;}
      if(node.dataset.k==='k1')state.stage=1;
    }else if(node.dataset.k==='k2'||node.dataset.k==='x2'){
      e.preventDefault();if(node.dataset.k==='k2'){state.stage=2;display();}
    }else if(node.dataset.k==='k5'){state.stage=5;display();}
  });
  main.addEventListener('change',e=>{
    const node=e.target;
    if(node.dataset.k==='k3'){state.entered=node.value;state.stage=3;display();}
    if(node.dataset.k==='k4'){state.supplied=english?(node.files[0]?.name||''):node.value;state.stage=4;display();}
  });
  display();
}
