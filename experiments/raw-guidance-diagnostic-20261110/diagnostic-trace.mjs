import {AsyncLocalStorage} from 'node:async_hooks';
import {randomUUID} from 'node:crypto';
import {readFileSync,mkdirSync,chmodSync,openSync,writeSync,constants,realpathSync} from 'node:fs';
import {resolve,dirname,basename,sep} from 'node:path';
const sessions=new AsyncLocalStorage();let fd=null;
const base='/home/enjixiong/academics/AIAA3800-sage/runtime';
const traceRoot=base+'/raw-guidance-diagnostic-20261110';
export function enableDiagnosticTrace(){
 if(process.env.SAGE_SYNTHETIC_GUIDANCE_DIAGNOSTIC!=='0244-isolated-only')throw Error('Diagnostic build requires explicit isolated synthetic mode.');
 const config=JSON.parse(readFileSync(process.env.SAGE_CHROME_CONFIG||'', 'utf8'));
 const work=base+'/continuation-0210-20261109';
 const cli='/home/enjixiong/academics/AIAA3800-sage/deepseek-harness/packages/experimental/browser-use-chrome-devtools-mcp/node_modules/chrome-devtools-mcp/build/src/bin/chrome-devtools-mcp.js';
 if(Object.keys(config).some(k=>!['cli','userDataDir'].includes(k))||typeof config.userDataDir!=='string'||config.cli!==cli)
  throw Error('Diagnostic build refuses a shared browser configuration.');
 const profile=resolve(config.userDataDir),parent=dirname(profile);
 if(profile!==config.userDataDir||dirname(parent)!==work||!basename(parent).startsWith('browser.')||basename(profile)!=='profile'||
   realpathSync(profile)!==profile||realpathSync(parent)!==parent||realpathSync(config.cli)!==realpathSync(cli))
  throw Error('Diagnostic build refuses a shared browser configuration.');
 const file=resolve(process.env.SAGE_SYNTHETIC_GUIDANCE_TRACE_FILE||'');
 if(!file.startsWith(traceRoot+sep)||!file.endsWith('.jsonl'))throw Error('Diagnostic trace path is outside the isolated receipt directory.');
 mkdirSync(dirname(file),{recursive:true,mode:0o700});chmodSync(dirname(file),0o700);
 if(realpathSync(dirname(file))!==dirname(file))throw Error('Diagnostic trace directory must not be a symlink.');
 fd=openSync(file,constants.O_WRONLY|constants.O_APPEND|constants.O_CREAT|constants.O_NOFOLLOW,0o600);chmodSync(file,0o600);
}
function syntheticPage(getBrowser){try{const url=new URL(getBrowser()?.url);return ['http:','https:'].includes(url.protocol)&&['127.0.0.1','localhost','[::1]'].includes(url.hostname);}catch{return false;}}
export function diagnosticEvent(event,data){
 const scope=sessions.getStore();if(!scope||fd===null||!syntheticPage(scope.getBrowser))return;
 // Log failures never modify guidance control flow. Credentials, provider call
 // config and host stream records are intentionally outside this payload.
 try{writeSync(fd,JSON.stringify({diagnosticOnly:true,baseline:'51542c721c2b7fd78f93c909e55845a2b381614d',at:new Date().toISOString(),call:scope.id,sequence:scope.sequence++,event,...data})+'\n');}catch{}
}
export async function diagnosticGuidance(getBrowser,context,work){
 if(!syntheticPage(getBrowser))throw Error('Diagnostic build only supports a loopback synthetic page.');
 return sessions.run({id:randomUUID(),sequence:0,getBrowser},async()=>{
  diagnosticEvent('guidance-start',{context});
  try{const result=await work();diagnosticEvent('guidance-return',{guidance:result.guidance,text:result.text});return result;}
  catch(error){diagnosticEvent('guidance-error',{error:{name:error.name,code:error.code,status:error.status}});throw error;}
 });
}
