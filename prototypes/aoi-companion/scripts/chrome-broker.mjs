#!/usr/bin/env node
import {readFile} from 'node:fs/promises';
import {isAbsolute} from 'node:path';
import {loadMcpSdk} from '../lib/mcp-sdk.mjs';
import {chromeAttachArgs} from '../lib/chrome-attachment.mjs';
import {startChromeBroker} from '../lib/chrome-broker.mjs';

process.umask(0o077);
const argv=process.argv.slice(2),options={};
for(let i=0;i<argv.length;i+=2){if(!['--socket','--config'].includes(argv[i])||!argv[i+1]||options[argv[i]])throw new Error('SAGE_CHROME_BROKER_CONFIG');options[argv[i]]=argv[i+1];}
let broker;
try{
  if(!options['--socket']||!options['--config']||!isAbsolute(options['--config']))throw new Error('SAGE_CHROME_BROKER_CONFIG');
  const config=JSON.parse(await readFile(options['--config'],'utf8'));
  const sdk=await loadMcpSdk({sdkRoot:config.mcpSdkRoot});
  broker=await startChromeBroker({socketPath:options['--socket'],sdk,upstream:{command:process.execPath,args:chromeAttachArgs(config),cwd:process.cwd(),env:process.env}});
  process.stderr.write('SAGE_CHROME_BROKER_READY\n');
}catch{process.stderr.write('SAGE_CHROME_BROKER_UNAVAILABLE\n');process.exit(1);}
let stopping=false;
const stop=async()=>{if(stopping)return;stopping=true;await broker.close();};
process.once('SIGTERM',()=>void stop());process.once('SIGINT',()=>void stop());process.once('SIGHUP',()=>void stop());
