import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {join} from 'node:path';
import {PassThrough} from 'node:stream';
import {createController} from '../lib/controller.mjs';
import {startServer} from '../lib/server.mjs';
import {createSpeech, createTtsPlayer} from '../lib/speech.mjs';

const referenceText = '请打开申请页面并核对必填资料。';
const step = {id: 'step-1', instruction: '打开申请页面。然后检查申请说明。'};

function wave(seconds) {
  const audio = Buffer.alloc(44 + 32_000 * seconds);
  audio.write('RIFF');
  audio.writeUInt32LE(audio.length - 8, 4);
  audio.write('WAVEfmt ', 8);
  audio.writeUInt32LE(16, 16);
  audio.writeUInt16LE(1, 20);
  audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(16_000, 24);
  audio.writeUInt32LE(32_000, 28);
  audio.writeUInt16LE(2, 32);
  audio.writeUInt16LE(16, 34);
  audio.write('data', 36);
  audio.writeUInt32LE(audio.length - 44, 40);
  for (let offset = 44; offset < audio.length; offset += 2) {
    audio.writeInt16LE(offset % 320 < 160 ? 1000 : -1000, offset);
  }
  return audio.toString('base64');
}

const referenceAudio = wave(3);

function fixture(t, {
  available = true,
  cloneAvailable = true,
  transcribe = async () => ({text: referenceText, audioSeconds: 3}),
} = {}) {
  let currentStep = step;
  const calls = [];
  const speech = createSpeech({
    root: '.',
    getStep: () => currentStep,
    player: {
      available,
      cloneAvailable,
      start(text, onPhase, options) {
        const call = {text, onPhase, ...options, stopped: false};
        calls.push(call);
        let finish;
        const done = new Promise(resolve => { finish = resolve; });
        return {done, stop() { call.stopped = true; finish(); }};
      },
    },
  });
  speech.attach({
    catalog: () => ({providers: [{
      id: 'sensevoice-local', name: 'SenseVoiceSmall', location: 'host-local', preparation: {phase: 'ready'},
    }]}),
    transcribe,
  });
  t.after(() => speech.close());
  return {speech, calls, setStep(nextStep) { currentStep = nextStep; }};
}

function speak(speech, id, voice, stepId = step.id) {
  return speech.speak(voice === undefined ? {id, stepId} : {id, stepId, voice});
}

test('automatic and preset speech work without a clone runtime or enrollment', async t => {
  const {speech, calls} = fixture(t, {cloneAvailable: false});
  assert.equal(speech.state().tts.cloneAvailable, false);
  assert.throws(() => speech.begin({id: 'enroll-unsupported', useAsReference: true}), {code: 'CLONE_UNAVAILABLE'});
  assert.throws(() => speech.begin({id: 'enroll-string', useAsReference: 'true'}));
  assert.equal(speech.state().recording, false);

  speech.begin({id: 'routine-dictation'});
  const result = await speech.transcribe({id: 'routine-dictation', audioBase64: referenceAudio});
  assert.equal(result.text, referenceText);
  assert.equal(result.referenceSaved, undefined);
  assert.throws(() => speak(speech, 'missing-runtime', 'own'), {code: 'CLONE_UNAVAILABLE'});
  assert.throws(() => speak(speech, 'invalid-voice', 'unknown'));
  assert.equal(calls.length, 0);

  speak(speech, 'voice-default');
  speak(speech, 'voice-xiaoxiao', 'xiaoxiao');
  speak(speech, 'voice-jenny', 'jenny');
  assert.deepEqual(calls.map(call => call.voice), ['auto', 'xiaoxiao', 'jenny']);
  assert.ok(calls.every(call => call.text === '打开申请页面。' && !call.reference));
});

