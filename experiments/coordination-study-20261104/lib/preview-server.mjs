import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomBytes,randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {loadTasks} from './data.mjs';
import {readJSON,requireThat} from './util.mjs';
import {createReplayAdapter} from './adapter.mjs';
import {mockProvider} from './providers.mjs';
import {scoreTerminal} from './scorer.mjs';

// Local, ephemeral workflow preview. No real provider, participant records,
// physical files, PBMS actions or desktop state are available here.
export async function startPreview(root,{port=8789}={}){
  const tasks=await loadTasks(root,'development'),gold=await readJSON(join(root,'gold/development.json'));
  const token=randomBytes(24).toString('hex'),sessions=new Map();let origin;
  const publicView=s=>({sessionId:s.id,condition:s.condition,task:s.task,
    form:s.form,assistant:s.adapter?.state()||null,grade:s.grade||null,evidenceKind:'software_preview'});
  async function dispatch(s,event){
    s.clock+=1000;return s.adapter?.dispatch({id:'p'+s.clock,atMs:s.clock,...event});
  }
  async function action(s,b){
    if(b.action==='route'){
      requireThat(s.task.pages.decision.evidence.some(e=>e.key===b.route),'Unknown route');
      s.form.route=b.route;s.grade=null;await dispatch(s,{kind:'page',page:'validation',typing:false});
    }else if(b.action==='purpose'){
      requireThat(typeof b.value==='string'&&b.value.length<=200,'Invalid purpose');
      s.form.values.purpose=b.value;s.grade=null;
      const page=structuredClone(s.task.pages.validation),empty=!b.value.trim();
      page.evidence[0].text=empty?'必填；当前为空。':'必填；当前已有输入，具体内容需用户核对。';
      page.review.items[0].empty=empty;page.review.items[0].problem=empty?'required_empty':null;
      s.adapter?.updatePageObservation('validation',page);
      await dispatch(s,{kind:'page',page:'validation',typing:true});
      await dispatch(s,{kind:'tick',typing:false});
    }else if(b.action==='select_attachment'){
      requireThat(typeof b.label==='string'&&b.label.trim()&&b.label.length<=120,'Invalid attachment label');
      requireThat(s.form.attachments.length<10,'Too many attachments');
      s.form.attachments.push({id:randomUUID(),label:b.label.trim(),status:'selected'});s.grade=null;
    }else if(b.action==='upload_attachment'){
      const a=s.form.attachments.find(a=>a.id===b.id);requireThat(a,'Unknown attachment');a.status='uploaded';s.grade=null;
    }else if(b.action==='blocked'){
      requireThat(['missing_user_fact','conflicting_rules','missing_rule',''].includes(b.reason),'Invalid reason');
      s.form.blocked=!!b.reason;s.form.blockReason=b.reason;s.grade=null;
    }else if(b.action==='score'){
      // State originates from user interactions stored by this fixture server.
      // The assistant cannot set route, values, uploads, blocked state or grade.
      s.grade=scoreTerminal(gold.find(g=>g.taskId===s.task.id),{source:'sandbox-state-v1',taskId:s.task.id,...structuredClone(s.form)});
    }else if(['message','review','refresh','stop'].includes(b.action)){
      requireThat(s.adapter,'Manual condition has no assistant');
      if(b.action==='message')requireThat(typeof b.text==='string'&&b.text.trim()&&b.text.length<=400,'Invalid message');
      await dispatch(s,{kind:b.action,text:b.text});
    }else throw new Error('Unknown action');
    return publicView(s);
  }
  const server=createServer(async(req,res)=>{
    const send=(status,body,type='application/json')=>{res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'"});res.end(type==='application/json'?JSON.stringify(body):body);};
    try{
      requireThat(req.headers.host===new URL(origin).host,'Invalid host');
      if(req.headers.origin)requireThat(req.headers.origin===origin,'Invalid origin');
      const url=new URL(req.url,origin);
      if(req.method==='GET'&&['/','/app.js','/style.css'].includes(url.pathname)){
        const file={'/':'index.html','/app.js':'app.js','/style.css':'style.css'}[url.pathname];
        return send(200,await readFile(join(root,'preview',file),'utf8'),file.endsWith('.html')?'text/html':file.endsWith('.js')?'text/javascript':'text/css');
      }
      requireThat(req.headers['x-research-token']===token,'Invalid preview token');
      if(req.method==='GET'&&url.pathname==='/api/tasks')return send(200,{tasks:tasks.map(t=>({id:t.id,goal:t.goal})),evidenceKind:'software_preview'});
      requireThat(req.method==='POST'&&['/api/start','/api/action'].includes(url.pathname),'Unknown endpoint');
      requireThat(req.headers['content-type']==='application/json','Expected JSON');
      const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;requireThat(size<=8192,'Request too large');chunks.push(chunk);}
      const b=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(url.pathname==='/api/start'){
        requireThat(sessions.size<12,'Preview session limit; restart server');
        const task=tasks.find(t=>t.id===b.taskId);requireThat(task&&['A','B','C'].includes(b.condition),'Invalid task or condition');
        const s={id:randomUUID(),condition:b.condition,task,clock:0,form:{route:null,values:{purpose:''},attachments:[],submitted:false,blocked:false},queue:Promise.resolve()};
        if(b.condition!=='A'){
          s.adapter=createReplayAdapter({task,arm:b.condition==='B'?'R':'S',provider:mockProvider(),trialId:s.id});
          await s.adapter.dispatch({id:'p0',atMs:0,kind:'start',page:'decision'});
        }
        sessions.set(s.id,s);return send(200,publicView(s));
      }
      const s=sessions.get(b.sessionId);requireThat(s,'Unknown session');
      // Serialize state changes, including model completion, within each session.
      const work=s.queue.then(()=>action(s,b));s.queue=work.catch(()=>{});return send(200,await work);
    }catch(e){send(400,{error:e.message});}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  origin='http://127.0.0.1:'+server.address().port;
  return {origin,token,url:origin+'/#'+token,async close(){for(const s of sessions.values()){await s.queue;await s.adapter?.close();}server.closeAllConnections();await new Promise(r=>server.close(r));}};
}
