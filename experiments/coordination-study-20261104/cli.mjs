import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import {options,writeJSON,requireThat} from './lib/util.mjs';
import {validateDataset,loadTasks,makeSchedule,ARMS} from './lib/data.mjs';
import {runStudy,scoreRun} from './lib/runner.mjs';
import {createFreeze,verifyFreeze} from './lib/freeze.mjs';
const root=dirname(fileURLToPath(import.meta.url)),[command,...args]=process.argv.slice(2),o=options(args);
const allowed={validate:[],schedule:['split','out','repeats','seed'],run:['mode','split','out','repeats','seed','arms','freeze'],score:['run'],freeze:['review','model','out','seed'],'verify-freeze':['freeze','model']};
try{
  requireThat(command in allowed,'Commands: validate, schedule, run, score, freeze, verify-freeze');
  requireThat(Object.keys(o).every(k=>allowed[command].includes(k)),'Unknown option');
  const path=key=>{requireThat(typeof o[key]==='string','--'+key+' required');return resolve(o[key]);};
  const seed=Number(o.seed||20261104);let result;
  if(command==='validate')result=await validateDataset(root);
  if(command==='schedule'){
    const rows=makeSchedule(await loadTasks(root,o.split||'test'),{repeats:Number(o.repeats||3),seed});
    await writeJSON(path('out'),rows,{exclusive:true});result={planned:rows.length,out:path('out'),status:'schedule_only_no_trials',studyPurpose:'optional_component_diagnostics_not_primary_system_evaluation'};
  }
  if(command==='run')result=await runStudy(root,{out:path('out'),mode:o.mode||'smoke',split:o.split||'development',
    repeats:Number(o.repeats||(o.mode==='formal'?3:1)),seed,arms:o.arms?o.arms.split(','):ARMS,freezePath:o.freeze&&path('freeze'),
    apiConfig:{apiKey:process.env.SAGE_RESEARCH_API_KEY,model:process.env.SAGE_RESEARCH_MODEL,endpoint:process.env.SAGE_RESEARCH_ENDPOINT},
    onProgress:p=>{if(p.completed%12===0)console.error(JSON.stringify(p));}});
  if(command==='score')result=(await scoreRun(root,path('run'))).summary;
  if(command==='freeze'){
    const m=await createFreeze(root,{reviewPath:path('review'),model:o.model,out:path('out'),seed,endpoint:process.env.SAGE_RESEARCH_ENDPOINT});
    result={status:m.status,hash:m.hash,out:path('out')};
  }
  if(command==='verify-freeze'){const m=await verifyFreeze(root,path('freeze'),{model:o.model,endpoint:process.env.SAGE_RESEARCH_ENDPOINT});result={status:m.status,hash:m.hash};}
  console.log(JSON.stringify(result,null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
