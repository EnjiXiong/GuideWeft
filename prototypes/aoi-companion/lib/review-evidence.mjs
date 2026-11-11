import {createHash} from 'node:crypto';
// IDs select exact text already present in the value-free observation. They
// never read DOM values or normalize punctuation, digits, units or whitespace.
const reviewText=text=>String(text||'').normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'');
function concreteQuote(item,entry,selection) {
  if(![entry.label,entry.text].some(text=>text?.includes(item.quote)))return false;
  if(entry.ui?.widget==='record-row')return entry.ui.recordColumns?.some(c=>c.label===item.quote&&c.presence==='present')===true;
  // A native field caption identifies a value to compare. Aggregated heading
  // text can also contain nearby action captions, which are not prepared data.
  if(entry.kind==='form-field')return true;
  const quote=reviewText(item.quote);
  const captions=selection.page.evidence.filter(e=>e.kind!=='form-field').map(e=>reviewText(e.label)).filter(Boolean);
  if(!quote || captions.some(caption=>caption.includes(quote)))return false;
  let content=quote;
  for(const caption of captions.sort((a,b)=>b.length-a.length))content=content.split(caption).join('');
  return !!content;
}

// Retain suspected wrapped values as one exact span. Ambiguous/long spans
// stay unavailable rather than offering a half amount, range, unit or code.
function observedLines(text,captions) {
 const spans=[];let start=0;
 for(const match of text.matchAll(/\n/g)){
  const before=text.slice(start,match.index),after=text.slice(match.index+1).split('\n',1)[0];
  const previous=before.trim(),next=after.trim();
  // Only an explicit next field label, a known caption or a blank boundary
  // starts a new item. Unlabelled wrapped text/code remains one exact span.
  const newLabel=/^[\p{L}][^:\n]{0,79}[:：]/u.test(next);
  const continued=/[,，.．:：/／–—−$€£¥￥-]\s*$/.test(before);
  const boundary=!previous||!next||captions.has(previous)||captions.has(next)||newLabel&&!continued;
  if(!boundary)continue;
  spans.push(text.slice(start,match.index));start=match.index+1;
 }
 spans.push(text.slice(start));return spans;
}
export function reviewFragments(entry,selection,documentKey='') {
 const record=entry.ui?.widget==='record-row',field=entry.kind==='form-field',values=record?(entry.ui.recordColumns||[]).filter(c=>c.presence==='present').map(c=>c.label):field?[entry.label]:[entry.text||''];
 const captions=new Set(selection.page.evidence.filter(e=>e.kind!=='form-field').map(e=>e.label.trim()));
 const candidates=values.flatMap(text=>[...(text.length<=100?[text]:[]),...(field?[]:observedLines(text,captions))])
  .map(text=>text.trim()).filter(text=>text&&text.length<=100);
 const identity=[selection.page.id,documentKey,entry.id,entry.kind,entry.label,entry.text,entry.url,entry.anchor,
  entry.ui?.section,entry.ui?.widget,entry.ui?.naming,entry.ui?.readOnly,entry.ui?.recordRevision];
 return [...new Set(candidates)].filter(quote=>concreteQuote({quote},entry,selection)).slice(0,12).map(text=>({
  id:'rf-'+createHash('sha256').update(JSON.stringify([...identity,text])).digest('hex').slice(0,20),text
 }));
}
export function reviewFragmentEvidence(selection,documentKey) {
 return (selection.page.evidence||[]).map(entry=>{
  const fragments=reviewFragments(entry,selection,documentKey);
  return fragments.length?{...entry,reviewFragments:fragments}:entry;
 });
}

export function concreteReview(item,entry,selection,documentKey) {
 if(item.fragmentId!==undefined&&!reviewFragments(entry,selection,documentKey).some(part=>part.id===item.fragmentId&&part.text===item.quote))return false;
 return concreteQuote(item,entry,selection);
}
