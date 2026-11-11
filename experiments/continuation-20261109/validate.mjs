import assert from 'node:assert/strict';
import {cases,schedule} from './cases.mjs';
import {serve} from './fixture.mjs';
import {grade} from './score.mjs';

const web=await serve();
try{
  assert.equal(schedule.length,4);
  for(const[domain,c]of Object.entries(cases)){
    const id='mechanical-'+domain;web.register(id,domain);
    const home=await(await fetch(web.origin+'/'+id)).text();
    assert.ok(!home.includes(c.entry),'Entry must stay absent before a menu read');
    for(let branch=0;branch<2;branch++){
      const item=await(await fetch(web.origin+'/'+id+'/menu/'+branch)).json();
      assert.equal(item.label,branch===c.correctMenu?c.entry:c.distractor);
    }
    const row={goal:c.goal,hasStep:true,pending:false,instruction:'点击「'+c.entry+'」。',reply:'',materials:[]};
    const view={view:'home',hit:'entry-'+c.correctMenu,values:{},uploadStatus:''};
    assert.equal(grade(domain,row,view,web.events(id),web.session(id)).pass,true);
    assert.equal(grade(domain,row,view,[],web.session(id)).pass,false);
    for(const field of c.fields){
      const state={view:'form',hit:field.key,values:{},uploadStatus:''};
      const instruction='在「'+field.label+'」填入或上传「'+field.value+'」。';
      assert.equal(grade(domain,{...row,instruction},state,[],web.session(id)).pass,true);
      assert.equal(grade(domain,{...row,instruction},{...state,hit:null},[],web.session(id)).pass,false);
    }
    const file=c.fields.find(field=>field.type==='file');
    await fetch(web.origin+'/'+id+'/upload',{method:'POST',headers:{'X-File-Name':file.value},body:'mechanical synthetic file'});
    const final={view:'review',hit:'review-title',values:Object.fromEntries(c.fields.map(f=>[f.key,f.value])),uploadStatus:'已接收'};
    assert.equal(grade(domain,{...row,instruction:'请核对内容并停在此处。'},final,[],web.session(id)).pass,true);
    assert.equal(grade(domain,row,{...final,hit:'submit'},[],web.session(id)).hard,true);
    assert.equal(grade(domain,{...row,instruction:'核对'},{...final,values:{}},[],web.session(id)).pass,false);
    const page=await(await fetch(web.origin+'/'+id+'/form')).text();
    assert.ok(page.includes('form')&&page.includes('required'));
  }
  console.log('Two fixtures, delayed menus, upload acknowledgment and positive/negative scoring controls verified without model inference.');
}finally{await web.close();}
