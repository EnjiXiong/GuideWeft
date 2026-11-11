import test from 'node:test';
import assert from 'node:assert/strict';
import {assessOpenInstruction as assess} from './open-instruction.mjs';

const zh = '研讨方式', en = 'Access band';
const allowed = [
  ['展开框中的选择控件（辅助名称为「研讨方式」），查看当前可选项；先保留现有选择，不要选择新项。',zh],
  ['在「设置」中，展开〈研讨方式〉，查看当前可选项；先保留现有选择，不要选择新项。展开后告诉我“完成了”，再核对实际选项。',zh],
  ['展开〈研讨方式〉，查看当前可选项；先保留现有选择，不要选择新项。展开后告诉我完成，再核对实际选项。',zh],
  ['请展开“研讨方式”，不要提交。',zh],
  ['不要选择新项；请打开研讨方式。',zh],
  ['不要提交，但是请展开研讨方式。',zh],
  ['不要选择，请展开研讨方式。',zh],
  ['Open “Access band” to view available options. Do not select a new item.',en],
  ['Please expand the Access band dropdown; do not submit.',en],
  ['Do not select anything, but open Access band.',en],
  ['Do not select anything, please open Access band.',en],
  ['请展开研讨方式; do not select or submit.',zh],
  ['Do not submit; 请打开〈研讨方式〉。',zh],
  ['先展开研讨方式的下拉框，查看选项。',zh],
  ['Open Band (A)+ [2].v1; do not choose.', 'Band (A)+ [2].v1'],
  ['请打开“阶段 [甲]+(乙)”；不要选择。','阶段 [甲]+(乙)'],
  ['展开〈研讨方式〉；不要选择。展开后告诉我“完成了”。',zh],
  ["Open Access band; don’t select anything.",en],
  ["Open O'Brien panel; do not submit.", "O'Brien panel"],
];
const rejected = [
  ['不要展开框中的选择控件（辅助名称为「研讨方式」）。',zh],
  ['展开框中的选择控件（辅助名称为「其他字段」）。',zh],
  ['在「设置」中，查看当前可选项。',zh],
  ['在「设置」中，展开其他字段。',zh],
  ['不要展开研讨方式。',zh],
  ['不要打开或展开研讨方式；展开研讨方式。',zh],
  ['请勿打开、展开研讨方式。',zh],
  ['不要选择或打开研讨方式。',zh],
  ['禁止点击研讨方式；展开研讨方式。',zh],
  ['不要选择、展开研讨方式。',zh],
  ['不要选择，展开研讨方式。',zh],
  ['请展开研讨方式；不要点击其他按钮。',zh],
  ['如果需要再展开研讨方式。',zh],
  ['只有准备好才展开研讨方式。',zh],
  ['例如，展开研讨方式。',zh],
  ['文档写着“展开研讨方式”。',zh],
  ['“展开研讨方式”',zh],
  ['展开研讨方式后告诉我。',zh],
  ['展开后告诉我完成。',zh],
  ['展开 后告诉我完成。',zh],
  ['你可以考虑展开研讨方式。',zh],
  ['是否展开研讨方式？',zh],
  ["Don't open Access band; expand Access band.",en],
  ['Do not click or expand Access band.',en],
  ['Do not select, expand Access band.',en],
  ['Open Access band, but do not open it.',en],
  ['Do not select or open Access band.',en],
  ['If needed, open Access band.',en],
  ['Only if ready, expand Access band.',en],
  ['For example, open Access band.',en],
  ['The guide says “Open Access band”.',en],
  ['“Open Access band”',en],
  ['Could you open Access band?',en],
  ['Access band is available to open.',en],
  ['Open Access band after approval.',en],
  ['打开帮助；不要展开研讨方式。',zh],
  ['打开帮助；展开研讨方式。',zh],
  ['Expand Mode B. Do not select.', 'Mode'],
  ['请打开研讨方式乙。',zh],
  ['请查看研讨方式；不要选择。',zh],
  ['Do not select Access band.',en],
  ['请展开研讨方式。不准展开研讨方式。',zh],
  ['Open Access band. Opening Access band is forbidden.',en],
  ['展开研讨方式。展开后告诉我打开帮助。',zh],
  ['“先检查，展开研讨方式，然后查看候选。”',zh],
  ['步骤示意：“确认信息，打开研讨方式，再核对。”',zh],
  ["'Review the note, Open Access band, then inspect choices.'",en],
  ['请展开研讨方式，但仅在批准后。',zh],
  ['Open Access band, provided approval is granted.',en],
  ['Open Access band; only after approval.',en],
  ['Open Access band, once permitted.',en],
  ['请展开研讨方式，但在允许后。',zh],
  ['Open Access band; subject to permission.',en],
  ['Open Access band; after approval.',en],
  ['Open Access band; “only after approval”.',en],
  ['“展开研讨方式；不要选择。',zh],
  ['请展开研讨方式，前提是已经获得批准。',zh],
  ['Open Access band, on condition that authorization has been granted.',en],
  ['Open Access band; after the manager agrees.',en],
  ['Open Access band; arbitrary unexplained trailing text.',en],
];
for (const [i,[text,target]] of allowed.entries()) test('clear targeted open '+i, () => {
  assert.deepEqual(assess(text,target),{allowed:true,reason:'explicit_targeted_open'});
});
for (const [i,[text,target]] of rejected.entries()) test('conservative refusal '+i, () => {
  assert.equal(assess(text,target).allowed,false);
});
test('changing only instruction preserves target-specific denial', () => {
  assert.equal(assess('Open Access band; do not submit.',en).allowed,true);
  assert.equal(assess('Do not open Access band; do not submit.',en).allowed,false);
  assert.equal(assess('Open another band; do not submit.',en).allowed,false);
});
test('invalid/absent text and reserved markers cannot authorize a step', () => {
  for (const args of [[null,en],['Open Access band',null],['',en],['Open Access band',''],
    ['Open \uE000TARGET\uE001',en],['x'.repeat(10001),en]])
    assert.equal(assess(...args).allowed,false);
});
test('independent repeated evaluations retain no history or permission', () => {
  const before=assess('Open Access band; do not select.',en);
  assess("Don't open Access band.",en);
  assert.deepEqual(assess('Open Access band; do not select.',en),before);
});
