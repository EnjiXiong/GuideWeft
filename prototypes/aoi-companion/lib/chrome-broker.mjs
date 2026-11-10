import net from 'node:net';
import {mkdir,lstat,chmod,unlink,realpath,open,readFile} from 'node:fs/promises';
import {dirname,isAbsolute,resolve} from 'node:path';
import {UnixMcpTransport} from './unix-mcp-transport.mjs';

export function brokerSocketPath(value) {
  if(typeof value!=='string'||!isAbsolute(value)||value==='/'||/[\0\r\n\\]/.test(value)||value.endsWith('/')||Buffer.byteLength(value)>103)
    throw new Error('SAGE_CHROME_BROKER_INVALID_SOCKET');
  return resolve(value);
}
async function privateDirectory(path) {
  await mkdir(path,{recursive:true,mode:0o700});
  const info=await lstat(path);
  if(!info.isDirectory()||info.isSymbolicLink()||info.uid!==process.getuid()||(info.mode&0o077)!==0||await realpath(path)!==resolve(path))
    throw new Error('SAGE_CHROME_BROKER_INSECURE_DIRECTORY');
}

async function startupLock(path) {
  for(let attempt=0;attempt<2;attempt++){
    try{
      const file=await open(path,'wx',0o600);await file.writeFile(JSON.stringify({pid:process.pid}));
      const owned=await file.stat();await file.close();
      return async()=>{try{const now=await lstat(path);if(now.ino===owned.ino&&now.dev===owned.dev)await unlink(path);}catch(error){if(error.code!=='ENOENT')throw error;}};
    }catch(error){
      if(error.code!=='EEXIST')throw error;
      const info=await lstat(path);
      if(!info.isFile()||info.isSymbolicLink()||info.uid!==process.getuid()||(info.mode&0o077)||info.size>1024)throw new Error('SAGE_CHROME_BROKER_INSECURE_DIRECTORY');
      let owner;try{owner=JSON.parse(await readFile(path,'utf8')).pid;}catch{throw new Error('SAGE_CHROME_BROKER_SOCKET_EXISTS');}
      if(!Number.isSafeInteger(owner)||owner<1)throw new Error('SAGE_CHROME_BROKER_SOCKET_EXISTS');
      try{process.kill(owner,0);throw new Error('SAGE_CHROME_BROKER_SOCKET_EXISTS');}catch(dead){if(dead.code!=='ESRCH')throw dead;}
      const now=await lstat(path);if(now.ino!==info.ino||now.dev!==info.dev)throw new Error('SAGE_CHROME_BROKER_SOCKET_EXISTS');
      await unlink(path);
    }
  }
  throw new Error('SAGE_CHROME_BROKER_SOCKET_EXISTS');
}
async function removeStaleSocket(path) {
  let info;try{info=await lstat(path);}catch(error){if(error.code==='ENOENT')return;throw error;}
  if(!info.isSocket()||info.isSymbolicLink()||info.uid!==process.getuid()||(info.mode&0o077))throw new Error('SAGE_CHROME_BROKER_SOCKET_EXISTS');
  const stale=await new Promise(resolve=>{
    const socket=net.createConnection({path});let done=false;
    const finish=value=>{if(done)return;done=true;clearTimeout(timer);socket.destroy();resolve(value);};
    const timer=setTimeout(()=>finish(false),500);
    socket.once('connect',()=>finish(false));socket.once('error',error=>finish(error.code==='ECONNREFUSED'));
  });
  if(!stale)throw new Error('SAGE_CHROME_BROKER_SOCKET_EXISTS');
  const now=await lstat(path);if(now.ino!==info.ino||now.dev!==info.dev||!now.isSocket())throw new Error('SAGE_CHROME_BROKER_SOCKET_EXISTS');
  await unlink(path);
}

