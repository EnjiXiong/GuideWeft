import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const sha=x=>createHash('sha256').update(x).digest('hex');
export async function verifyFreeze(){
 const freeze=JSON.parse(await readFile(new URL('./freeze.json',import.meta.url),'utf8'));
 if(freeze.protocol!=='c-opening-v2'||freeze.baseline.freezeSha256!=='5b9ad1e04c2ecac1efb334c28acd733b2733c10a3bca2d96184794898e315ced')throw Error('Wrong protocol identity');
 const original=await readFile(new URL('../full-workflow-holdout-20261110c/freeze.json',import.meta.url));if(sha(original)!=='5b9ad1e04c2ecac1efb334c28acd733b2733c10a3bca2d96184794898e315ced')throw Error('Baseline freeze changed');
 for(const[n,h]of Object.entries(JSON.parse(original).files))if(sha(await readFile(new URL('../full-workflow-holdout-20261110c/'+n,import.meta.url)))!==h)throw Error('Baseline file changed: '+n);
 for(const[n,h]of Object.entries(freeze.files)){if(n.includes('/')||n.includes('..'))throw Error('Invalid frozen path');if(sha(await readFile(new URL(n,import.meta.url)))!==h)throw Error('Selected file changed: '+n);}
 if(sha(await readFile(new URL('./open-instruction.mjs',import.meta.url)))!=='22928a4b056234f6689ac00120dc441e39879f4717c78c02ccfa5a9e7d4c0d0f')throw Error('Helper changed');
 if(sha(await readFile(new URL('../holdout-bc-opening-recipe-20261110/recipe.mjs',import.meta.url)))!=='dc03fa82ce9b91b14f94388cf2f07c47dbc342fce6bbc6bfe2531fc6c9dda592')throw Error('Mechanical recipe changed');
 return freeze;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const f=await verifyFreeze();console.log(JSON.stringify({verified:true,protocol:f.protocol,files:Object.keys(f.files).length,baselineFiles:f.baseline.pinnedFiles,modelCalls:0,scope:'file integrity only'}));}
