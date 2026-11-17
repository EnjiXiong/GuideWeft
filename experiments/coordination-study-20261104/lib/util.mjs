import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';

export const digest = value => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');
export const readJSON = async path => JSON.parse(await readFile(path,'utf8'));
export async function writeJSON(path,value,{exclusive=false}={}) {
  await mkdir(dirname(path),{recursive:true});
  await writeFile(path,JSON.stringify(value,null,2)+'\n',{flag:exclusive?'wx':'w',mode:0o600});
}
export function requireThat(ok,message) { if(!ok)throw new Error(message); }
export function rng(seed) {
  let x=seed>>>0;
  return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};
}
export function shuffle(values,random) {
  const a=[...values];
  for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
  return a;
}
export function options(args) {
  const out={};
  for(let i=0;i<args.length;i++){
    requireThat(/^--[a-z-]+$/.test(args[i]),'Expected --option');
    const key=args[i].slice(2);requireThat(!Object.hasOwn(out,key),'Duplicate option: '+key);
    out[key]=args[i+1]&&!args[i+1].startsWith('--')?args[++i]:true;
  }
  return out;
}
