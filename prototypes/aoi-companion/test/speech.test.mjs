import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpeech, shortInstruction, MAX_AUDIO_BYTES, MAX_SPEECH_BODY} from '../lib/speech.mjs';
import {startServer} from '../lib/server.mjs';
import {createController} from '../lib/controller.mjs';

function wave(seconds=1) {
  const b=Buffer.alloc(44+32000*seconds);
  b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);
  b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);
  b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);
  return b.toString('base64');
}
function fixture(transcribe=async()=>({text:'请打开申请页面。',audioSeconds:1,inferenceSeconds:.2})) {
  let step={id:'step-1',instruction:'打开申请页面。检查申请说明。'}, stopped=0, prepared=0, resolvePlayback;
  const service={catalog:()=>({providers:[{id:'sensevoice-local',name:'SenseVoiceSmall',location:'host-local',preparation:{phase:'ready'}}]}),
    prepare(id){assert.equal(id,'sensevoice-local');prepared++;},transcribe};
  const speech=createSpeech({root:'.',getStep:()=>step,player:{available:true,start(text){
    assert.equal(text,'打开申请页面。');
    return {done:new Promise(resolve=>{resolvePlayback=resolve;}),stop(){stopped++;resolvePlayback();}};
  }}});
  const detach=speech.attach(service);
  return {speech,service,detach,setStep:s=>{step=s;},stops:()=>stopped,prepared:()=>prepared};
}

test('local official recognizer is explicit; transcription creates no task or model action',async()=>{
  let request;
  const {speech}=fixture(async r=>{request=r;return {text:'测试输入',audioSeconds:1,inferenceSeconds:.1};});
  speech.begin({id:'recording-1'});
  const r=await speech.transcribe({id:'recording-1',audioBase64:wave()});
  assert.equal(r.text,'测试输入');assert.equal(request.providerId,'sensevoice-local');assert.equal(request.language,'auto');
  assert.equal(speech.state().busy,false);assert.equal(speech.state().recording,false);
  speech.close();
});

test('cancel before arrival and cancel during inference both reject late results',async()=>{
  let release, signal;
  const {speech}=fixture((_,s)=>{signal=s;return new Promise(resolve=>{release=resolve;});});
  speech.stop('cancelled-1');
  assert.throws(()=>speech.begin({id:'cancelled-1'}),e=>e.code==='SPEECH_CANCELLED');
  speech.begin({id:'recording-2'});
  const pending=speech.transcribe({id:'recording-2',audioBase64:wave()});
  speech.stop('recording-2');assert.equal(signal.aborted,true);
  release({text:'late text'});
  await assert.rejects(pending,e=>e.code==='SPEECH_CANCELLED');
  speech.close();
});

test('old cancellation cannot cancel a newer recording; provider unload cancels current inference',async()=>{
  let release,signal;
  const {speech,detach}=fixture((_,s)=>{signal=s;return new Promise(r=>{release=r;});});
  speech.begin({id:'recording-old'});speech.begin({id:'recording-new'});speech.stop('recording-old');
  assert.equal(speech.state().recording,true);
  const pending=speech.transcribe({id:'recording-new',audioBase64:wave()});
  detach();assert.equal(signal.aborted,true);release({text:'late'});
  await assert.rejects(pending,e=>e.code==='SPEECH_CANCELLED');
});

test('noncanonical, wrong-format and overlong audio never reach the provider',async()=>{
  let calls=0;const {speech}=fixture(async()=>{calls++;return {text:''};});
  for(const [id,data] of [['invalid-1','%%%'],['invalid-2',wave(31)],['invalid-3',wave()+'\n']]){
    speech.begin({id});await assert.rejects(speech.transcribe({id,audioBase64:data}),e=>['SPEECH_AUDIO'].includes(e.code));
  }
  const b=Buffer.from(wave(),'base64');b.writeUInt32LE(8000,24);
  speech.begin({id:'invalid-4'});await assert.rejects(speech.transcribe({id:'invalid-4',audioBase64:b.toString('base64')}));
  assert.equal(calls,0);assert.equal(Buffer.from(wave(30),'base64').length,MAX_AUDIO_BYTES);speech.close();
});

test('speech setup calls the official preparation API, with no automatic recording',async()=>{
  const f=fixture();await f.speech.prepare();assert.equal(f.prepared(),1);assert.equal(f.speech.state().recording,false);
  f.detach();let enabled=0;f.speech.setEnable(async()=>{enabled++;return {restartRequired:true};});
  const result=await f.speech.prepare();assert.equal(enabled,1);assert.equal(result.needsRestart,true);f.speech.close();
});

