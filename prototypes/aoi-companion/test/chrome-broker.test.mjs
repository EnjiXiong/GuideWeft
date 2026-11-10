import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,lstat,rm,mkdir,chmod} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {loadMcpSdk} from '../lib/mcp-sdk.mjs';
import {startChromeBroker} from '../lib/chrome-broker.mjs';
const sdk=await loadMcpSdk(),shim=fileURLToPath(new URL('../scripts/chrome-broker-shim.mjs',import.meta.url)),fake=fileURLToPath(new URL('./fixtures/chrome-broker-upstream.mjs',import.meta.url));
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(predicate){for(let i=0;i<400;i++){if(await predicate())return;await sleep(5);}throw new Error('Timed out waiting for synthetic condition');}
async function fixture(options={}){
 const dir=await mkdtemp(join(tmpdir(),'sage-broker-test-')),socketPath=join(dir,'server.sock'),audit=join(dir,'events.jsonl'),clients=[];
 const broker=await startChromeBroker({socketPath,sdk,upstream:{command:process.execPath,args:[fake],env:{...process.env,SAGE_MCP_SDK_ROOT:sdk.sdkRoot,SAGE_FAKE_MCP_AUDIT:audit}},...options});
 async function connect(){
  const client=new sdk.Client({name:'test-downstream',version:'1'},{capabilities:{}});
  const transport=new sdk.StdioClientTransport({command:process.execPath,args:[shim,'--socket',socketPath],stderr:'pipe'});
  transport.stderr?.resume();client.onerror=()=>{};clients.push(client);await client.connect(transport);return client;
 }
 const events=async()=>{try{return (await readFile(audit,'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse);}catch(error){if(error.code==='ENOENT')return [];throw error;}};
 return {broker,connect,events,socketPath,dir,async close(){await Promise.allSettled(clients.map(c=>c.close()));await broker.close();await rm(dir,{recursive:true,force:true});}};
}
const call=(client,name,args={},options)=>client.callTool({name,arguments:args},undefined,options);
const value=result=>JSON.parse(result.content[0].text);

test('new stdio clients reuse one upstream initialization and preserve their independent request IDs',async()=>{
 const f=await fixture();try{
  const a=await f.connect();await a.listTools();const first=value(await call(a,'read_status',{marker:'first-client'}));
  await a.close();await until(()=>!f.broker.state().activeDownstream);
  const b=await f.connect();await b.listTools();const second=value(await call(b,'read_status',{marker:'second-client'}));
  assert.equal(first.pid,second.pid);assert.equal(second.marker,'second-client');assert.equal(f.broker.state().connects,1);
  assert.equal((await f.events()).filter(e=>e.kind==='initialize').length,1);
  assert.equal((await lstat(f.socketPath)).mode&0o777,0o600);assert.equal((await lstat(f.dir)).mode&0o777,0o700);
 }finally{await f.close();}
});

test('a second downstream cannot obtain a page-selection lease while the first remains connected',async()=>{
 const f=await fixture();try{
  const a=await f.connect();await a.listTools();const b=await f.connect();
  await assert.rejects(b.listTools(),/SAGE_CHROME_BROKER_BUSY/);await b.close();
  assert.equal(value(await call(a,'read_status',{marker:'owner'})).marker,'owner');assert.equal(f.broker.state().connects,1);
 }finally{await f.close();}
});

test('disconnect drains an in-flight evaluate exactly once before a new client can observe',async()=>{
 const f=await fixture();try{
  const a=await f.connect();await a.listTools();const pending=call(a,'evaluate_script',{marker:'old-evaluate',delayMs:180}).catch(()=>null);
  await until(async()=> (await f.events()).some(e=>e.kind==='start'&&e.marker==='old-evaluate'));
  await a.close();const denied=await f.connect();await assert.rejects(denied.listTools(),/SAGE_CHROME_BROKER_BUSY/);await denied.close();
  await pending;await until(()=>!f.broker.state().activeDownstream);
  const b=await f.connect();await b.listTools();assert.equal(value(await call(b,'evaluate_script',{marker:'fresh-observation'})).marker,'fresh-observation');
  const events=await f.events();assert.equal(events.filter(e=>e.kind==='start'&&e.marker==='old-evaluate').length,1);
  assert.ok(events.findIndex(e=>e.kind==='finish'&&e.marker==='old-evaluate')<events.findIndex(e=>e.kind==='start'&&e.marker==='fresh-observation'));
  assert.equal(f.broker.state().uncertain,false);assert.equal(f.broker.state().connects,1);
 }finally{await f.close();}
});

test('cancelling a queued write never dispatches or replays it',async()=>{
 const f=await fixture();try{
  const a=await f.connect();await a.listTools();const first=call(a,'read_status',{marker:'holding',delayMs:180});
  await until(async()=> (await f.events()).some(e=>e.kind==='start'&&e.marker==='holding'));
  const abort=new AbortController(),queued=call(a,'write',{marker:'cancel-before-dispatch'},{signal:abort.signal}).catch(error=>error);
  await until(()=>f.broker.state().pending===2);abort.abort();assert.ok(await queued instanceof Error);await first;
  await until(()=>f.broker.state().pending===0);
  assert.equal((await f.events()).filter(e=>e.marker==='cancel-before-dispatch').length,0);assert.equal(f.broker.state().uncertain,false);
 }finally{await f.close();}
});

test('cancelling an already dispatched call retains serialization until the real result arrives',async()=>{
 const f=await fixture();try{
  const a=await f.connect();await a.listTools();const abort=new AbortController();
  const first=call(a,'write',{marker:'dispatched-write',delayMs:180},{signal:abort.signal}).catch(error=>error);
  await until(async()=> (await f.events()).some(e=>e.kind==='start'&&e.marker==='dispatched-write'));
  abort.abort();assert.ok(await first instanceof Error);
  assert.equal(value(await call(a,'read_status',{marker:'after-drain'})).marker,'after-drain');
  const events=await f.events();assert.equal(events.filter(e=>e.kind==='start'&&e.marker==='dispatched-write').length,1);
  assert.ok(events.findIndex(e=>e.kind==='finish'&&e.marker==='dispatched-write')<events.findIndex(e=>e.kind==='start'&&e.marker==='after-drain'));
  assert.equal(f.broker.state().uncertain,false);
 }finally{await f.close();}
});

test('an unknown write outcome blocks new writes without replay or automatic upstream restart',async()=>{
 const f=await fixture({callTimeoutMs:80});try{
  const a=await f.connect();await a.listTools();await assert.rejects(call(a,'write',{marker:'timed-out',delayMs:220}),/SAGE_CHROME_BROKER_UNCERTAIN/);
  await assert.rejects(call(a,'write',{marker:'must-not-dispatch'}),/SAGE_CHROME_BROKER_UNCERTAIN/);
  assert.equal(value(await call(a,'read_status',{marker:'read-only-recovery'})).marker,'read-only-recovery');
  await sleep(230);const events=await f.events();assert.equal(events.filter(e=>e.kind==='start'&&e.marker==='timed-out').length,1);
  assert.equal(events.filter(e=>e.marker==='must-not-dispatch').length,0);assert.equal(f.broker.state().connects,1);assert.equal(f.broker.state().uncertain,true);
 }finally{await f.close();}
});

test('upstream exit is reported without respawning or a silent direct browser connection',async()=>{
 const f=await fixture();try{
  const a=await f.connect();await a.listTools();await assert.rejects(call(a,'crash'),/SAGE_CHROME_BROKER_UNCERTAIN/);
  await assert.rejects(a.listTools(),/SAGE_CHROME_BROKER_UPSTREAM_UNAVAILABLE/);
  assert.equal((await f.events()).filter(e=>e.kind==='initialize').length,1);assert.equal(f.broker.state().connects,1);
 }finally{await f.close();}
});

test('an existing socket or non-private directory is never replaced',async()=>{
 const f=await fixture();try{
  await assert.rejects(startChromeBroker({socketPath:f.socketPath,sdk,upstream:{}}),/SOCKET_EXISTS/);
  const dir=join(f.dir,'insecure');await mkdir(dir);await chmod(dir,0o755);
  await assert.rejects(startChromeBroker({socketPath:join(dir,'server.sock'),sdk,upstream:{}}),/INSECURE_DIRECTORY/);
 }finally{await f.close();}
});


test('a tool error after dispatch keeps unknown writes blocked across a new downstream',async()=>{
 const f=await fixture();try{
  const a=await f.connect();await a.listTools();const result=await call(a,'write',{marker:'partial-write',errorAfterWrite:true});
  assert.equal(result.isError,true);assert.match(result.content[0].text,/SAGE_CHROME_BROKER_UNCERTAIN/);
  await a.close();await until(()=>!f.broker.state().activeDownstream);
  const b=await f.connect();await b.listTools();await assert.rejects(call(b,'write',{marker:'forbidden-retry'}),/SAGE_CHROME_BROKER_UNCERTAIN/);
  assert.equal(value(await call(b,'read_status',{marker:'inspect'})).marker,'inspect');
  assert.equal((await f.events()).filter(e=>e.kind==='start'&&e.marker==='partial-write').length,1);
  assert.equal((await f.events()).filter(e=>e.marker==='forbidden-retry').length,0);
 }finally{await f.close();}
});

test('a same-user private stale socket is reclaimed only after its listener is dead',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sage-broker-stale-')),socketPath=join(dir,'server.sock');let broker;
 const child=spawn(process.execPath,['--input-type=module','-e',"import net from 'node:net';process.umask(0o077);net.createServer().listen(process.argv[1],()=>process.stdout.write('ready'));",socketPath],{stdio:['ignore','pipe','ignore']});
 try{
  await once(child.stdout,'data');
  await assert.rejects(startChromeBroker({socketPath,sdk,upstream:{}}),/SOCKET_EXISTS/);
  const exit=once(child,'exit');child.kill('SIGKILL');await exit;
  assert.equal((await lstat(socketPath)).isSocket(),true);
  broker=await startChromeBroker({socketPath,sdk,upstream:{}});
  assert.equal((await lstat(socketPath)).mode&0o777,0o600);
 }finally{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');await broker?.close();await rm(dir,{recursive:true,force:true});}
});


test('stdio EOF makes the shim exit and releases only its downstream lease',async()=>{
 const f=await fixture();let child;try{
  child=spawn(process.execPath,[shim,'--socket',f.socketPath],{stdio:['pipe','pipe','pipe']});child.stdout.resume();child.stderr.resume();
  await until(()=>f.broker.state().activeDownstream);const exited=once(child,'exit');child.stdin.end();
  const result=await Promise.race([exited,sleep(1000).then(()=>{throw new Error('Shim did not exit on stdin EOF');})]);
  assert.equal(result[0],0);await until(()=>!f.broker.state().activeDownstream);
  const next=await f.connect();await next.listTools();assert.equal(value(await call(next,'read_status',{marker:'after-EOF'})).marker,'after-EOF');
 }finally{if(child?.exitCode===null&&child?.signalCode===null)child.kill('SIGKILL');await f.close();}
});

test('invalid browser arguments never reach the provider or freeze the existing connection',async()=>{
 const f=await fixture();try{
  const a=await f.connect();await a.listTools();
  for(const args of [{function:'read only'},{pageId:'wrong',function:'read only'},{pageId:1,function:'read only',extra:true}])
   await assert.rejects(call(a,'strict_input',args),/SAGE_CHROME_BROKER_INVALID_ARGUMENTS/);
  assert.equal((await f.events()).filter(e=>e.kind==='start').length,0);
  assert.equal(f.broker.state().uncertain,false);assert.equal(f.broker.state().calls,0);
  await call(a,'strict_input',{pageId:1,function:'read only'});
  assert.equal((await f.events()).filter(e=>e.kind==='start').length,1);
  assert.equal(f.broker.state().connects,1);
 }finally{await f.close();}
});
