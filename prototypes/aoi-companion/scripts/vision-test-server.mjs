// Camera-free local integration host. No Harness/model credential is read.
import {writeFile,mkdir,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createController} from '../lib/controller.mjs';
import {createVision} from '../lib/vision.mjs';
import {startServer} from '../lib/server.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));
const controller=createController({automatic:false,guide:async()=>{throw new Error('The camera-free integration server cannot call a model.');}});
const vision=createVision({controller});
const bridge=await startServer({root,controller,vision});
await mkdir(join(root,'.runtime'),{recursive:true});
const marker=join(root,'.runtime','vision-test-private.json');
await writeFile(marker,JSON.stringify({origin:bridge.origin,token:bridge.token}),{mode:0o600});
console.log('Isolated vision bridge ready; marker saved in .runtime/vision-test-private.json.');
let closing=false;
async function stop(){if(closing)return;closing=true;await bridge.close();await rm(marker,{force:true});process.exit(0);}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