test('only explicitly enrolled, fully transcribed audio reaches the local clone', async t => {
  const {speech, calls, setStep} = fixture(t, {available: false});
  assert.equal(speech.state().tts.cloneAvailable, true);
  assert.throws(() => speak(speech, 'before-enrollment', 'own'), {code: 'CLONE_REFERENCE'});
  speech.begin({id: 'regular-recording', useAsReference: false});
  const ordinary = await speech.transcribe({id: 'regular-recording', audioBase64: referenceAudio});
  assert.equal(ordinary.referenceSaved, undefined);
  assert.equal(speech.state().tts.referenceReady, false);
  assert.throws(() => speak(speech, 'after-dictation', 'own'), {code: 'CLONE_REFERENCE'});

  speech.begin({id: 'enroll-reference', useAsReference: true});
  const enrolled = await speech.transcribe({id: 'enroll-reference', audioBase64: referenceAudio});
  assert.equal(enrolled.referenceSaved, true);
  assert.equal(enrolled.text, referenceText);
  assert.ok(!JSON.stringify(enrolled).includes(referenceAudio));
  assert.equal(speech.state().tts.referenceReady, true);
  const state = JSON.stringify(speech.state());
  assert.ok(!state.includes(referenceAudio));
  assert.ok(!state.includes(referenceText));

  assert.throws(() => speak(speech, 'stale-clone-step', 'own', 'old-step'), {code: 'STALE_STEP'});
  assert.throws(() => speak(speech, 'unavailable-preset', 'jenny'), {code: 'TTS_UNAVAILABLE'});
  assert.equal(calls.length, 0);
  const playback = speak(speech, 'own-voice', 'own');
  assert.equal(playback.tts.phase, 'synthesizing');
  assert.equal(calls[0].voice, 'own');
  assert.equal(calls[0].text, '打开申请页面。');
  assert.equal(calls[0].reference.audioBase64, referenceAudio);
  assert.equal(calls[0].reference.text, referenceText);
  calls[0].onPhase('playing');
  assert.equal(speech.state().tts.phase, 'playing');
  setStep(null);
  speech.reconcile();
  assert.equal(calls[0].stopped, true);
  assert.equal(speech.state().tts.phase, 'idle');
});

test('invalid audio and empty transcription cannot enroll a voice', async t => {
  let recognitions = 0;
  const {speech, calls} = fixture(t, {transcribe: async () => {
    recognitions += 1;
    return {text: '   ', audioSeconds: 3};
  }});
  speech.begin({id: 'enroll-malformed', useAsReference: true});
  await assert.rejects(speech.transcribe({id: 'enroll-malformed', audioBase64: '%%%'}), {code: 'SPEECH_AUDIO'});
  assert.equal(recognitions, 0);

  speech.begin({id: 'enroll-empty-text', useAsReference: true});
  const result = await speech.transcribe({id: 'enroll-empty-text', audioBase64: referenceAudio});
  assert.equal(result.referenceSaved, false);
  assert.throws(() => speak(speech, 'after-empty-text', 'own'));
  assert.equal(calls.length, 0);
});

test('minimum enrollment duration uses WAV samples rather than recognizer metadata', async t => {
  const {speech, calls} = fixture(t);
  speech.begin({id: 'enroll-short', useAsReference: true});
  const result = await speech.transcribe({id: 'enroll-short', audioBase64: wave(2)});
  assert.equal(result.referenceSaved, false);
  assert.throws(() => speak(speech, 'after-short-sample', 'own'));
  assert.equal(calls.length, 0);
});

test('canceled enrollment ignores a late recognizer result', async t => {
  let complete;
  let signal;
  const {speech, calls} = fixture(t, {transcribe: (_, abortSignal) => {
    signal = abortSignal;
    return new Promise(resolve => { complete = resolve; });
  }});
  speech.begin({id: 'enroll-canceled', useAsReference: true});
  const pending = speech.transcribe({id: 'enroll-canceled', audioBase64: referenceAudio});
  speech.stop('enroll-canceled');
  assert.equal(signal.aborted, true);
  complete({text: referenceText});
  await assert.rejects(pending, {code: 'SPEECH_CANCELLED'});
  assert.throws(() => speak(speech, 'after-cancel', 'own'));
  assert.equal(calls.length, 0);
});

test('late stop for an idle playback ID leaves the new recording and its transcription active', async t => {
  let complete;
  const {speech, calls} = fixture(t, {transcribe: () => new Promise(resolve => { complete = resolve; })});
  speak(speech, 'replaced-playback');
  speech.begin({id: 'replacement-recording', useAsReference: true});
  assert.equal(calls[0].stopped, true);
  assert.equal(speech.state().tts.requestId, 'replaced-playback');
  assert.equal(speech.stop('replaced-playback').recording, true);

  const pending = speech.transcribe({id: 'replacement-recording', audioBase64: referenceAudio});
  assert.equal(speech.stop('replaced-playback').busy, true);
  complete({text: referenceText});
  assert.equal((await pending).referenceSaved, true);
});

