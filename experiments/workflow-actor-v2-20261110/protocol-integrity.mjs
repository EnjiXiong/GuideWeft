import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const digest=data=>createHash('sha256').update(data).digest('hex');
export async function verifyActorFreeze() {
 const bytes=await readFile(new URL('./freeze-v2.json',import.meta.url));
 const freeze=JSON.parse(bytes);
 if(freeze.protocol!=='review-progress-v2')throw Error('Wrong actor protocol.');
 const baseline=await readFile(new URL('../full-workflow-holdout-20261110/freeze.json',import.meta.url));
 if(digest(baseline)!==freeze.originalFreezeSha256)throw Error('Original freeze changed.');
 for(const [name,hash] of Object.entries(JSON.parse(baseline).files)) {
  if(digest(await readFile(new URL('../full-workflow-holdout-20261110/'+name,import.meta.url)))!==hash)
   throw Error('Original evaluator changed: '+name);
 }
 for(const [name,hash] of Object.entries(freeze.files)) {
  if(name.includes('/')||name.includes('..'))throw Error('Invalid frozen actor filename.');
  if(digest(await readFile(new URL('./'+name,import.meta.url)))!==hash)throw Error('Actor file changed: '+name);
 }
 return {protocol:freeze.protocol,freezeSha256:digest(bytes),originalFreezeSha256:freeze.originalFreezeSha256};
}
