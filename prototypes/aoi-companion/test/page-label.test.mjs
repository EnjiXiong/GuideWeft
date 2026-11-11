import test, {before} from 'node:test';
import assert from 'node:assert/strict';
import {access, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {describePageTarget} from '../lib/page-label.mjs';
import {pageEvidenceScript} from '../lib/chrome-observer.mjs';
import {taskTargetScript} from '../lib/task-cue.mjs';

const candidates = [process.env.SAGE_TEST_CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
let chrome;
for (const path of candidates) {
  try { await access(path); chrome = path; break; } catch {}
}
const check = (name, fn) => test(name, {skip:!chrome}, fn);
let results;
before(async () => {
  if (!chrome) return;
  const embedded = '<!doctype html><p> BR 类型：<select id="embedded"><option value="">选择</option><option value="PRIVATE_CHOICE_VALUE">报销/冲账BR</option></select><em>*</em><span>请选择相应的BR类型</span></p>';
  const markup = `
    <p><strong>Account type:</strong><span><select id="prefix"><option>Option text is not a caption</option></select></span><span>Help after the field</span></p>
    <table><tr><td>Origin</td><td><input id="table" value="PRIVATE_INPUT_VALUE"></td><td>Destination:</td><td><input id="table2"></td></tr></table>
    <p>Adjacent name:<input id="aria" aria-label="Explicit accessible name"></p>
    <label for="labelled">Explicit visible name</label><p>Adjacent name:<input id="labelled"></p>
    <input id="placeholderField" placeholder="Search person"><input id="placeholderExplicit" placeholder="Wrong placeholder" aria-label="Explicit search name">
    <p>Shared name:<input id="multipleA"><input id="multipleB"></p>
    <div><p>Please check the document and use the complete title provided there:</p><input id="explanation"></div>
    <p><input id="after"><span>Post-control help is not a caption</span></p>
    <p><span hidden>Hidden name:</span><input id="hidden"></p>
    <p>Use the name supplied in your document<input id="noColon"></p>
    <p><output>PRIVATE_OUTPUT_VALUE:</output><input id="output"></p>
    <table><tr><td><input aria-label="Other field"></td><td><input id="previousControl"></td></tr>
      <tr><td>Shared cell</td><td><input id="cellA"><select id="cellB"><option>x</option></select></td></tr>
      <tr><td><span role="note">A short help note</span></td><td><input id="tableNote"></td></tr></table>
    <p><small>Help before:</small><input id="smallHelp"></p>
    <div><span>Wrapped caption:</span><span><input id="wrapped"></span></div>
    <p>Private value:<input id="valueGetter" value="PRIVATE_GETTER_VALUE"></p>
    <p>Required name *:<input id="required"></p>
    <div><p>检测项目：</p><select id="blockP"><option>Displayed option</option></select></div>
    <div><div><strong>Document category:</strong></div><input id="blockDiv"></div>
    <div><p>Please complete the form:</p><input id="blockInstruction"></div>
    <div><p role="note">Helpful note:</p><input id="blockNote"></div>
    <div><p>Category:</p><span>Read the instructions</span><input id="separatedBlock"></div>
    <div><p>Shared caption:</p><input id="blockMultipleA"><input id="blockMultipleB"></div>
    <table><tr><th>Request summary:</th><td colspan="3"><input id="primaryText"><em>*</em><select id="auxiliaryChoice"><option>Choose document status</option></select><em>*</em><select id="auxiliaryChoice2"><option>Choose paper status</option></select></td></tr></table>
    <table><tbody><tr class="entry-columnHeader"><td><button>Add row</button>No.</td><td>Item</td><td>Period</td><td>Unit price</td><td>Quantity</td><td>Total</td><td>Remarks</td></tr></tbody><tbody><tr><td>1</td><td><input id="gridItem" value="PRIVATE_GRID_VALUE"></td><td><input id="gridPeriod"></td><td><input id="gridPrice"></td><td><input id="gridQuantity"></td><td><input id="gridTotal" readonly></td><td><input id="gridRemarks"></td></tr></tbody></table>
    <table><thead><tr><th>Reference</th><th>Description</th></tr></thead><tbody><tr><td><input id="semanticRef"></td><td><input id="semanticDescription"></td></tr></tbody></table>
    <table><tr><td>PRIVATE_DATA_ROW_A</td><td>PRIVATE_DATA_ROW_B</td><td>PRIVATE_DATA_ROW_C</td></tr><tr><td><input id="dataRowA"></td><td><input id="dataRowB"></td><td><input id="dataRowC"></td></tr></table>
    <table><tbody><tr><td>PRIVATE_SPLIT_DATA_A</td><td>PRIVATE_SPLIT_DATA_B</td><td>PRIVATE_SPLIT_DATA_C</td></tr></tbody><tbody><tr><td><input id="splitDataA"></td><td><input id="splitDataB"></td><td><input id="splitDataC"></td></tr></tbody></table>
    <table><tbody><tr><td><button>Edit stored row</button></td><td>PRIVATE_NO_MARKER_A</td><td>PRIVATE_NO_MARKER_B</td><td>PRIVATE_NO_MARKER_C</td></tr></tbody><tbody><tr><td>1</td><td><input id="noMarkerA"></td><td><input id="noMarkerB"></td><td><input id="noMarkerC"></td></tr></tbody></table>
    <table><tbody><tr class="recordHeader"><td>No.</td><td>PRIVATE_NO_TOOLBAR_A</td><td>PRIVATE_NO_TOOLBAR_B</td><td>PRIVATE_NO_TOOLBAR_C</td></tr></tbody><tbody><tr><td>1</td><td><input id="noToolbarA"></td><td><input id="noToolbarB"></td><td><input id="noToolbarC"></td></tr></tbody></table>
    <table><tbody><tr><td>PRIVATE_SMALL_TABLE_A</td><td>PRIVATE_SMALL_TABLE_B</td></tr></tbody><tbody><tr><td><input id="smallGridA"></td><td><input id="smallGridB"></td></tr></tbody></table>
    <table><thead><tr><th colspan="2">Ambiguous shared heading</th></tr></thead><tbody><tr><td><input id="spanA"></td><td><input id="spanB"></td></tr></tbody></table>
    <table><thead><tr><th>A</th><th>B</th><th>C</th></tr></thead><tbody><tr><td colspan="2"><input aria-label="Explicit merged field"></td><td><input id="bodySpanA"></td><td><input id="bodySpanB"></td></tr></tbody></table>
    <table><thead><tr><th>A</th><th>B</th><th>C</th></tr></thead><tbody><tr><td rowspan="2"><input aria-label="Explicit tall field"></td><td><input></td><td><input></td></tr><tr><td><input id="priorSpanA"></td><td><input id="priorSpanB"></td><td><input id="priorSpanC"></td></tr></tbody></table>
    <table><thead><tr><th><output>PRIVATE_OUTPUT_HEADER</output></th><th>Mixed controls</th></tr></thead><tbody><tr><td><input id="outputHeader"></td><td><input id="mixedColumnA"><input id="mixedColumnB"></td></tr></tbody></table>
    <table><tbody><tr class="lineTitle"><td><p><b><span><a href="#add">Add row</a> No.</span></b></p></td><td><p class="DocNormal"><b><span>Wrapped item</span></b></p></td><td><div><span>Wrapped period</span></div></td><td><p><b>Unit<br>price</b></p></td></tr></tbody><tbody><tr><td>1</td><td><input id="wrappedGridItem" value="PRIVATE_WRAPPED_INPUT"></td><td><input id="wrappedGridPeriod"></td><td><input id="wrappedGridPrice"></td></tr></tbody></table>
    <table><thead><tr><th>Footer-safe item</th><th>Footer-safe count</th><th>Footer-safe total</th></tr></thead><tbody><tr><td><input id="footerGridItem"></td><td><input id="footerGridCount"></td><td><input id="footerGridTotal"></td></tr></tbody><tbody><tr><td colspan="3">PRIVATE_UNRELATED_FOOTER</td></tr></tbody></table>
    <table><thead><tr><th><p role="note">PRIVATE_HEADER_HELP</p></th><th><div><span role="tooltip">PRIVATE_HEADER_TOOLTIP</span></div></th><th><div contenteditable="true">PRIVATE_EDITABLE_HEADER</div></th><th><div><output>PRIVATE_HEADER_OUTPUT</output></div></th><th><div><script type="text/plain">PRIVATE_HEADER_SCRIPT</script>Ordinary text</div></th></tr></thead><tbody><tr><td><input id="helpHeader"></td><td><input id="tooltipHeader"></td><td><input id="editableHeader"></td><td><input id="dynamicHeader"></td><td><input id="scriptHeader"></td></tr></tbody></table>
    <table><thead><tr><th contenteditable="true">PRIVATE_EDITABLE_TH</th><th role="textbox">PRIVATE_CUSTOM_TH</th><th><div role="listbox">PRIVATE_CUSTOM_LISTBOX</div></th><th>Ordinary column</th></tr></thead><tbody><tr><td><input id="editableHeaderSelf"></td><td><input id="customHeaderSelf"></td><td><input id="customListHeader"></td><td><input id="normalNextToEditableHeader"></td></tr></tbody></table>
    <table><thead><tr><th><div role="status">PRIVATE_STATUS</div></th><th><span role="progressbar">PRIVATE_PROGRESS</span></th><th role="meter">PRIVATE_METER</th><th role="columnheader"><div role="presentation"><span role="none">Presentational header</span></div></th></tr></thead><tbody><tr><td><input id="statusHeader"></td><td><input id="progressHeader"></td><td><input id="meterHeader"></td><td><input id="presentationalHeader"></td></tr></tbody></table>
    <table><thead><tr><th><p>Office item<o:p>&nbsp;</o:p></p></th><th><p>Office amount<o:p> \n </o:p></p></th><th><p>Empty marker only<o:p></o:p></p></th></tr></thead><tbody><tr><td><input id="officeItem"></td><td><input id="officeAmount"></td><td><input id="officeEmpty"></td></tr></tbody></table>
    <table><thead><tr><th>Item<o:p>PRIVATE_OFFICE_TEXT</o:p></th><th>Item<o:p role="status">&nbsp;</o:p></th><th>Item<o:p aria-live="polite">&nbsp;</o:p></th><th>Item<o:p contenteditable="true">&nbsp;</o:p></th><th>Item<o:p><span>&nbsp;</span></o:p></th><th>Item<o:p onclick="void 0">&nbsp;</o:p></th><th>Item<o:p tabindex="0">&nbsp;</o:p></th><th>Item<w:p>&nbsp;</w:p></th><th>Item<o:p aria-label="PRIVATE_OFFICE_ARIA">&nbsp;</o:p></th></tr></thead><tbody><tr><td><input id="officeNonempty"></td><td><input id="officeDynamic"></td><td><input id="officeLive"></td><td><input id="officeEditable"></td><td><input id="officeChildren"></td><td><input id="officeHandler"></td><td><input id="officeFocusable"></td><td><input id="otherOfficeTag"></td><td><input id="officeAccessible"></td></tr></tbody></table>
    <div>Charge category:<span><input type="hidden" value="PRIVATE_BACKING"><input id="wrappedPicker" readonly><a id="wrappedPickerButton" href="javascript:void(0)">Choose</a></span><span><input id="otherSearch" title="Project search"><button>Search</button></span></div>
    <div>Ambiguous choice:<span><input id="ambiguousPicker" readonly><a>First</a><a>Second</a></span><input></div>
    <div>Unbound title:<input id="unwrappedReadonly" readonly><a>Choose</a><input></div>
    <iframe src="/embedded"></iframe>
    <pre id="result"></pre>
  `;
  const script = `
    addEventListener('load', () => {
      try {
        const describe = (${describePageTarget});
        const values = {};
        for (const node of document.querySelectorAll('[id]')) {
          if (node.matches('input,select')) values[node.id] = describe(node);
        }
        values.wrappedPickerButton = describe(document.getElementById('wrappedPickerButton'));
        const embedded = document.querySelector('iframe').contentDocument.querySelector('select');
        values.embedded = describe(embedded);
        const placeholderBefore=describe(document.getElementById('placeholderField'));
        document.getElementById('placeholderField').value='PRIVATE_INPUT_VALUE';
        const placeholderAfter=describe(document.getElementById('placeholderField'));
        const evidence = (${pageEvidenceScript()})();
        const entry = evidence.find(item => item.label === 'BR 类型');
        const cueCode = ${JSON.stringify(taskTargetScript({testPlaceholder:true}))}
          .replace('{"testPlaceholder":true}', JSON.stringify({
            url:location.href, epoch:performance.timeOrigin, target:entry, inspect:true, requireUnique:true
          }));
        const cue = (0, eval)('(' + cueCode + ')')();
        const placeholderEntry=evidence.find(item=>item.label==='Search person');
        const placeholderCueCode=${JSON.stringify(taskTargetScript({testPlaceholder:true}))}
          .replace('{"testPlaceholder":true}',JSON.stringify({
            url:location.href,epoch:performance.timeOrigin,target:placeholderEntry,inspect:true,requireUnique:true
          }));
        const placeholderCue=(0,eval)('('+placeholderCueCode+')')();
        const guard = document.getElementById('valueGetter');
        Object.defineProperty(guard, 'value', {get(){throw Error('Caption reader accessed input value');}});
        const guardedCaption = describe(guard);
        const gridGuard = document.getElementById('wrappedGridItem');
        Object.defineProperty(gridGuard, 'value', {get(){throw Error('Grid header reader accessed input value');}});
        const guardedGridCaption = describe(gridGuard);
        document.getElementById('result').textContent = JSON.stringify({
          values,placeholderBefore,placeholderAfter,placeholderCue,placeholderEntry, embeddedEvidence:entry && {
            label:entry.label,kind:entry.kind,naming:entry.ui.naming,widget:entry.ui.widget
          }, cue, guardedCaption, guardedGridCaption,
          captionContainsOptionOrHelp:/Option text|请选择相应|Help after|报销/.test(JSON.stringify(values)),
          evidenceContainsPrivateValue:/PRIVATE_(INPUT|CHOICE|OUTPUT|GETTER)_VALUE/.test(JSON.stringify(evidence))
        });
      } catch (error) {
        document.getElementById('result').textContent = JSON.stringify({error:error.stack});
      }
    });
  `;
  const server = createServer((request, response) => {
    response.setHeader('Content-Type','text/html; charset=utf-8');
    response.end(request.url === '/embedded' ? embedded : '<!doctype html><meta charset="utf-8">' + markup + '<script>' + script + '</script>');
  });
  const profile = await mkdtemp(join(tmpdir(),'sage-page-label-'));
  try {
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    const {stdout} = await promisify(execFile)(chrome, [
      '--headless=new','--disable-gpu','--disable-dev-shm-usage','--no-first-run',
      '--no-default-browser-check','--user-data-dir='+profile,
      '--dump-dom','http://127.0.0.1:'+server.address().port
    ], {timeout:20000,maxBuffer:2*1024*1024});
    const raw = stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
    assert.ok(raw, 'Chrome did not return the fixture result');
    results = JSON.parse(raw.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'));
    assert.equal(results.error,undefined,results.error);
    if (process.env.SAGE_PAGE_LABEL_RESULT_PATH) await writeFile(process.env.SAGE_PAGE_LABEL_RESULT_PATH, JSON.stringify({
      test:'isolated real Chrome; synthetic DOM including observed unlabeled select structure',
      chrome, ...results
    },null,2)+'\n');
  } finally {
    await new Promise(resolve => server.close(resolve));
    await rm(profile,{recursive:true,force:true});
  }
});

check('single-control prefixes and adjacent table cells supply the actual visible caption', () => {
  for (const [id,label] of Object.entries({
    embedded:'BR 类型',prefix:'Account type',table:'Origin',table2:'Destination',
    wrapped:'Wrapped caption',required:'Required name',blockP:'检测项目',blockDiv:'Document category',primaryText:'Request summary'
  })) {
    assert.equal(results.values[id]?.label,label,id);
    assert.equal(results.values[id]?.naming,'visible',id);
  }
});
check('explicit visible and accessible names take priority over inferred adjacency', () => {
  assert.equal(results.values.labelled.label,'Explicit visible name');
  assert.equal(results.values.aria.label,'Explicit accessible name');
  assert.equal(results.values.aria.naming,'accessible');
});
check('ambiguous controls, hidden captions and surrounding help do not become field names', () => {
  for (const id of ['multipleA','multipleB','explanation','after','hidden','noColon','output','previousControl','cellA','cellB','tableNote','smallHelp','blockInstruction','blockNote','separatedBlock','blockMultipleA','blockMultipleB','auxiliaryChoice','auxiliaryChoice2']) {
    assert.equal(results.values[id],null,id);
  }
});
check('caption extraction never uses options, helper text or entered values', () => {
  assert.equal(results.captionContainsOptionOrHelp,false);
  assert.equal(results.evidenceContainsPrivateValue,false);
  assert.equal(results.guardedCaption.label,'Private value');
});
check('embedded field observation and cue revalidation share the same adjacent caption', () => {
  assert.deepEqual(results.embeddedEvidence,{label:'BR 类型',kind:'form-field',naming:'visible',widget:'select-one'});
  assert.equal(results.cue.label,'BR 类型');
  assert.equal(results.cue.tag,'SELECT');
  assert.equal(results.cue.error,undefined);
});

check('structured grid headers name aligned fields across separate bodies without reading data rows', () => {
  for (const [id,label] of Object.entries({gridItem:'Item',gridPeriod:'Period',gridPrice:'Unit price',
    gridQuantity:'Quantity',gridTotal:'Total',gridRemarks:'Remarks',semanticRef:'Reference',semanticDescription:'Description'})) {
    assert.equal(results.values[id]?.label,label,id);
  }
  assert.equal(results.values.gridTotal.readOnly,true);
  for (const id of ['dataRowA','dataRowB','dataRowC','splitDataA','splitDataB','splitDataC','noMarkerA','noMarkerB','noMarkerC','noToolbarA','noToolbarB','noToolbarC','smallGridA','smallGridB','spanA','spanB','bodySpanA','bodySpanB','priorSpanA','priorSpanB','priorSpanC','outputHeader','mixedColumnA','mixedColumnB']) {
    assert.equal(results.values[id],null,id);
  }
  assert.doesNotMatch(JSON.stringify(results.values),/PRIVATE_/);
});

check('verified column headers accept plain document block wrappers without treating help or editable content as captions', () => {
  assert.equal(results.values.wrappedGridItem?.label,'Wrapped item');
  assert.equal(results.guardedGridCaption?.label,'Wrapped item');
  assert.equal(results.values.presentationalHeader?.label,'Presentational header');
  assert.equal(results.values.wrappedGridPeriod?.label,'Wrapped period');
  assert.equal(results.values.wrappedGridPrice?.label,'Unit price');
  for (const id of ['helpHeader','tooltipHeader','editableHeader','dynamicHeader','scriptHeader','editableHeaderSelf','customHeaderSelf','customListHeader','statusHeader','progressHeader','meterHeader']) assert.equal(results.values[id],null,id);
  assert.doesNotMatch(JSON.stringify(results.values),/PRIVATE_/);
});
check('merged cells in an unrelated row group do not invalidate a rectangular field grid', () => {
  assert.equal(results.values.footerGridItem?.label,'Footer-safe item');
  assert.equal(results.values.footerGridCount?.label,'Footer-safe count');
  assert.equal(results.values.footerGridTotal?.label,'Footer-safe total');
  for (const id of ['bodySpanA','bodySpanB','priorSpanA','priorSpanB','priorSpanC']) assert.equal(results.values[id],null,id);
});

check('only empty inert Office paragraph markers are ignored within verified column headings', () => {
  assert.equal(results.values.officeItem?.label,'Office item');
  assert.equal(results.values.officeAmount?.label,'Office amount');
  assert.equal(results.values.officeEmpty?.label,'Empty marker only');
  for (const id of ['officeNonempty','officeDynamic','officeLive','officeEditable','officeChildren','officeHandler','officeFocusable','otherOfficeTag','officeAccessible']) assert.equal(results.values[id],null,id);
  assert.doesNotMatch(JSON.stringify(results.values),/PRIVATE_/);
});

check('a directly prefixed readonly picker stays scoped beside an independent search field',()=>{
  assert.equal(results.values.wrappedPicker.label,'Charge category');
  assert.equal(results.values.wrappedPicker.readOnly,true);
  assert.equal(results.values.wrappedPickerButton.label,'Choose');
  assert.equal(results.values.wrappedPickerButton.section,'Charge category');
  assert.equal(results.values.otherSearch.label,'Project search');
  assert.equal(results.values.ambiguousPicker,null);
  assert.equal(results.values.unwrappedReadonly,null);
});

check('placeholder-only fields remain identifiable and cueable after entry without exposing values',()=>{
 assert.deepEqual(results.placeholderAfter,results.placeholderBefore);
 assert.equal(results.placeholderAfter.label,'Search person');
 assert.equal(results.placeholderAfter.naming,'accessible');
 assert.equal(results.placeholderEntry.ui.fieldState.empty,false);
 assert.equal(results.placeholderCue.label,'Search person');
 assert.equal(results.values.placeholderExplicit.label,'Explicit search name');
 assert.equal(results.evidenceContainsPrivateValue,false);
});
