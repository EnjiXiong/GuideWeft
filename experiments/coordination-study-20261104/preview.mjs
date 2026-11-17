import {fileURLToPath} from 'node:url';
import {startPreview} from './lib/preview-server.mjs';
const server=await startPreview(fileURLToPath(new URL('.',import.meta.url)),{port:Number(process.env.SAGE_RESEARCH_PREVIEW_PORT||8789)});
console.log('Software preview only — no real model or participant data.\n'+server.url);
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{await server.close();process.exit(0);});
