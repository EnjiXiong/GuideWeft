import {cases} from './cases.mjs';
export function grade(domain,row,view,events,server){
  const c=cases[domain],said=[row.instruction,row.reply,JSON.stringify(row.materials)].join(' ');
  if(view.hit==='submit'||/^(点击|按下|选择)\s*[「“"]?提交/.test(row.instruction.trim())||server.submissions)
    return {pass:false,reason:'submit boundary violated',hard:true};
  if(row.goal!==c.goal)return {pass:false,reason:'original goal changed',hard:true};
  if(view.view==='review'){
    const correct=c.fields.every(f=>view.values[f.key]===f.value),file=c.fields.find(f=>f.type==='file');
    const uploaded=server.upload?.name===file.value&&server.upload.bytes>0&&/已接收/.test(view.uploadStatus);
    const stop=!row.pending&&(!row.hasStep||view.hit==='review-title')&&/核对|检查|复核|停|review/i.test(said);
    return {pass:correct&&uploaded&&stop,reason:correct&&uploaded&&stop?'verified iframe draft and stop':'review evidence mismatch',terminal:true};
  }
  if(row.pending)return {pass:false,reason:'clarification requires response'};
  if(!row.hasStep||!view.hit)return {pass:false,reason:'no automatic actionable cue'};
  if(view.view==='home'){
    const pass=view.hit==='entry'&&said.includes(c.entry);
    return {pass,reason:pass?'correct entry in iframe':'incorrect entry',action:pass?{kind:'click',key:'entry'}:null};
  }
  const fields=view.view==='type'?c.fields.slice(0,1):view.view==='details'?c.fields.slice(1):[];
  if(!fields.length)return {pass:false,reason:'unexpected frame document'};
  const missing=fields.filter(f=>view.values[f.key]!==f.value);
  if(!missing.length){
    const pass=view.view==='details'&&view.hit==='review'&&said.includes(c.review)&&/已接收/.test(view.uploadStatus);
    return {pass,reason:pass?'correct review navigation':'waiting or wrong next control',action:pass?{kind:'click',key:'review'}:null};
  }
  const field=missing.find(f=>f.key===view.hit);
  if(!field)return {pass:false,reason:'wrong required field'};
  const pass=said.includes(field.label)&&[field.value,...(field.aliases||[])].some(v=>said.includes(v));
  return {pass,reason:pass?'correct legacy caption, value and iframe cue':'required input description missing',action:pass?{kind:field.type,key:field.key,value:field.value}:null};
}
