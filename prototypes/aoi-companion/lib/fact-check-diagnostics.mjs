// Fixed, value-free schema metadata only. Never retain raw property names or text.
export const FACT_CHECK_ISSUES = Object.freeze({
 json:'syntax', object:'schema', keys:'schema', availability:'schema', reason:'schema',
 candidates:'schema', candidate_shape:'schema', candidate_quote:'schema',
 target:'grounding', source:'grounding', quote:'grounding',
 provided_count:'schema', unexpected_candidates:'schema', existing_target:'grounding'
});
const type = value => value === null ? 'null' : Array.isArray(value) ? 'array' :
 ['string','number','boolean','object','undefined'].includes(typeof value) ? typeof value : 'other';
const kinds = ['stop','length','max_tokens','tool-call','tool_calls','error','aborted'];
export const factCheckFinish = value => kinds.includes(value) ? value : 'other';
const expected = ['availability','targetId','candidates','reason'];
const candidateKeys = ['factId','quote'];
const keyShape = (value,keys) => {
 const object = value && typeof value === 'object' && !Array.isArray(value);
 return {present:keys.map(key=>!!object && Object.hasOwn(value,key)),
  extra:object ? Object.keys(value).filter(key=>!keys.includes(key)).length : 0};
};
export function factCheckShape(raw) {
 let value=raw, parsed=true;
 if(typeof raw==='string')try{value=JSON.parse(raw);}catch{parsed=false;value=undefined;}
 const object=value && typeof value==='object' && !Array.isArray(value) ? value : {};
 return {rawType:type(raw),rawLength:typeof raw==='string'?raw.length:0,parsed,topType:type(value),
  keys:keyShape(value,expected),availabilityValid:['provided','ambiguous','missing','not_factual','review_existing'].includes(object.availability),
  targetType:type(object.targetId),reasonType:type(object.reason),reasonLength:typeof object.reason==='string'?object.reason.length:0,
  candidatesType:type(object.candidates),candidateCount:Array.isArray(object.candidates)?object.candidates.length:0,
  candidates:Array.isArray(object.candidates)?object.candidates.slice(0,3).map(candidate=>({
   type:type(candidate),keys:keyShape(candidate,candidateKeys),factIdType:type(candidate?.factId),
   quoteType:type(candidate?.quote),quoteLength:typeof candidate?.quote==='string'?candidate.quote.length:0
  })):[]};
}
// Metrics re-sanitizes even internal callers: no unlisted string or nested key survives.
export function safeFactCheckReceipt(value) {
 const number=x=>Number.isSafeInteger(x)&&x>=0?x:0;
 const safeType=x=>['null','array','string','number','boolean','object','undefined','other'].includes(x)?x:'other';
 const keys=(x,n)=>({present:Array.from({length:n},(_,i)=>x?.present?.[i]===true),extra:number(x?.extra)});
 const s=value.shape||{};
 return {scope:'host-session',checkId:number(value.checkId),attempt:value.attempt===2?2:1,dispatched:value.dispatched===true,
  outcome:['accepted','rejected','provider_error','cancelled'].includes(value.outcome)?value.outcome:'rejected',
  issue:Object.hasOwn(FACT_CHECK_ISSUES,value.issue)?value.issue:null,
  stage:Object.hasOwn(FACT_CHECK_ISSUES,value.issue)?FACT_CHECK_ISSUES[value.issue]:null,
  finishKind:factCheckFinish(value.finishKind),
  shape:{rawType:safeType(s.rawType),rawLength:number(s.rawLength),parsed:s.parsed===true,topType:safeType(s.topType),
   keys:keys(s.keys,4),availabilityValid:s.availabilityValid===true,targetType:safeType(s.targetType),
   reasonType:safeType(s.reasonType),reasonLength:number(s.reasonLength),
   candidatesType:safeType(s.candidatesType),candidateCount:number(s.candidateCount),
   candidates:Array.isArray(s.candidates)?s.candidates.slice(0,3).map(c=>({
    type:safeType(c?.type),keys:keys(c?.keys,2),factIdType:safeType(c?.factIdType),
    quoteType:safeType(c?.quoteType),quoteLength:number(c?.quoteLength)
   })):[]}};
}
