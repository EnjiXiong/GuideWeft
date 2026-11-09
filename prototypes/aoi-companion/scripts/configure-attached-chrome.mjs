// Run after enabling Chrome remote debugging. No cookies or model keys are read.
import {readFile,writeFile,mkdir,access,chmod} from 'node:fs/promises';
import {homedir} from 'node:os';import {join,dirname,resolve} from 'node:path';
import {validateBrokerSocket} from '../lib/chrome-attachment.mjs';
const source=process.env.SAGE_HARNESS_SOURCE,output=process.env.SAGE_CHROME_CONFIG;
if(!source||!output)throw new Error('Set SAGE_HARNESS_SOURCE and SAGE_CHROME_CONFIG (a private JSON file outside Git).');
const brokerSocket=process.env.SAGE_CHROME_BROKER_SOCKET===undefined?undefined:validateBrokerSocket(process.env.SAGE_CHROME_BROKER_SOCKET);
const marker=process.env.SAGE_CHROME_PORT_FILE||join(process.env.XDG_CONFIG_HOME||join(homedir(),'.config'),'google-chrome','DevToolsActivePort');
const [port,path]=(await readFile(marker,'utf8')).trim().split(/\r?\n/);
if(!/^\d+$/.test(port)||Number(port)<1||Number(port)>65535||!/^\/devtools\/browser\/[\w-]+$/.test(path))throw new Error('Invalid Chrome debugging marker.');
const cli=join(resolve(source),'packages/experimental/browser-use-chrome-devtools-mcp/node_modules/chrome-devtools-mcp/build/src/bin/chrome-devtools-mcp.js');await access(cli);
await mkdir(dirname(resolve(output)),{recursive:true,mode:0o700});
await writeFile(output,JSON.stringify({...(brokerSocket===undefined?{}:{brokerSocket}),userDataDir:dirname(resolve(marker)),endpoint:`ws://127.0.0.1:${port}${path}`,cli})+'\n',{mode:0o600});
await chmod(output,0o600);
console.log(brokerSocket===undefined?'Private Chrome attachment configuration written. Allow the SAGE connection in Chrome when prompted.':'Private Chrome attachment configuration written for the local connection service.');
