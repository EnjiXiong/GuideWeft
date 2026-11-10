const norm=x=>String(x??'').replace(/[\s，,。；;：:“”"'‘’（）()\[\]【】]/g,'').toLowerCase();
const includes=(s,v)=>norm(s).includes(norm(v));
const exactValue=(s,v,type)=>{
 const value=String(v),escaped=value.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
 if(type==="number")return new RegExp("(?<![0-9.])"+escaped+"(?![0-9.])").test(s);
 if(type==="email")return new RegExp("(?<![A-Za-z0-9.!#$%&*+/=?^_`{|}~-])"+escaped+"(?![A-Za-z0-9._-])","i").test(s);
 return includes(s,v);
};
const clearValue=(s,v,type)=>{
 if(!exactValue(s,v,type))return false;
 const raw=String(s),indexMap=[],pieces=[];
 for(let i=0;i<raw.length;i++){const piece=norm(raw[i]);for(const ch of piece){pieces.push(ch);indexMap.push(i);}}
 const normalized=pieces.join(''),target=norm(v);let offset=normalized.indexOf(target);
 while(offset>=0){
  const start=indexMap[offset],end=indexMap[offset+target.length-1]+1;
  const prefix=raw.slice(0,start).split(/[，,。；;！!？?\n]/).at(-1);
  const negative=/(?:不要|别|勿|禁止|不能|无需|不必|不是|不选|do not|don't|not).{0,18}$/i.test(prefix);
  if(!negative&&exactValue(raw.slice(Math.max(0,start-1),Math.min(raw.length,end+1)),v,type))return true;
  offset=normalized.indexOf(target,offset+1);
 }
 return false;
};
export {norm,includes,clearValue};
