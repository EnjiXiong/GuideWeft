import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {isAbsolute, join} from 'node:path';
import {InputError} from './attention.mjs';

export const MAX_AUDIO_SECONDS = 30;
export const MAX_AUDIO_BYTES = 16000 * 2 * MAX_AUDIO_SECONDS + 44;
export const MAX_SPEECH_BODY = Math.ceil(MAX_AUDIO_BYTES / 3) * 4 + 1024;
const LOCAL_PROVIDER = 'sensevoice-local';
const VOICES = new Set(['auto', 'xiaoxiao', 'jenny', 'own']);
const MIN_REFERENCE_BYTES = 3 * 16000 * 2 + 44;
const MAX_REFERENCE_TEXT = 1200;
const cancelled = () => new InputError('语音已取消。', 'SPEECH_CANCELLED', 409);

// Read one complete, bounded instruction. Never truncate a sentence halfway through.
export function shortInstruction(text) {
  if (typeof text !== 'string') throw new InputError('还没有可朗读的当前步骤。');
  const plain = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[`*_#]/g, '').trim().replace(/^\d+[.)、]\s+/, '');
  const first = plain.match(/^[\s\S]*?(?:[。！？]|[.!?](?=\s|$))/)?.[0].trim() || plain;
  if (!first || first.length > 140 || /https?:\/\//i.test(first))
    throw new InputError('这一步较长，请查看文字说明。', 'SPEECH_TEXT', 409);
  return first;
}

// No audio files, shell commands, or instruction text in process arguments.
export function createTtsPlayer(root, {python = process.env.SAGE_TTS_PYTHON,
  clonePython = process.env.SAGE_CLONE_PYTHON, cloneModel = process.env.SAGE_CLONE_MODEL, spawnProcess = spawn} = {}) {
  const processGroup = process.platform === 'linux' || process.platform === 'darwin';
  return {
    available: !!python && existsSync(python),
    cloneAvailable: processGroup && !!clonePython && existsSync(clonePython)
      && !!cloneModel && isAbsolute(cloneModel) && existsSync(join(cloneModel, 'config.json')),
    start(text, onPhase, {voice = 'auto', reference} = {}) {
      const own = voice === 'own';
      const executable = own ? clonePython : python;
      const worker = own ? 'clone-tts-worker.py' : 'tts-worker.py';
      const request = own ? {text, referenceAudioBase64: reference.audioBase64, referenceText: reference.text}
        : voice === 'auto' ? {text} : {text, voice};
      const child = spawnProcess(executable, [join(root, 'native', worker)], {
        stdio: ['pipe', 'pipe', 'ignore'], detached: processGroup,
        ...(own ? {env: {...process.env, SAGE_CLONE_MODEL: cloneModel, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1'}} : {}),
      });
      let stopped = false, exited = false, buffer = '';
      function kill(signal) {
        if (exited || !child.pid) return;
        try { if (processGroup) process.kill(-child.pid, signal); else child.kill(signal); } catch {}
      }
      const done = new Promise((resolve, reject) => {
        child.once('error', () => { exited = true; reject(new Error('TTS_START')); });
        child.once('close', code => { exited = true; stopped || code === 0 ? resolve() : reject(new Error('TTS_FAILED')); });
      });
      child.stdout.on('data', data => {
        buffer = (buffer + data.toString()).slice(-1024);
        const lines = buffer.split('\n'); buffer = lines.pop();
        for (const line of lines) { try { if (JSON.parse(line).phase === 'playing') onPhase('playing'); } catch {} }
      });
      child.stdin.on('error', () => {});
      child.stdin.end(JSON.stringify(request));
      const timer = setTimeout(() => kill('SIGKILL'), own ? 120000 : 40000); timer.unref?.();
      done.finally(() => clearTimeout(timer)).catch(() => {});
      return {done, stop() { stopped = true; kill('SIGTERM'); const t = setTimeout(() => kill('SIGKILL'), 150); t.unref?.(); }};
    },
  };
}

export function createSpeech({root, getStep, player = createTtsPlayer(root)}) {
  let service, enableBundle, session = null, recognition = null, playback = null;
  let reference = null;
  let tts = {phase: 'idle', error: '', stepId: ''};
  const retired = new Set();
  function retire(id) { if (!id) return; retired.add(id); if (retired.size > 128) retired.delete(retired.values().next().value); }
  function stopPlayback() {
    const old = playback, requestId = tts.requestId;
    playback = null;
    retire(requestId);
    old?.stop();
    tts = {phase: 'idle', error: '', stepId: '', requestId};
  }
  function stop(id) {
    retire(id);
    if (id && session?.id !== id) {
      if (tts.requestId === id && tts.phase !== 'idle') stopPlayback();
      return state();
    }
    retire(session?.id); session = null;
    recognition?.abort.abort(); recognition = null;
    stopPlayback();
    return state();
  }
  function state() {
    let catalog;
    try { catalog = service?.catalog(); } catch {}
    const provider = catalog?.providers.find(p => p.id === LOCAL_PROVIDER && p.location === 'host-local');
    return {available: !!provider, provider: provider?.name || '', preparation: provider?.preparation || {phase: 'disabled'},
      busy: !!recognition, recording: !!session && !recognition, maxSeconds: MAX_AUDIO_SECONDS,
      tts: {...tts, available: !!player.available, cloneAvailable: !!player.cloneAvailable, referenceReady: !!reference,
        provider: tts.voice === 'own' ? 'Qwen3-TTS (local)' : 'Edge TTS (online)'}};
  }
  return {
    state, stop,
    clearReference() {
      reference = null;
      if (session) session.keepReference = false;
      if (tts.voice === 'own') stopPlayback();
      return state();
    },
    attach(value) { service = value; return () => { if (service === value) { stop(); service = undefined; } }; },
    setEnable(callback) { enableBundle = callback; return () => { if (enableBundle === callback) enableBundle = undefined; }; },
    async prepare() {
      if (!service) {
        if (!enableBundle) throw new InputError('请在 Harness 插件管理中启用官方语音输入。', 'SPEECH_DISABLED', 409);
        const result = await enableBundle();
        if (!service) return {...state(), needsRestart: !!result?.restartRequired};
      }
      service.prepare(LOCAL_PROVIDER);
      return state();
    },
    begin({id, useAsReference = false}) {
      if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(id)) throw new InputError('录音标识无效。');
      if (retired.has(id)) throw cancelled();
      if (typeof useAsReference !== 'boolean') throw new InputError('参考录音选项无效。');
      if (useAsReference && !player.cloneAvailable)
        throw new InputError('请先安装本地音色克隆组件。', 'CLONE_UNAVAILABLE', 409);
      const s = state();
      if (!s.available || !['ready', 'standby'].includes(s.preparation.phase))
        throw new InputError('本地语音尚未就绪，请先准备语音。', 'SPEECH_NOT_READY', 409);
      stop();
      session = {id, service, useAsReference, keepReference: useAsReference};
      // Verified cached assets can wake while the person speaks. Preparation and
      // transcription share the official provider's queue; no dummy inference.
      let prewarming = false;
      if (s.preparation.phase === 'standby') {
        try { service.prepare(LOCAL_PROVIDER); prewarming = true; } catch {}
      }
      return {id, maxSeconds: MAX_AUDIO_SECONDS, prewarming};
    },
    async transcribe({id, audioBase64}, signal) {
      if (!session || session.id !== id || retired.has(id)) throw cancelled();
      if (recognition) throw new InputError('正在转写。', 'SPEECH_BUSY', 409);
      if (typeof audioBase64 !== 'string' || audioBase64.length > Math.ceil(MAX_AUDIO_BYTES / 3) * 4)
        throw new InputError('录音超过 30 秒或格式无效。', 'SPEECH_AUDIO', 413);
      // The official controller validates canonical base64 and PCM WAV. Native recordings
      // use 16 kHz mono; constrain that exact format here to enforce our shorter duration cap.
      const audio = Buffer.from(audioBase64, 'base64');
      if (audio.length <= 44 || audio.toString('base64') !== audioBase64 || audio.toString('ascii', 0, 4) !== 'RIFF'
        || audio.toString('ascii', 8, 12) !== 'WAVE' || audio.toString('ascii', 12, 16) !== 'fmt '
        || audio.readUInt32LE(16) !== 16 || audio.readUInt16LE(20) !== 1 || audio.readUInt16LE(22) !== 1
        || audio.readUInt32LE(24) !== 16000 || audio.readUInt32LE(28) !== 32000
        || audio.readUInt16LE(32) !== 2 || audio.readUInt16LE(34) !== 16
        || audio.toString('ascii', 36, 40) !== 'data' || audio.readUInt32LE(40) !== audio.length - 44
        || audio.readUInt32LE(4) !== audio.length - 8 || audio.length % 2)
        throw new InputError('需要 16 kHz 单声道 PCM16 WAV 录音。', 'SPEECH_AUDIO', 400);
      const current = session, pending = {abort: new AbortController()}; recognition = pending;
      try {
        const combined = signal ? AbortSignal.any([signal, pending.abort.signal]) : pending.abort.signal;
        combined.throwIfAborted();
        const result = await current.service.transcribe({audioBase64, providerId: LOCAL_PROVIDER, language: 'auto'}, combined);
        if (session !== current || combined.aborted) throw cancelled();
        const response = {id, text: result.text, audioSeconds: result.audioSeconds, inferenceSeconds: result.inferenceSeconds};
        if (current.useAsReference) {
          const text = typeof result.text === 'string' ? result.text.trim() : '';
          response.referenceSaved = current.keepReference && audio.length >= MIN_REFERENCE_BYTES
            && text.length > 0 && text.length <= MAX_REFERENCE_TEXT;
          if (response.referenceSaved) reference = {audioBase64, text};
        }
        return response;
      } catch (error) {
        if (pending.abort.signal.aborted || signal?.aborted || session !== current) throw cancelled();
        if (error instanceof InputError) throw error;
        throw new InputError('本地转写未完成，请重试或直接输入。', 'SPEECH_FAILED', 502);
      } finally {
        if (recognition === pending) recognition = null;
        if (session === current) { retire(id); session = null; }
      }
    },
    speak({stepId, id, voice = 'auto'}) {
      if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(id)) throw new InputError('播报标识无效。');
      if(retired.has(id))throw cancelled();
      if (!VOICES.has(voice)) throw new InputError('播报音色无效。');
      if (session || recognition) throw new InputError('请先结束录音或转写。', 'SPEECH_BUSY', 409);
      const step = getStep();
      if (!step || step.id !== stepId) throw new InputError('步骤已经变化，请查看当前任务卡。', 'STALE_STEP', 409);
      const own = voice === 'own';
      if (own && !player.cloneAvailable) throw new InputError('本地音色克隆组件尚未安装。', 'CLONE_UNAVAILABLE', 409);
      if (own && !reference) throw new InputError('请先用一段录音设置我的声音。', 'CLONE_REFERENCE', 409);
      if (!own && !player.available) throw new InputError('短播报组件尚未安装。', 'TTS_UNAVAILABLE', 409);
      const text = shortInstruction(step.instruction);
      stopPlayback();
      tts = {phase: 'synthesizing', error: '', stepId, requestId: id, voice};
      const owned = player.start(text, phase => { if (playback === owned) tts.phase = phase; },
        own ? {voice, reference} : {voice});
      playback = owned;
      owned.done.then(() => { if (playback === owned) { playback = null; tts.phase = 'idle'; } }, () => {
        if (playback === owned) {
          playback = null;
          tts = {phase: 'failed', stepId, requestId: id, voice,
            error: own ? '我的声音播报失败，请检查本地模型和音频输出，或选择其他音色。' : '在线播报暂不可用，请查看文字。'};
        }
      });
      return state();
    },
    // Called from the regular bridge observation; no obsolete step continues playing.
    reconcile() { if (playback && getStep()?.id !== tts.stepId) stopPlayback(); },
    close() { stop(); reference = null; },
  };
}
