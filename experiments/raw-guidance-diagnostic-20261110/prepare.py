#!/usr/bin/env python3
"""Build a separate diagnostic archive. Never edits the frozen product/runner."""
import hashlib,json,os,shutil,subprocess,tarfile
from pathlib import Path
BASE=Path('/home/enjixiong/academics/AIAA3800-sage')
REPO=BASE/'sage';SOURCE='51542c721c2b7fd78f93c909e55845a2b381614d'
NODE=Path('/home/enjixiong/.nvm/versions/node/v24.22.1/bin/node')
HERE=Path(__file__).resolve().parent
WORK=BASE/'runtime/continuation-0210-20261109';RELEASE=WORK/'candidate-0244-raw-diagnostic-02'
APP=RELEASE/'prototypes/aoi-companion';OUTPUT=BASE/'runtime/raw-guidance-diagnostic-20261110'
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def replace_once(text,old,new):
 if text.count(old)!=1:raise RuntimeError('Instrumentation anchor mismatch: '+old[:90])
 return text.replace(old,new,1)
subprocess.run(['git','rev-parse','--show-toplevel'],cwd=REPO,check=True)
if RELEASE.exists():raise RuntimeError('Diagnostic release already exists; never overwrite an immutable candidate')
RELEASE.mkdir(parents=True);OUTPUT.mkdir(parents=True,exist_ok=True);OUTPUT.chmod(0o700)
archive=OUTPUT/'source-51542c7.tar'
with archive.open('wb') as target:subprocess.run(['git','archive',SOURCE,'prototypes/aoi-companion'],cwd=REPO,stdout=target,check=True)
with tarfile.open(archive) as tar:tar.extractall(RELEASE,filter='data')
package=BASE/'runtime/pbms-followup-20261109/sage-web-aoi-companion-0.24.4.tgz'
assert sha(package)=='b7e52cb0366fbdac98e75de7d13bfe8913f6b024893a34bf86cfaa7c9cbed154'
assets=OUTPUT/'public-assets'
with tarfile.open(package) as tar:
 members=[m for m in tar.getmembers() if m.name.startswith('package/vision-assets/')]
 tar.extractall(assets,members=members,filter='data')
shutil.copytree(assets/'package/vision-assets',APP/'vision-assets',dirs_exist_ok=True)
(APP/'.runtime').mkdir(exist_ok=True)
(APP/'.runtime/build-tools').symlink_to(REPO/'prototypes/aoi-companion/.runtime/build-tools',target_is_directory=True)
shutil.copyfile(HERE/'diagnostic-trace.mjs',APP/'lib/diagnostic-trace.mjs')
branches=[];file=APP/'lib/form-guidance.mjs';lines=file.read_text().splitlines()
for index,line in enumerate(lines):
 if 'formGap(' in line and 'export function formGap(' not in line:
  site={'file':'lib/form-guidance.mjs','line':index+1,'source':line.strip()};branches.append(site)
  lines[index]=line.replace('formGap(', 'diagnosticGap('+json.dumps(site,ensure_ascii=False)+',')