test('clearing the reference stops clone playback and discards pending enrollment', async t => {
  let complete;
  let inferences = 0;
  const {speech, calls} = fixture(t, {transcribe: () => {
    inferences += 1;
    if (inferences === 1) return {text: referenceText};
    return new Promise(resolve => { complete = resolve; });
  }});
  speech.begin({id: 'enroll-to-clear', useAsReference: true});
  await speech.transcribe({id: 'enroll-to-clear', audioBase64: referenceAudio});
  speak(speech, 'voice-to-clear', 'own');
  const cleared = speech.clearReference();
  assert.equal(calls[0].stopped, true);
  assert.equal(cleared.tts.phase, 'idle');
  assert.equal(cleared.tts.referenceReady, false);
  calls[0].onPhase('playing');
  assert.equal(speech.state().tts.phase, 'idle');
  assert.throws(() => speak(speech, 'after-clear', 'own'));

  speech.begin({id: 'enroll-in-flight', useAsReference: true});
  const pending = speech.transcribe({id: 'enroll-in-flight', audioBase64: referenceAudio});
  speech.clearReference();
  complete({text: referenceText});
  const result = await pending.catch(error => { assert.equal(error.code, 'SPEECH_CANCELLED'); });
  assert.notEqual(result?.referenceSaved, true);
  assert.throws(() => speak(speech, 'after-pending-clear', 'own'));
  assert.equal(calls.length, 1);
});

test('only the offline clone worker receives reference audio and transcript on stdin', async () => {
  const calls = [];
  const player = createTtsPlayer('/example/sage', {
    python: '/example/edge/python',
    clonePython: '/example/clone/python',
    cloneModel: '/example/clone/model',
    spawnProcess(executable, args, options) {
      const child = new EventEmitter();
      child.stdin = new PassThrough();
      child.stdout = new PassThrough();
      const call = {executable, args, options, input: ''};
      child.stdin.on('data', chunk => { call.input += chunk; });
      child.stdin.once('end', () => child.emit('close', 0));
      calls.push(call);
      return child;
    },
  });
  const reference = {audioBase64: 'reference-audio', text: referenceText};
  const text = 'Open the form.';
  const onPhase = () => {};
  await player.start(text, onPhase, {voice: 'own', reference}).done;
  await player.start(text, onPhase, {voice: 'jenny', reference}).done;
  await player.start(text, onPhase).done;

  const [clone, preset, automatic] = calls;
  assert.equal(clone.executable, '/example/clone/python');
  assert.deepEqual(clone.args, [join('/example/sage', 'native', 'clone-tts-worker.py')]);
  assert.equal(clone.options.env.SAGE_CLONE_MODEL, '/example/clone/model');
  assert.equal(clone.options.env.HF_HUB_OFFLINE, '1');
  assert.equal(clone.options.env.TRANSFORMERS_OFFLINE, '1');
  assert.deepEqual(JSON.parse(clone.input), {text, referenceAudioBase64: reference.audioBase64, referenceText});
  assert.equal(preset.executable, '/example/edge/python');
  assert.deepEqual(preset.args, [join('/example/sage', 'native', 'tts-worker.py')]);
  assert.deepEqual(JSON.parse(preset.input), {text, voice: 'jenny'});
  assert.deepEqual(JSON.parse(automatic.input), {text});
});

test('only an authenticated bridge client can clear an active clone reference', async t => {
  const {speech, calls} = fixture(t);
  const controller = createController({guide: async () => { throw new Error('must not call LLM'); }});
  const bridge = await startServer({controller, speech, root: '.'});
  t.after(() => bridge.close());
  const tokenHeader = {'X-Sage-Token': bridge.token};
  const post = (path, body, headers = tokenHeader) => fetch(`${bridge.origin}/api/speech/${path}`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', ...headers},
    body: JSON.stringify(body),
  });

  const id = 'enroll-via-bridge';
  assert.equal((await post('begin', {id, useAsReference: true})).status, 200);
  const enrolled = await post('transcribe', {id, audioBase64: referenceAudio});
  assert.equal(enrolled.status, 200);
  assert.equal((await enrolled.json()).referenceSaved, true);
  assert.equal((await post('speak', {id: 'bridge-playback', stepId: step.id, voice: 'own'})).status, 200);

  assert.equal((await post('reference/clear', {}, {})).status, 401);
  assert.equal((await post('reference/clear', {}, {...tokenHeader, Origin: 'https://example.org'})).status, 403);
  assert.equal(speech.state().tts.referenceReady, true);
  assert.equal(calls[0].stopped, false);

  const cleared = await post('reference/clear', {});
  assert.equal(cleared.status, 200);
  assert.equal((await cleared.json()).tts.referenceReady, false);
  assert.equal(calls[0].stopped, true);
  const rejected = await post('speak', {id: 'blocked-after-clear', stepId: step.id, voice: 'own'});
  assert.equal(rejected.status, 409);
  assert.equal((await rejected.json()).code, 'CLONE_REFERENCE');
  assert.equal(calls.length, 1);
});
