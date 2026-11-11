import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
export async function verifyFreeze(){
 const freeze=JSON.parse(await readFile(new URL('./freeze.json',import.meta.url),'utf8'));
 for(const[name,hash]of Object.entries(freeze.files)){
  const actual=createHash('sha256').update(await readFile(new URL(name,import.meta.url))).digest('hex');
  if(actual!==hash)throw Error('Frozen file changed: '+name);
 }
 return freeze;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const f=await verifyFreeze();console.log(JSON.stringify({verified:true,files:Object.keys(f.files).length,modelCalls:0,scope:'file hashes only; no product/model started'}));}