text="import {diagnosticEvent} from './diagnostic-trace.mjs';\n"+'\n'.join(lines)+'\n'
text=replace_once(text,'function replan(guidance, reason, targets, summary, validation=null) {',"function replan(guidance, reason, targets, summary, validation=null) {\n  diagnosticEvent('grounding-replan',{reason,targets,validation});")
text+="\nfunction diagnosticGap(site,...args){diagnosticEvent('form-gap',{site,reason:args[1],term:args[2]});return formGap(...args); }\n"
file.write_text(text)
file=APP/'host.js';text=file.read_text();text="import {enableDiagnosticTrace,diagnosticGuidance,diagnosticEvent} from './lib/diagnostic-trace.mjs';\n"+text
text=replace_once(text,'export async function apply(ctx) {','export async function apply(ctx) {\n  enableDiagnosticTrace();')
text=replace_once(text,'async guide(attention, question, signal, context) {','async guide(attention, question, signal, context) {\n      return diagnosticGuidance(()=>browser?.state(),{attention,question,context},async()=>{')
text=replace_once(text,'return {text:guidance.summary,guidance,model:route.model,usage:result.usage};','return {text:guidance.summary,guidance,model:route.model,usage:result.usage};\n      });')
text=replace_once(text,"const formContext=taskFormContext(taskContext.taskProgress,context);","const formContext=taskFormContext(taskContext.taskProgress,context);\n      diagnosticEvent('guidance-input',{selection:attention,question,context,formContext,extraEvidence:taskContext.evidence});")
text=replace_once(text,"if(completed)return {text:completed.summary,guidance:completed,model:'',usage:null};","if(completed){diagnosticEvent('local-prepared-review',{guidance:completed});return {text:completed.summary,guidance:completed,model:'',usage:null};}")
text=replace_once(text,'session.append("assistant/message",{','diagnosticEvent("raw-candidate",{attempt,text:result.text,finish:result.finish.kind});\n          session.append("assistant/message",{')
old='validate:text=>validateGuidance(text,{selection:attention,decision:context.decision,extraEvidence:taskContext.evidence,taskTurn:taskContext.taskProgress?.userTurn,formContext}),'
new="validate:text=>{try{const value=validateGuidance(text,{selection:attention,decision:context.decision,extraEvidence:taskContext.evidence,taskTurn:taskContext.taskProgress?.userTurn,formContext});diagnosticEvent('validated-candidate',{guidance:value});return value;}catch(error){diagnosticEvent('validation-error',{error:{name:error.name,code:error.code,status:error.status}});throw error;}},"
text=replace_once(text,old,new)
text=replace_once(text,'async repair(error){',"async repair(error){\n          diagnosticEvent('schema-repair-requested',{code:error.code});")
text=replace_once(text,'guidance=await checkClarification(guidance,{formContext,selection:attention,check:checkFacts,signal});',"guidance=await checkClarification(guidance,{formContext,selection:attention,check:checkFacts,signal});\n      diagnosticEvent('after-fact-check',{guidance});")
text=replace_once(text,"guidance=formGap(guidance,'changed');","diagnosticEvent('target-revalidation-rejected',{code:error.code,target:step.pageControl});\n          guidance=formGap(guidance,'changed');")
file.write_text(text)
pkgfile=APP/'package.json';pkg=json.loads(pkgfile.read_text());pkg['version']='0.24.4-diagnostic.2';pkgfile.write_text(json.dumps(pkg,ensure_ascii=False,indent=2)+'\n')
(OUTPUT/'branch-map.json').write_text(json.dumps(branches,ensure_ascii=False,indent=2)+'\n')
env=dict(os.environ,PATH=str(NODE.parent)+':'+os.environ.get('PATH',''))
subprocess.run([str(NODE),'scripts/build-host.mjs'],cwd=APP,env=env,check=True)
result=subprocess.run([str(NODE.parent/'npm'),'pack','--json','--pack-destination',str(OUTPUT)],cwd=APP,env=env,text=True,stdout=subprocess.PIPE,check=True)
packed=json.loads(result.stdout)[0]['filename'];pkg=json.loads(pkgfile.read_text());host=APP/pkg['exports']['.'][2:]
metadata={'diagnosticOnly':True,'inferenceRun':False,'sourceCommit':SOURCE,'version':pkg['version'],'releaseRoot':str(RELEASE),'hostFile':host.name,'hostSha256':sha(host),'packagePath':str(OUTPUT/packed),'packageSha256':sha(OUTPUT/packed),'baselinePackageSha256':sha(package),'instrumentationSha256':sha(HERE/'prepare.py'),'traceModuleSha256':sha(HERE/'diagnostic-trace.mjs'),'branchMapPath':str(OUTPUT/'branch-map.json')}
(OUTPUT/'metadata-diagnostic-02.json').write_text(json.dumps(metadata,indent=2)+'\n');print(json.dumps(metadata,indent=2))
