import {readFile} from 'node:fs/promises';
export async function configuredKey(path) {
 const values=[...new Set((await readFile(path,'utf8')).match(/sk-[A-Za-z0-9_-]{20,}/g)||[])];
 if(values.length!==1)throw Error('Expected one explicitly configured API credential');
 return values[0];
}
export async function deepseek(key,messages,maxTokens=600) {
 const start=performance.now();
 let response;
 try {
  response=await fetch('https://api.deepseek.com/chat/completions',{method:'POST',
   headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
   body:JSON.stringify({model:'deepseek-v4-flash',messages,temperature:0,thinking:{type:'disabled'},max_tokens:maxTokens,stream:false}),
   signal:AbortSignal.timeout(60000)});
 }catch{throw Object.assign(Error('TRANSPORT_ERROR'),{latencyMs:performance.now()-start});}
 if(!response.ok){await response.arrayBuffer();throw Object.assign(Error('HTTP_'+response.status),{latencyMs:performance.now()-start});}
 let result;try{result=await response.json();}catch{throw Error('INVALID_RESPONSE');}
 const text=result.choices?.[0]?.message?.content;
 if(typeof text!=='string')throw Error('EMPTY_RESPONSE');
 return {text,model:result.model,usage:result.usage||{},finish:result.choices[0].finish_reason,latencyMs:performance.now()-start};
}
