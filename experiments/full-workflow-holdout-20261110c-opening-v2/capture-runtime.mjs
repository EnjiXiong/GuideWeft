// Fixed-file runtime attestation. Resolution only: no Harness start or provider call.
import {readFile,writeFile,realpath,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {relative,resolve,join,dirname} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify,isDeepStrictEqual} from 'node:util';
const exec=promisify(execFile);
const project=fileURLToPath(new URL('../../../',import.meta.url));
const harness=join(project,'deepseek-harness');
const logicalFiles=[
 ['dsh','dsh'],
 ['cliEntry','deepseek-harness/apps/cli/src/bin.ts'],
 ['tsxLoader','deepseek-harness/node_modules/tsx/dist/esm/index.mjs'],
 ['tsxPackage','deepseek-harness/node_modules/tsx/package.json'],
 ['rootTsconfig','deepseek-harness/tsconfig.json'],
 ['baseTsconfig','deepseek-harness/tsconfig.base.json'],
 ['llmSourceEntry','deepseek-harness/packages/llm/llm/src/index.ts'],
 ['llmCompiledEntry','deepseek-harness/packages/llm/llm/lib/index.js'],
 ['llmPackage','deepseek-harness/packages/llm/llm/package.json'],
];
async function digest(path){
 const h=createHash('sha256');
 for await(const chunk of createReadStream(path))h.update(chunk);
 return h.digest('hex');
}
const version=value=>typeof value==='string'&&/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(value)?value:null;
export async function captureRuntime({runId,phase}){
 if(!/^[a-z0-9][a-z0-9-]{0,80}$/.test(runId)||!['before','after'].includes(phase))throw Error('ATTESTATION_OPTIONS');
 const files={};
 for(const [key,name]of logicalFiles){
  const path=join(project,name),actual=await realpath(path),rel=relative(project,actual);
  if(rel.startsWith('..')||!rel||!(await stat(actual)).isFile())throw Error('ATTESTATION_FILE_BOUNDARY');
  files[key]={logicalPath:name,sha256:await digest(actual),bytes:(await stat(actual)).size};
 }
 const wrapper=await readFile(join(project,'dsh'),'utf8');
 const selected=wrapper.match(/\.nvm\/versions\/node\/(v[0-9.]+)\/bin/);
 if(!selected||selected[1]!==process.version||!process.execPath.endsWith('/'+selected[1]+'/bin/node'))throw Error('ATTESTATION_NODE_SELECTION');
 const llm=JSON.parse(await readFile(join(harness,'packages/llm/llm/package.json'),'utf8'));
 const tsx=JSON.parse(await readFile(join(harness,'node_modules/tsx/package.json'),'utf8'));
 if(llm.name!=='@deepseek-ai/dsh-llm'||!version(llm.version)||!version(tsx.version))throw Error('ATTESTATION_PACKAGE');
 let resolved;
 try{
  const r=await exec(process.execPath,['--import',join(harness,'node_modules/tsx/dist/esm/index.mjs'),'--input-type=module','-e',"console.log(import.meta.resolve('@deepseek-ai/dsh-llm'))"],{
   cwd:harness,env:{PATH:dirname(process.execPath),TSX_TSCONFIG_PATH:join(harness,'tsconfig.json'),DSH_TELEMETRY_MODE:'DISABLED'},timeout:10000,maxBuffer:65536});
  resolved=await realpath(fileURLToPath(r.stdout.trim()));
 }catch{throw Error('ATTESTATION_RESOLUTION_PROBE');}
 const expected=await realpath(join(harness,'packages/llm/llm/src/index.ts'));
 if(resolved!==expected)throw Error('ATTESTATION_UNEXPECTED_LLM_ENTRY');
 return {schema:'sage-runtime-files-v1',runId,phase,capturedAt:new Date().toISOString(),
  collectorSha256:await digest(fileURLToPath(import.meta.url)),
  node:{version:process.version,platform:process.platform,arch:process.arch,sha256:await digest(process.execPath),bytes:(await stat(process.execPath)).size,matchesDshSelectedVersion:true},
  packages:{llm:llm.version,tsx:tsx.version},files,
  resolutionProbe:{method:'import.meta.resolve',specifier:'@deepseek-ai/dsh-llm',origin:'harness-root',
   loader:'deepseek-harness/node_modules/tsx/dist/esm/index.mjs',tsconfig:'deepseek-harness/tsconfig.json',
   resolvedModule:'deepseek-harness/packages/llm/llm/src/index.ts',llmModuleImported:false},
  limits:{fixedFilesOnly:true,transitiveRuntimeFullyAttested:false,actualCliImportTrace:false,hermeticExecutionClaimed:false,oldRunAttestation:false},
  probeModelCalls:0,providerConfigurationRead:false};
}
export function compareRuntime(before,after){
 if(before?.schema!=='sage-runtime-files-v1'||after?.schema!==before.schema||before.phase!=='before'||after.phase!=='after'||before.runId!==after.runId)throw Error('ATTESTATION_COMPARISON_SCOPE');
 const keys=['collectorSha256','node','packages','files','resolutionProbe'];
 const changed=keys.filter(key=>!isDeepStrictEqual(before[key],after[key]));
 return {schema:'sage-runtime-comparison-v1',runId:before.runId,beforeCapturedAt:before.capturedAt,afterCapturedAt:after.capturedAt,
  fixedIdentityUnchanged:changed.length===0,changedSections:changed,
  beforeSha256:createHash('sha256').update(JSON.stringify(before)).digest('hex'),
  afterSha256:createHash('sha256').update(JSON.stringify(after)).digest('hex'),
  scope:'Only these files, versions and the matching resolution probe remained equal; not complete hermetic/runtime/provider attestation or evidence for older runs.'};
}
async function main(){
 const [mode,a,b,c]=process.argv.slice(2);
 if(mode==='capture'){
  const receipt=await captureRuntime({runId:b,phase:c});
  await writeFile(a,JSON.stringify(receipt,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify({captured:true,runId:b,phase:c,llmVersion:receipt.packages.llm,nodeVersion:receipt.node.version,resolvedModule:receipt.resolutionProbe.resolvedModule,probeModelCalls:0}));
 }else if(mode==='compare'){
  const result=compareRuntime(JSON.parse(await readFile(a,'utf8')),JSON.parse(await readFile(b,'utf8')));
  await writeFile(c,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify(result));
 }else throw Error('ATTESTATION_OPTIONS');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
 main().catch(error=>{process.stderr.write((/^ATTESTATION_[A-Z_]+$/.test(error.message)?error.message:'ATTESTATION_FAILED')+'\n');process.exitCode=1;});
