import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {startPreview} from '../lib/preview-server.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
test('A/B/C preview uses independent sandbox state; selected file cannot pass as uploaded',async()=>{
  const server=await startPreview(root,{port:0});
  const call=async(path,body)=>{
    const r=await fetch(server.origin+'/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Research-Token':server.token},body:body?JSON.stringify(body):undefined});assert.equal(r.status,200);return r.json();
  };
  try{
    assert.equal((await fetch(server.origin+'/api/tasks')).status,400);
    const list=await call('tasks');assert.equal(list.tasks.length,12);assert(!JSON.stringify(list).includes('eventGold'));
    for(const condition of ['A','B','C']){
      let s=await call('start',{condition,taskId:'r-d01'});const sessionId=s.sessionId;
      assert.equal(!!s.assistant,condition!=='A');assert(!JSON.stringify(s.task).includes('eventGold'));
      const act=(action,more={})=>call('action',{sessionId,action,...more});
      await act('route',{route:'external'});await act('purpose',{value:'用于虚构研究项目'});
      s=await act('select_attachment',{label:'付款凭证'});const id=s.form.attachments[0].id;
      assert.equal((await act('score')).grade.correct,false);
      await act('upload_attachment',{id});assert.equal((await act('score')).grade.correct,true);
      if(condition!=='A')assert.equal((await act('stop')).assistant.stopped,true);
    }
    const response=await fetch(server.origin+'/api/tasks',{headers:{'X-Research-Token':server.token,Origin:'http://elsewhere.invalid'}});
    assert.equal(response.status,400);
  }finally{await server.close();}
});
