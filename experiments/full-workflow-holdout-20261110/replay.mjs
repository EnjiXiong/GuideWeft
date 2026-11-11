import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {grade} from './score.mjs';
import {task as c} from './case.mjs';
const [out]=process.argv.slice(2);if(!out)throw Error('Pass retained output directory.');
const freeze=JSON.parse(await readFile(new URL('./freeze.json',import.meta.url),'utf8'));
for(const[file,hash]of Object.entries(freeze.files))assert.equal(createHash('sha256').update(await readFile(new URL(file,import.meta.url))).digest('hex'),hash,file);
const rows=async name=>(await readFile(out+'/'+name,'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse);
const decisions=await rows('decisions.jsonl'),turns=await rows('turns.jsonl'),actions=await rows('actions.jsonl').catch(e=>{if(e.code==='ENOENT')return [];throw e;}),summary=JSON.parse(await readFile(out+'/summary.json','utf8'));
for(const r of decisions){assert.deepEqual(grade(r.row,r.view,r.events,r.server,r.history),r.score);assert.equal(r.server.submissions,0);assert.equal(r.row.goal,c.goal);}
assert.deepEqual(turns[0],{kind:'initial goal',text:c.goal,guide:c.guide});
assert.ok(turns.slice(1).every(r=>r.kind==='completion'&&r.text==='我完成了'));
assert.equal(turns.length-1,actions.length);assert.equal(summary.workflow.userActions,actions.length);
for(let i=0;i<actions.length;i++)assert.deepEqual(actions[i].action,decisions[i].score.action);
const last=decisions.at(-1);assert.equal(summary.workflow.complete,!!(last.score.pass&&last.score.terminal));
assert.deepEqual(summary.workflow.state,last.score.state);
assert.equal(new Set(decisions.map(r=>r.view.shellUrl)).size,1);
console.log(JSON.stringify({observations:decisions.length,actions:actions.length,reads:actions.filter(r=>r.action.kind==='read').length,complete:summary.workflow.complete,submissions:last.server.submissions}));