// One long-lived SDK client owns the official stdio MCP server. Each downstream
// gets a separate SDK server/ID namespace; no initialize or tool call is replayed.
export async function startChromeBroker({socketPath,sdk,upstream,callTimeoutMs=45000,startupTimeoutMs=10000}) {
  socketPath=brokerSocketPath(socketPath);await privateDirectory(dirname(socketPath));
  const unlock=await startupLock(socketPath+'.lock');
  try{await removeStaleSocket(socketPath);}catch(error){await unlock();throw error;}
  const {Client,Server,StdioClientTransport,ListToolsRequestSchema,CallToolRequestSchema,McpError,ErrorCode}=sdk;
  const fault=code=>new McpError(ErrorCode.InternalError,code);
  let client,transport,opening,catalog,lease=null,queue=Promise.resolve(),closing=false,failed=false,uncertain=false,ownedSocket;
  const peers=new Set(),validators=new Map(),schemaValidator=new sdk.AjvJsonSchemaValidator();let connects=0,calls=0;
  async function ensureUpstream() {
    if(closing||failed)throw fault('SAGE_CHROME_BROKER_UPSTREAM_UNAVAILABLE');
    if(opening)return opening;
    opening=(async()=>{
      connects++;
      client=new Client({name:'sage-chrome-connection-broker',version:'1'},{capabilities:{}});
      client.onclose=()=>{failed=true;};
      transport=new StdioClientTransport({...upstream,stderr:'pipe'});
      // Provider stderr can contain private page or configuration data. Never relay it.
      transport.stderr?.resume();
      try{await client.connect(transport,{timeout:startupTimeoutMs});catalog=await client.listTools({}, {timeout:startupTimeoutMs});
        for(const tool of catalog.tools)validators.set(tool.name,schemaValidator.getValidator(tool.inputSchema));}
      catch{failed=true;throw fault('SAGE_CHROME_BROKER_UPSTREAM_UNAVAILABLE');}
      return client;
    })();
    return opening;
  }
  function release(owner) {if(!owner.connected&&owner.pending===0&&lease===owner)lease=null;}
  function accept(socket) {
    socket.pause();
    const denied=closing||lease!==null;
    const owner={connected:true,pending:0};
    if(!denied)lease=owner;
    const peer=new Server({name:'sage-chrome-connection-broker',version:'1'},{capabilities:{tools:{}}});
    peers.add(peer);
    peer.onerror=()=>{};
    peer.onclose=()=>{owner.connected=false;peers.delete(peer);release(owner);};
    peer.setRequestHandler(ListToolsRequestSchema,async()=>{
      if(denied)throw fault('SAGE_CHROME_BROKER_BUSY');
      await ensureUpstream();return catalog;
    });
    peer.setRequestHandler(CallToolRequestSchema,async(request,extra)=>{
      if(denied)throw fault('SAGE_CHROME_BROKER_BUSY');
      owner.pending++;
      const work=queue.then(async()=>{
        if(!owner.connected||extra.signal.aborted)throw fault('SAGE_CHROME_BROKER_CANCELLED');
        await ensureUpstream();
        if(!owner.connected||extra.signal.aborted)throw fault('SAGE_CHROME_BROKER_CANCELLED');
        const tool=catalog.tools.find(tool=>tool.name===request.params.name);
        if(!tool)throw new McpError(ErrorCode.InvalidParams,'Unknown tool');
        // Reject malformed calls before entering the browser provider. A local
        // schema error has no uncertain write outcome and must not freeze peers.
        if(!validators.get(tool.name)?.(request.params.arguments??{}).valid)
          throw new McpError(ErrorCode.InvalidParams,'SAGE_CHROME_BROKER_INVALID_ARGUMENTS');
        const readOnly=tool.annotations?.readOnlyHint===true;
        if(uncertain&&!readOnly)throw fault('SAGE_CHROME_BROKER_UNCERTAIN');
        calls++;
        try{
          // Do not pass the downstream abort signal: SDK abort rejects immediately
          // without proving a dispatched browser operation has ended. Drain it.
          const result=await client.callTool(request.params,undefined,{timeout:callTimeoutMs});
          if(result.isError&&!readOnly){uncertain=true;return {...result,content:[{type:'text',text:'SAGE_CHROME_BROKER_UNCERTAIN'}]};}
          return result;
        }catch{
          if(!readOnly)uncertain=true;
          throw fault(!readOnly?'SAGE_CHROME_BROKER_UNCERTAIN':'SAGE_CHROME_BROKER_UPSTREAM_UNAVAILABLE');
        }
      });
      queue=work.catch(()=>{});
      try{return await work;}finally{owner.pending--;release(owner);}
    });
    peer.connect(new UnixMcpTransport(socket,sdk)).catch(()=>{socket.destroy();owner.connected=false;peers.delete(peer);release(owner);});
  }
  const listener=net.createServer(accept);
  try{
    await new Promise((resolve,reject)=>{listener.once('error',reject);listener.listen(socketPath,resolve);});
    await chmod(socketPath,0o600);ownedSocket=await lstat(socketPath);
  }catch(error){listener.close();await unlock();throw error;}
  return {
    socketPath,
    state:()=>({connectedUpstream:!!catalog&&!failed,connects,calls,activeDownstream:!!lease,pending:lease?.pending||0,uncertain,failed}),
    async close(){
      if(closing)return;closing=true;
      const stopped=new Promise(resolve=>listener.close(resolve));
      await Promise.allSettled([...peers].map(peer=>peer.close()));
      await queue;
      await client?.close().catch(()=>{});await transport?.close().catch(()=>{});await stopped;
      try{const info=await lstat(socketPath);if(info.ino===ownedSocket.ino&&info.dev===ownedSocket.dev)await unlink(socketPath);}catch(error){if(error.code!=='ENOENT')throw error;}
      await unlock();
    },
  };
}
