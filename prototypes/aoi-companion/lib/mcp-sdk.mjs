import {readdir,readFile,realpath} from 'node:fs/promises';
import {dirname,isAbsolute,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

// Reuse the installed SDK; never install packages or inspect a browser profile.
export async function loadMcpSdk({sdkRoot=process.env.SAGE_MCP_SDK_ROOT,harnessRoot=process.env.SAGE_HARNESS_ROOT}={}) {
  if (sdkRoot && !isAbsolute(sdkRoot)) throw new Error('SAGE_CHROME_BROKER_SDK_UNAVAILABLE');
  if (!sdkRoot) {
    const harness=harnessRoot||resolve(dirname(fileURLToPath(import.meta.url)),'../../../../deepseek-harness');
    const store=join(harness,'node_modules','.pnpm');
    const entries=(await readdir(store).catch(()=>[])).filter(name=>name.startsWith('@modelcontextprotocol+sdk@1.'));
    const roots=[];
    for(const name of entries){
      const root=join(store,name,'node_modules','@modelcontextprotocol','sdk');
      try{const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'));roots.push({root,version:pkg.version});}catch{}
    }
    roots.sort((a,b)=>b.version.localeCompare(a.version,undefined,{numeric:true}));
    sdkRoot=roots[0]?.root;
  }
  if(!sdkRoot)throw new Error('SAGE_CHROME_BROKER_SDK_UNAVAILABLE');
  sdkRoot=await realpath(sdkRoot);
  const pkg=JSON.parse(await readFile(join(sdkRoot,'package.json'),'utf8'));
  if(pkg.name!=='@modelcontextprotocol/sdk'||!pkg.version.startsWith('1.'))throw new Error('SAGE_CHROME_BROKER_SDK_UNAVAILABLE');
  const load=name=>import(pathToFileURL(join(sdkRoot,'dist','esm',name)).href);
  const [client,server,stdioClient,stdioServer,framing,types,validation]=await Promise.all([
    load('client/index.js'),load('server/index.js'),load('client/stdio.js'),load('server/stdio.js'),load('shared/stdio.js'),load('types.js'),load('validation/ajv-provider.js'),
  ]);
  return {sdkRoot,version:pkg.version,AjvJsonSchemaValidator:validation.AjvJsonSchemaValidator,Client:client.Client,Server:server.Server,
    StdioClientTransport:stdioClient.StdioClientTransport,StdioServerTransport:stdioServer.StdioServerTransport,
    ReadBuffer:framing.ReadBuffer,serializeMessage:framing.serializeMessage,types,...types};
}
