import {readFile} from 'node:fs/promises';

// Private observer for the disposable browser. It never enters the SAGE context.
export async function connectObserver(marker, fixtureOrigin) {
  const allowed = new URL(fixtureOrigin);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(allowed.hostname)) {
    throw new Error('Fixtures must be on the local loopback interface.');
  }
  const [port, route] = (await readFile(marker, 'utf8')).trim().split('\n');
  const socket = new WebSocket('ws://127.0.0.1:' + port + route);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let sequence = 0;
  let session;
  const waiting = new Map();
  socket.onmessage = event => {
    const reply = JSON.parse(event.data);
    const request = waiting.get(reply.id);
    if (!request) return;
    waiting.delete(reply.id);
    if (reply.error) request.reject(new Error(reply.error.message));
    else request.resolve(reply.result);
  };

  function call(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      waiting.set(id, {resolve, reject});
      socket.send(JSON.stringify({
        id, method, params, ...(sessionId ? {sessionId} : {}),
      }));
    });
  }

  async function evaluate(fn, args = {}) {
    const expression = '(() => { if (location.origin !== ' + JSON.stringify(allowed.origin) +
      ') throw Error("Observer left its synthetic origin"); return (' +
      fn.toString() + ')(' + JSON.stringify(args) + '); })()';
    const response = await call('Runtime.evaluate', {
      expression, returnByValue: true, awaitPromise: true,
    }, session);
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description || 'Observer evaluation failed.');
    }
    return response.result.value;
  }

  async function attach(url) {
    if (new URL(url).origin !== allowed.origin) throw new Error('Unexpected fixture URL.');
    const targets = (await call('Target.getTargets')).targetInfos;
    const pages = targets.filter(target => target.type === 'page' && (target.url === url || target.url.startsWith(url + '/')));
    if (pages.length !== 1) throw new Error('Expected exactly one fixture page.');
    session = (await call('Target.attachToTarget', {
      targetId: pages[0].targetId, flatten: true,
    })).sessionId;
  }

  function cue() {
    return evaluate(() => {
      const outline = document.querySelector('[data-sage-task-cue] div');
      const rect = outline?.getBoundingClientRect();
      if (!rect?.width || !rect.height) return null;
      const control = document.elementFromPoint(
        rect.left + rect.width / 2, rect.top + rect.height / 2,
      )?.closest('[data-eval]');
      if (!control) return null;
      return {
        key: control.getAttribute('data-eval'),
        tag: control.tagName,
        type: control.getAttribute('type'),
        text: control.innerText || control.getAttribute('aria-label') || '',
      };
    });
  }

  return {attach, evaluate, cue, close: () => socket.close()};
}