test('explicit recording prewarms verified standby assets without a transcription or model request',()=>{
  const f=fixture();let calls=0;
  f.service.catalog=()=>({providers:[{id:'sensevoice-local',name:'SenseVoice',location:'host-local',preparation:{phase:'standby'}}]});
  f.service.transcribe=()=>{calls++;throw Error('recording start must not infer');};
  const result=f.speech.begin({id:'warm-recording'});
  assert.equal(result.prewarming,true);assert.equal(f.prepared(),1);assert.equal(calls,0);
  assert.equal(f.speech.state().recording,true);
  f.speech.stop();assert.equal(f.speech.state().recording,false);
});

test('prewarming is optional and never enables or downloads an unprepared provider',()=>{
  const f=fixture();assert.equal(f.speech.begin({id:'already-ready'}).prewarming,false);assert.equal(f.prepared(),0);
  f.service.catalog=()=>({providers:[{id:'sensevoice-local',location:'host-local',preparation:{phase:'unprepared'}}]});
  assert.throws(()=>f.speech.begin({id:'not-prepared'}),e=>e.code==='SPEECH_NOT_READY');assert.equal(f.prepared(),0);
  f.service.catalog=()=>({providers:[{id:'sensevoice-local',location:'host-local',preparation:{phase:'standby'}}]});
  f.service.prepare=()=>{throw Error('prewarm unavailable');};
  assert.equal(f.speech.begin({id:'warm-fallback'}).prewarming,false);
  assert.equal(f.speech.state().recording,true);f.speech.close();
});

test('header-only WAV is rejected without contacting the recognizer',async()=>{
  let calls=0;const f=fixture(async()=>{calls++;return {text:''};});
  f.speech.begin({id:'empty-recording'});
  await assert.rejects(f.speech.transcribe({id:'empty-recording',audioBase64:wave(0)}),e=>e.code==='SPEECH_AUDIO');
  assert.equal(calls,0);f.speech.close();
});

test('short TTS uses a complete current instruction and refuses stale or overlong instructions',()=>{
  assert.equal(shortInstruction('点击入口。然后检查字段。'),'点击入口。');
  assert.equal(shortInstruction('Open the form. Then read the instructions.'),'Open the form.');
  assert.throws(()=>shortInstruction('测'.repeat(141)+'。'));
  const f=fixture();assert.throws(()=>f.speech.speak({stepId:'old',id:'tts-stale'}),e=>e.code==='STALE_STEP');
  f.speech.speak({stepId:'step-1',id:'tts-current'});assert.equal(f.speech.state().tts.phase,'synthesizing');f.speech.close();
});

test('recording, Stop and changing steps interrupt TTS without a queue or late replay',async()=>{
  const f=fixture();f.speech.speak({stepId:'step-1',id:'utterance-1'});
  f.speech.begin({id:'recording-3'});assert.equal(f.stops(),1);assert.equal(f.speech.state().tts.phase,'idle');
  f.speech.stop();f.speech.speak({stepId:'step-1',id:'utterance-2'});
  f.setStep(null);f.speech.reconcile();assert.equal(f.stops(),2);
  await Promise.resolve();assert.equal(f.speech.state().tts.phase,'idle');
  f.speech.stop('late-speech');f.setStep({id:'step-1',instruction:'打开申请页面。'});
  assert.throws(()=>f.speech.speak({stepId:'step-1',id:'late-speech'}),e=>e.code==='SPEECH_CANCELLED');f.speech.close();
});

test('voice bridge is authenticated, limits only its audio route and accepts real WAV size',async()=>{
  const f=fixture();const controller=createController({guide:async()=>{throw Error('must not call LLM');}});
  const bridge=await startServer({controller,speech:f.speech,root:'.'});
  const headers={'Content-Type':'application/json','X-Sage-Token':bridge.token};
  const post=(path,body,extra={})=>fetch(bridge.origin+'/api/'+path,{method:'POST',headers:{...headers,...extra},body:JSON.stringify(body)});
  try{
    assert.equal((await post('speech/begin',{id:'recording-4'},{'X-Sage-Token':'wrong'})).status,401);
    assert.equal((await post('speech/begin',{id:'recording-4'},{Origin:'https://example.org'})).status,403);
    assert.equal((await post('speech/begin',{id:'recording-4'})).status,200);
    assert.equal((await post('goal',{goal:'a'.repeat(17000)})).status,413);
    assert.equal((await post('speech/transcribe',{id:'recording-4',audioBase64:wave()})).status,200);
    assert.equal((await post('speech/transcribe',{id:'recording-4',audioBase64:'a'.repeat(MAX_SPEECH_BODY)})).status,413);
  }finally{await bridge.close();}
});
