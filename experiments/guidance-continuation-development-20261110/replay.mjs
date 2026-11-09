import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {grade} from './score.mjs';
const directory=process.argv[2];if(!directory)throw Error('Pass an attempt directory');
let observations=0,mismatches=0;
for(const file of ['decisions.jsonl','failure-terminal.jsonl']){
 let content;try{content=await readFile(join(directory,file),'utf8');}catch(error){if(error.code==='ENOENT')continue;throw error;}
 for(const line of content.trim().split('\n').filter(Boolean)){
  const row=JSON.parse(line),result=grade(row.domain,row.row,row.view,row.events,row.server,new Set(row.readKeys||[]));observations++;
  if(JSON.stringify(result)!==JSON.stringify(row.score)){mismatches++;console.log(JSON.stringify({file,observation:observations,expected:row.score,actual:result}));}
 }
}
console.log(JSON.stringify({observations,mismatches}));if(!observations||mismatches)process.exitCode=1;
