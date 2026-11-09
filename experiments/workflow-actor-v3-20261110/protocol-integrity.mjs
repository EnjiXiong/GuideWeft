import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {verifyActorFreeze as verifyPreviousActor} from '../workflow-actor-v2-20261110/protocol-integrity.mjs';
const digest=data=>createHash('sha256').update(data).digest('hex');
export async function verifyActorFreeze() {
 const previous=await verifyPreviousActor();
 const bytes=await readFile(new URL('./freeze-v3.json',import.meta.url)),freeze=JSON.parse(bytes);
 if(freeze.protocol!=='review-progress-v3')throw Error('Wrong actor protocol.');
 if(previous.freezeSha256!==freeze.previousActorFreezeSha256 || previous.originalFreezeSha256!==freeze.originalFreezeSha256)
  throw Error('Prior evaluator freeze changed.');
 for(const [name,hash] of Object.entries(freeze.files)) {
  if(name.includes('/')||name.includes('..'))throw Error('Invalid frozen actor filename.');
  if(digest(await readFile(new URL('./'+name,import.meta.url)))!==hash)throw Error('Actor file changed: '+name);
 }
 return {protocol:freeze.protocol,freezeSha256:digest(bytes),originalFreezeSha256:previous.originalFreezeSha256,
  previousActorFreezeSha256:previous.freezeSha256};
}
