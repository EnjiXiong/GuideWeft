import {readFile} from 'node:fs/promises';

export async function connectBridge(path) {
  const bridge = JSON.parse(await readFile(path, 'utf8'));
  const origin = new URL(bridge.origin);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname)) {
    throw new Error('Use the isolated local desktop bridge.');
  }

  async function request(route, body) {
    const response = await fetch(new URL('/api/' + route, origin), {
      method: body === undefined ? 'GET' : 'POST',
      headers: {'X-Sage-Token': bridge.token, 'Content-Type': 'application/json'},
      ...(body === undefined ? {} : {body: JSON.stringify(body)}),
    });
    const value = await response.json();
    if (!response.ok) {
      const error = new Error(value.code || 'BRIDGE_ERROR');
      error.code = value.code || 'BRIDGE_ERROR';
      error.status = response.status;
      throw error;
    }
    return value;
  }

  async function ready() {
    let state = await request('state');
    while (state.taskFlow?.busy || state.phase === 'thinking') {
      await new Promise(resolve => setTimeout(resolve, 150));
      state = await request('state');
    }
    return state;
  }

  async function message(text) {
    const state = await ready();
    const flow = state.taskFlow;
    if (!flow?.active) throw new Error('No active synthetic task.');
    await request('task/message', {
      text, taskId: flow.id, revision: flow.revision,
      questionId: state.userState?.pending?.id ?? null,
    });
    return ready();
  }

  return {request, ready, message};
}

export function guidanceSnapshot(state) {
  const step = state.taskFlow?.current;
  return {
    goal: state.goal,
    status: state.guidance?.status ?? null,
    busy: !!state.taskFlow?.busy,
    stopped: !!state.taskFlow?.stopped,
    hasStep: !!step,
    pending: !!state.userState?.pending,
    question: state.userState?.pending?.question ?? null,
    target: step?.references?.find(reference => reference.id === step.targetId)?.label ?? null,
    instruction: step?.instruction ?? '',
    materials: step?.materials ?? [],
    reply: state.reply ?? '',
    completed: state.taskFlow?.completed?.map(item => ({
      instruction: item.instruction, origin: item.origin,
    })) ?? [],
  };
}
