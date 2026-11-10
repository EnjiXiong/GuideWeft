import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../web/app.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../web/index.html', import.meta.url), 'utf8');
function setup({ fail = false } = {}) {
  const elements = new Map(), calls = [];
  const get = id => {
    if (!elements.has(id)) elements.set(id, { value: '', textContent: '', disabled: false,
      handlers: {}, addEventListener(name, fn) { this.handlers[name] = fn; }, focus() {} });
    return elements.get(id);
  };
  const state = { ready: true, mode: 'demo', phase: 'observing' };
  const context = vm.createContext({ location: { hash: '#synthetic-test-token' },
    sessionStorage: { getItem() {}, setItem() {} }, history: { replaceState() {} },
    document: { getElementById: get, querySelectorAll: () => [], addEventListener() {}, hidden: true },
    window: { addEventListener() {} }, setInterval() {}, clearInterval() {},
    fetch: async (path, options) => {
      calls.push({ path, body: options.body ? JSON.parse(options.body) : null });
      if (fail && path === '/api/guide') return { ok: false, json: async () => ({ error: '连接失败' }) };
      return { ok: true, json: async () => state };
    } });
  vm.runInContext(source + '\nstate = {ready: true, mode: "demo", phase: "observing"};', context);
  return { get, calls, click: () => get('ask').handlers.click() };
}
test('HTML question preserves full pasted input instead of truncating', () => {
  const textarea = html.match(/<textarea[^>]*id="question"[^>]*>/)?.[0];
  assert.ok(textarea);
  assert.doesNotMatch(textarea, /maxlength/i);
});
test('oversize UTF-16 question is retained and makes no API request', async () => {
  const h = setup(); h.get('question').value = '😀'.repeat(601);
  await h.click();
  assert.equal(h.get('question').value, '😀'.repeat(601));
  assert.equal(h.calls.length, 0);
  assert.match(h.get('reply').textContent, /1200/);
});
test('1200 units reach API intact; server failure retains original whitespace and text', async () => {
  const h = setup({ fail: true });
  const draft = '  ' + '😀'.repeat(600) + '  ';
  h.get('question').value = draft;
  await h.click();
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].body.question, '😀'.repeat(600));
  assert.equal(h.get('question').value, draft);
  assert.equal(h.get('ask').disabled, false);
  assert.match(h.get('reply').textContent, /连接失败/);
});
