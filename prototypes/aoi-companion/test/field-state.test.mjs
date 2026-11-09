import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldStateFor} from '../lib/chrome-observer.mjs';
import {validateAttention} from '../lib/attention.mjs';

function input(extra = {}) {
  return {
    type:'text',tagName:'INPUT',id:'',name:'',autocomplete:'',value:'',required:false,
    willValidate:true,validity:{valid:true},form:null,checked:false,disabled:false,
    matches:selector => selector === 'input,textarea,select',
    getAttribute:() => null,
    ...extra,
  };
}
test('native field state reports emptiness and invalidity without returning entered content', () => {
  assert.deepEqual(fieldStateFor(input()), {empty:true,invalid:false,required:false});
  const invalid = input({value:'private contents',required:true,validity:{valid:false}});
  assert.deepEqual(fieldStateFor(invalid), {empty:false,invalid:true,required:true});
  assert.equal(JSON.stringify(fieldStateFor(invalid)).includes('private contents'), false);
});
test('selected files report selection without accessing file names or an uploaded state', () => {
  const file = input({type:'file',files:{length:1,get 0(){throw Error('Must not read filenames');}}});
  assert.deepEqual(fieldStateFor(file), {empty:false,invalid:false,required:false,fileSelected:true});
  file.files.length=0;
  assert.equal(fieldStateFor(file).empty,true);
});
test('radio state accounts for the selected sibling in the same native group', () => {
  const form = {elements:[]};
  const a = input({type:'radio',name:'case',form,required:true});
  const b = input({type:'radio',name:'case',form,checked:true,required:true});
  const other = input({type:'radio',name:'other',form,checked:true});
  form.elements=[a,b,other];
  assert.deepEqual(fieldStateFor(a), {empty:false,invalid:false,required:true,checked:false});
  b.checked=false;
  assert.equal(fieldStateFor(a).empty,true);
});
test('sensitive and unsupported fields are omitted before accessing their contents', () => {
  for (const extra of [{type:'password'}, {autocomplete:'one-time-code'}, {id:'api_key'}, {name:'cc-number'}]) {
    const node=input(extra);
    Object.defineProperty(node,'value',{get(){throw Error('Sensitive value read');}});
    assert.equal(fieldStateFor(node),null);
  }
  assert.equal(fieldStateFor(input({matches:()=>false})),null);
});
test('attention admits only booleans from field state and drops supplied values and names', () => {
  const event={version:1,source:'pointer',timestamp:10000,confidence:.9,dwellMs:800,
    page:{title:'Test',evidence:[{label:'Document',kind:'form-field',ui:{fieldState:{
      empty:false,invalid:false,required:true,fileSelected:true,value:'secret',fileName:'private.pdf',checked:'yes'},
      value:'ignored',options:[]}}]},region:{id:'r',label:'Test'}};
  const result=validateAttention(event,10000).page.evidence[0];
  assert.deepEqual(result.ui.fieldState,{empty:false,invalid:false,required:true,fileSelected:true});
  assert.doesNotMatch(JSON.stringify(result),/secret|private.pdf|ignored|yes/);
});

test('declared MVC required metadata and adjacent stars are booleans without validation messages', () => {
  const mvc=input({
    getAttribute:name => {if(name==='data-val-required')throw Error('Must not read validation messages');return name==='data-val'?'true':null;},
    hasAttribute:name => name==='data-val-required',
  });
  assert.equal(fieldStateFor(mvc).required,true);
  const star=input({nextElementSibling:{matches:()=>true,checkVisibility:()=>true,textContent:' * '}});
  assert.equal(fieldStateFor(star).required,true);
  star.nextElementSibling.textContent='* Explanation';
  assert.equal(fieldStateFor(star).required,false);
  star.nextElementSibling.textContent='*';
  star.nextElementSibling.checkVisibility=()=>false;
  assert.equal(fieldStateFor(star).required,false);
});
