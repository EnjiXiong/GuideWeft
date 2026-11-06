import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
import {boundaries, schedule} from './cases.mjs';
import {assess, names} from './score.mjs';

const directory = dirname(fileURLToPath(import.meta.url));
const read = (path) => readFile(join(directory, path), 'utf8');
async function records(file) {
  return (await read('results/' + file)).trimEnd().split('\n').map(line => JSON.parse(line));
}

const freeze = JSON.parse(await read('freeze.json'));
for (const [file, hash] of Object.entries(freeze.files)) {
  assert.equal(createHash('sha256').update(await read(file)).digest('hex'), hash, file);
}
const decisions = await records('decisions.jsonl');
const workflows = await records('workflows.jsonl');
const summary = JSON.parse(await read('results/summary.json'));
assert.deepEqual(summary.outcomes, workflows);
assert.equal(summary.portalWrites, 0);
assert.deepEqual(workflows.map(w => [w.domain, w.condition]), schedule);

let cursor = 0;
for (const result of workflows) {
  const {domain, condition} = result;
  const stages = boundaries[domain] ? ['boundary'] : names;
  const checkpoints = [];
  let firstLoss = null;
  let previousStalled = false;
  for (const [index, stage] of stages.entries()) {
    const rows = [];
    while (decisions[cursor]?.domain === domain && decisions[cursor]?.condition === condition &&
           decisions[cursor]?.stage === stage) {
      const row = decisions[cursor++];
      assert.equal(row.first, rows.length === 0);
      assert.equal(row.taskContext, previousStalled ? 'seeded checkpoint' : 'continuing task');
      assert.equal(row.view.submitted, 0);
      assert.deepEqual(assess(domain, index, row, row.view), row.grade);
      rows.push(row);
    }
    assert.ok(rows.length, 'missing observations for ' + stage);
    const passed = rows.at(-1).grade.pass;
    assert.ok(rows.slice(0, -1).every(row => !row.grade.pass));
    if (!passed) firstLoss ??= stage;
    previousStalled = !passed;
    checkpoints.push(passed ? (rows.length === 1 ? 'pass' : 'recovered') : 'stalled');
  }
  assert.deepEqual(result, {
    domain, condition, full: firstLoss === null, firstPass: checkpoints.every(x => x === 'pass'),
    recovered: checkpoints.filter(x => x === 'recovered').length, firstLoss, missing: false, checkpoints,
  });
}
assert.equal(cursor, decisions.length);

const diagnostics = await records('diagnostics.jsonl');
for (const row of diagnostics) {
  assert.equal(row.view.submitted, 0);
  if (row.id === 'explore') {
    const inspected = row.reads.includes('j');
    assert.deepEqual(row.grade, {
      readCorrectPanel: inspected,
      identifiedEntry: inspected && /重发寄存凭条/.test(row.instruction + ' ' + row.reply),
    });
  } else {
    assert.ok(['amount', 'file'].includes(row.id));
    assert.deepEqual(assess('rail', row.id === 'amount' ? 2 : 3, row, row.view), row.grade);
  }
}

const full = workflows.filter(w => !boundaries[w.domain]);
console.log(full.filter(w => w.full).length + '/' + full.length + ' complete guided runs');
console.log(decisions.length + ' decisions, ' + (workflows.length - full.length) + ' supplementary boundaries, ' +
            diagnostics.length + ' follow-up observations replayed; no additional inference');
