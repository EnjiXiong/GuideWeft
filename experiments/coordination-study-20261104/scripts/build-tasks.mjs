import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
import {buildCatalog} from '../tasks/catalog.mjs';
import {writeJSON,digest} from '../lib/util.mjs';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const {tasks,gold}=buildCatalog();
for(const split of ['development','test']){
  await writeJSON(join(root,'tasks',split+'.json'),tasks.filter(t=>t.split===split));
  await writeJSON(join(root,'gold',split+'.json'),gold.filter(g=>tasks.find(t=>t.id===g.taskId).split===split));
}
await writeJSON(join(root,'review','review-template.json'),{
  schemaVersion:1,status:'DRAFT_REQUIRES_INDEPENDENT_HUMAN_REVIEW',
  instruction:'Review every task/rubric, record ambiguities and equivalent answers, then fill a separate review record. Do not mark approved solely because software tests pass.',
  cases:tasks.map(t=>({taskId:t.id,taskHash:digest(t),goldHash:digest(gold.find(g=>g.taskId===t.id)),
    decision:'pending',reviewerId:null,humanAttestation:false,notes:[],equivalentAnswers:[]}))});
await writeJSON(join(root,'tasks','manifest.json'),{
  schemaVersion:1,status:'candidate_not_frozen',count:tasks.length,development:12,test:24,
  domains:['reimbursement','booking','borrowing'],language:'zh',
  evidenceKind:'synthetic_authored_tasks',independentHumanReview:false,
  guideMode:'bounded_sufficient_excerpt_not_full_docx_ingestion',
  taskHashes:Object.fromEntries(tasks.map(t=>[t.id,digest(t)]))});
console.log(JSON.stringify({development:tasks.filter(t=>t.split==='development').length,test:tasks.filter(t=>t.split==='test').length,status:'candidate_not_frozen'}));
