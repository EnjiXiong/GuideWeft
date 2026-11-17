const $=s=>document.querySelector(s),token=location.hash.slice(1)||sessionStorage.getItem('sage-research-preview-token');let state=null;
if(token)sessionStorage.setItem('sage-research-preview-token',token);
history.replaceState(null,'',location.pathname);
async function api(path,data){const r=await fetch('/api/'+path,{method:data?'POST':'GET',headers:{'X-Research-Token':token,...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined});const j=await r.json();if(!r.ok)throw new Error(j.error);return j;}
async function guarded(fn){$('#error').textContent='';try{await fn();}catch(e){$('#error').textContent=e.message;}}
function render(){
  $('#workspace').hidden=false;$('#goal').textContent=state.task.goal;$('#facts').textContent=state.task.initialFacts.join('；');$('#guide').textContent=state.task.guide.text;
  $('#routes').replaceChildren(...state.task.pages.decision.evidence.map(e=>{const b=document.createElement('button');b.type='button';b.textContent=e.label;b.classList.toggle('selected',state.form.route===e.key);b.onclick=()=>act('route',{route:e.key});return b;}));
  $('#route-status').textContent='当前入口：'+(state.task.pages.decision.evidence.find(e=>e.key===state.form.route)?.label||'未选择');
  $('#purpose').value=state.form.values.purpose;$('#blocked').value=state.form.blockReason||'';
  $('#attachments').replaceChildren(...state.form.attachments.map(a=>{const li=document.createElement('li');li.textContent=a.label+' · '+(a.status==='uploaded'?'已模拟上传':'仅已选择');if(a.status==='selected'){const b=document.createElement('button');b.textContent='模拟上传';b.onclick=()=>act('upload_attachment',{id:a.id});li.append(' ',b);}return li;}));
  $('#assistant').hidden=state.condition==='A';
  const s=state.assistant;$('#response').textContent=s?.stopped?'提示已停止。':s?.guidance&&!s.guidanceCurrent?'页面或任务已变化，请重新指引。':s?.guidance?.summary||'尚无输出';
  $('#reminder').textContent=s?.reminder?.message||'';
  $('#grade').textContent=state.grade?JSON.stringify(state.grade,null,2):'';
}
const act=(action,extra={})=>guarded(async()=>{state=await api('action',{sessionId:state.sessionId,action,...extra});render();});
$('#setup').onsubmit=e=>{e.preventDefault();guarded(async()=>{state=await api('start',{taskId:$('#task').value,condition:$('#condition').value});render();});};
$('#purpose-form').onsubmit=e=>{e.preventDefault();act('purpose',{value:$('#purpose').value});};
$('#attachment-form').onsubmit=e=>{e.preventDefault();act('select_attachment',{label:$('#attachment').value});};
$('#blocked').onchange=()=>act('blocked',{reason:$('#blocked').value});$('#score').onclick=()=>act('score');
for(const b of document.querySelectorAll('[data-action]'))b.onclick=()=>act(b.dataset.action);
$('#message-form').onsubmit=e=>{e.preventDefault();act('message',{text:$('#message').value});};
guarded(async()=>{const {tasks}=await api('tasks');for(const t of tasks){const o=document.createElement('option');o.value=t.id;o.textContent=t.id+' · '+t.goal;$('#task').append(o);}});
