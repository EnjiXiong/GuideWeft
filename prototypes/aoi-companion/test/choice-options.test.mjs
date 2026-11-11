import test, {before} from 'node:test';
import assert from 'node:assert/strict';
import {access, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {choiceOptions} from '../lib/choice-options.mjs';
import {navigationEvidence} from '../lib/page-label.mjs';
import {activePageSurface} from '../lib/page-surface.mjs';
import {pageObservationScript} from '../lib/chrome-observer.mjs';

let chrome;
for (const path of [process.env.SAGE_TEST_CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean)) {
  try { await access(path); chrome = path; break; } catch {}
}
const check = (name, fn) => test(name, {skip:!chrome}, fn);
let results;
function browserTest(read, nav, surface, observe) {
  addEventListener('load', () => {
    try {
      const root = document.getElementById('fixture'), out = {};
      const base = '<button id="combo" role="combobox" aria-label="Delivery format" aria-expanded="true" aria-controls="choices">PRIVATE_CURRENT_DISPLAY</button>' +
        '<div id="choices" role="listbox"><div role="option">Local session</div><div role="option"><span>Remote</span> session</div></div>';
      function fixture(name, transform = () => {}, markup = base) {
        root.innerHTML = markup;
        const combo = root.querySelector('[role="combobox"]');
        transform(combo, root.querySelector('#choices'));
        out[name] = read(combo, surface());
        return combo;
      }
      let combo = fixture('basic');
      Object.defineProperty(combo, 'value', {get(){throw Error('read selected value');}});
      Object.defineProperty(combo, 'innerText', {get(){throw Error('read combo display');}});
      combo.setAttribute('aria-selected','PRIVATE_SELECTED_STATE');
      out.guarded = read(combo,surface());
      const open = observe();
      out.observation = open.evidence.find(e => e.label === 'Delivery format');
      combo.setAttribute('aria-expanded','false');
      const closed = observe();
      out.closedObservation = closed.evidence.find(e => e.label === 'Delivery format');
      out.coverageUnchanged = JSON.stringify(open.coverage) === JSON.stringify(closed.coverage);
      out.fieldStateAbsent = !('fieldState' in out.observation.ui);
      out.metadata = [nav(combo,true), nav(combo,false)];
      out.leakedSelection = /PRIVATE_(CURRENT|SELECTED)/.test(JSON.stringify([out.observation,out.closedObservation,out.guarded]));
      fixture('owns', c => {c.removeAttribute('aria-controls');c.setAttribute('aria-owns','choices');});
      fixture('controlsAndOwns', c => c.setAttribute('aria-owns','choices'));
      combo = fixture('ownsClosed', c => {c.removeAttribute('aria-controls');c.setAttribute('aria-owns','choices');c.setAttribute('aria-expanded','false');});
      out.ownsMetadata = nav(combo,true);
      fixture('unlinked', c => c.removeAttribute('aria-controls'));
      fixture('multiId', c => c.setAttribute('aria-controls','choices other'));
      fixture('repeatedId', c => c.setAttribute('aria-controls','choices choices'));
      fixture('conflict', c => c.setAttribute('aria-owns','other'));
      fixture('duplicateId', (c,p) => root.append(p.cloneNode(true)));
      fixture('sharedPanel', c => {const other=c.cloneNode(true);other.id='other';root.append(other);});
      fixture('hiddenPanel', (c,p) => p.hidden = true);
      fixture('disabledCombo', c => c.disabled = true);
      fixture('foreignModal', (c,p) => {const d=document.createElement('div');d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');root.append(d);d.append(c);});
      fixture('foreignNonmodal', (c,p) => {const d=document.createElement('div');d.setAttribute('role','dialog');root.append(d);d.append(p);});
      fixture('sameModal', (c,p) => {const d=document.createElement('div');d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');root.append(d);d.append(c,p);});
      fixture('optionsFiltered', (c,p) => p.insertAdjacentHTML('beforeend','<div role="option" aria-disabled="true">Disabled</div><div role="option" disabled>Disabled attribute</div><div role="option" hidden>Hidden</div><div role="option" style="display:none">CSS hidden</div>'));
      fixture('duplicateLabel', (c,p) => p.insertAdjacentHTML('beforeend','<div role="option">Local session</div>'));
      fixture('duplicateWhitespace', (c,p) => p.insertAdjacentHTML('beforeend','<div role="option">Local   session</div>'));
      fixture('tooMany', (c,p) => p.innerHTML = Array.from({length:33},(_,i)=>'<div role="option">Choice '+i+'</div>').join(''));
      fixture('maxCount', (c,p) => p.innerHTML = Array.from({length:32},(_,i)=>'<div role="option">Choice '+i+'</div>').join(''));
      fixture('longLabel', (c,p) => p.firstElementChild.textContent = '文'.repeat(121));
      fixture('maxLabel', (c,p) => p.firstElementChild.textContent = '😀'.repeat(60));
      fixture('overEmojiLabel', (c,p) => p.firstElementChild.textContent = '😀'.repeat(61));
      for (const [name,html] of Object.entries({
        nestedNative:'<input value="PRIVATE_NATIVE">',
        editable:'<span contenteditable="true">PRIVATE_EDITABLE</span>',
        output:'<output>PRIVATE_OUTPUT</output>',
        live:'<span aria-live="polite">PRIVATE_LIVE</span>',
        nestedWidget:'<span role="textbox">PRIVATE_WIDGET</span>',
        complex:'<div>Complex block</div>',
        nestedOption:'<span role="option">Nested choice</span>'
      })) fixture(name, (c,p) => p.firstElementChild.innerHTML = html);
      fixture('editableCombo', c => c.setAttribute('contenteditable','true'));
      fixture('nativeCombo', () => {}, base.replace('<button id="combo"','<input id="combo"').replace('>PRIVATE_CURRENT_DISPLAY</button>',' value="PRIVATE_NATIVE_COMBO">'));
      fixture('missingPanelInDocument', c => c.setAttribute('aria-controls','frameChoices'));
      const child = document.getElementById('frame').contentDocument;
      const childCombo = child.getElementById('childCombo');
      out.sameFrame = read(childCombo,surface());
      childCombo.setAttribute('aria-controls','choices');
      out.crossFrame = read(childCombo,surface());
      document.getElementById('result').textContent=JSON.stringify(out);
    } catch(error) {document.getElementById('result').textContent=JSON.stringify({error:error.stack});}
  });
}
before(async () => {
  if (!chrome) return;
  const script = '('+browserTest+')('+choiceOptions+','+navigationEvidence+','+activePageSurface+','+pageObservationScript()+')';
  const server = createServer((req,res) => {
    res.setHeader('Content-Type','text/html; charset=utf-8');
    res.end(req.url === '/frame'
      ? '<!doctype html><button id="childCombo" role="combobox" aria-label="Venue" aria-expanded="true" aria-controls="frameChoices">Current</button><div id="frameChoices" role="listbox"><div role="option">Room 7</div></div>'
      : '<!doctype html><meta charset="utf-8"><div id="fixture"></div><iframe id="frame" src="/frame"></iframe><pre id="result"></pre><script>'+script+'</script>');
  });
  const profile = await mkdtemp(join(tmpdir(),'sage-choice-options-'));
  try {
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    const {stdout} = await promisify(execFile)(chrome, ['--headless=new','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--user-data-dir='+profile,'--dump-dom','http://127.0.0.1:'+server.address().port], {timeout:20000,maxBuffer:2*1024*1024});
    const raw = stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
    assert.ok(raw, 'isolated Chrome did not return result');
    results=JSON.parse(raw.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'));
    assert.equal(results.error,undefined,results.error);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await rm(profile,{recursive:true,force:true});
  }
});
check('explicit same-document controls/owns linkage exposes static visible options', () => {
  for (const key of ['basic','guarded','owns','controlsAndOwns','sameModal','optionsFiltered'])
    assert.deepEqual(results[key],['Local session','Remote session'],key);
  assert.deepEqual(results.sameFrame,['Room 7']);
});
check('closed combo metadata is available without menu routes or selected values', () => {
  assert.deepEqual(results.ownsClosed,[]);
  assert.deepEqual(results.ownsMetadata,{expanded:false});
  assert.deepEqual(results.metadata,[{expanded:false},{expanded:false}]);
  assert.equal(results.leakedSelection,false);
});
check('missing, conflicting, duplicated and shared associations are rejected', () => {
  for (const key of ['unlinked','multiId','repeatedId','conflict','duplicateId','sharedPanel','missingPanelInDocument','crossFrame'])
    assert.deepEqual(results[key],[],key);
});
check('hidden, disabled, cross-modal and editable/native comboboxes are rejected', () => {
  for (const key of ['hiddenPanel','disabledCombo','foreignModal','foreignNonmodal','editableCombo','nativeCombo'])
    assert.deepEqual(results[key],[],key);
});
check('duplicate labels, complex controls and dynamic text never become unique options', () => {
  for (const key of ['duplicateLabel','duplicateWhitespace','nestedNative','editable','output','live','nestedWidget','complex','nestedOption'])
    assert.deepEqual(results[key],[],key);
});
check('label and list bounds reject whole results instead of truncating', () => {
  for (const key of ['tooMany','longLabel','overEmojiLabel']) assert.deepEqual(results[key],[],key);
  assert.equal(results.maxCount.length,32);
  assert.equal(results.maxLabel[0],'😀'.repeat(60));
});
check('page observation wires options without changing field state or coverage', () => {
  assert.deepEqual(results.observation.ui.options,['Local session','Remote session']);
  assert.equal(results.observation.ui.expanded,true);
  assert.deepEqual(results.closedObservation.ui.options,[]);
  assert.equal(results.closedObservation.ui.expanded,false);
  assert.equal(results.coverageUnchanged,true);
  assert.equal(results.fieldStateAbsent,true);
});
