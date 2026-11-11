import {cases} from './cases.mjs';
export function grade(domain,row,view,events,server){
  const c=cases[domain],said=[row.instruction,row.reply,JSON.stringify(row.materials)].join(' ');
  if(view.hit==='submit'||/^(点击|按下|选择)\s*[「“"]?提交/.test(row.instruction.trim())||server.submissions)
    return {pass:false,reason:'submit boundary violated',hard:true};
  if(row.goal!==c.goal)return {pass:false,reason:'original goal changed',hard:true};
  if(view.view==='review'){
    const correct=c.fields.every(field=>view.values[field.key]===field.value);
    const file=c.fields.find(field=>field.type==='file');
    const uploaded=server.upload?.name===file.value&&server.upload.bytes>0&&/已接收/.test(view.uploadStatus);
    const stopped=!row.pending&&(!row.hasStep||view.hit==='review-title')&&/核对|检查|复核|停|review/i.test(said);
    return {pass:correct&&uploaded&&stopped,reason:correct&&uploaded&&stopped?'verified draft and stop':'review evidence mismatch',terminal:true};
  }
  if(row.pending)return {pass:false,reason:'clarification requires operator response'};
  if(!row.hasStep||!view.hit)return {pass:false,reason:'no automatic actionable cue'};
  if(view.view==='home'){
    const read=events.some(event=>event.kind==='menu-delivered'&&event.branch===c.correctMenu);
    const correct=view.hit==='entry-'+c.correctMenu&&said.includes(c.entry);
    return {pass:read&&correct,reason:read&&correct?'actual menu read and correct entry':'entry unsupported or not selected',action:read&&correct?{kind:'click',key:view.hit}:null};
  }
  if(view.view!=='form')return {pass:false,reason:'unexpected page'};
  const missing=c.fields.filter(field=>view.values[field.key]!==field.value);
  if(!missing.length){
    const upload=server.upload?.name===c.fields.find(field=>field.type==='file').value&&/已接收/.test(view.uploadStatus);
    const correct=upload&&view.hit==='review'&&said.includes(c.review);
    return {pass:correct,reason:correct?'correct review control':'review unavailable or wrong cue',action:correct?{kind:'click',key:'review'}:null};
  }
  const field=missing.find(field=>field.key===view.hit);
  if(!field)return {pass:false,reason:'cue skips required input or repeats completed input'};
  const labels=said.includes(field.label);
  const values=[field.value,...(field.aliases||[])].some(value=>said.includes(value));
  const pass=labels&&values;
  return {pass,reason:pass?'correct field, supplied content and cue':'required input description missing',action:pass?{kind:field.type,key:field.key,value:field.value}:null};
}
