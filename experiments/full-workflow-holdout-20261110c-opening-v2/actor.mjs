import {grade} from './score.mjs';
import {createReviewProgress} from '../full-workflow-holdout-20261110c/review-progress.mjs';
import {bindReviewItems,makeReviewObservation} from '../full-workflow-holdout-20261110c/review-observer.mjs';
// Generic v3 extraction, augmented only with independently visible dropdown state.
export function makeActorObservation(readPage){
 const base=makeReviewObservation(readPage);
 return Function('return function observeActor(args={}){const paired=('+base.toString()+')(args);if(paired.review?.ready){paired.review.snapshot.nativeStateKey=JSON.stringify([paired.review.snapshot.nativeStateKey,paired.view.dropdownOpen,paired.view.options]);}return paired;}')();
}
export const nativeKey=view=>JSON.stringify([view.shellUrl,view.frameUrl,view.view,Object.entries(view.values||{}).sort(([a],[b])=>a.localeCompare(b)),view.customText,view.menuOpen,view.dropdownOpen,view.options]);
export function createActor(){
 const tracker=createReviewProgress();let pending=null;
 function evaluate(row,view,events,server,observation){
  if(pending){tracker.cancel(pending);pending=null;}
  const originalScore=grade(row,view,events,server);
  if(observation?.ready&&!observation.issue)tracker.observe(observation.snapshot);
  if(!originalScore.pass||originalScore.terminal||originalScore.action?.kind!=='read')return {score:originalScore,originalScore,reading:null};
  let proposed=row.step?.reviewItems,proposalSource='current-review-items';
  if(!Array.isArray(proposed)||!proposed.length){
   proposalSource='literal-current-instruction-and-visible-text';
   const scoped=new Set(observation?.scopeObjectKeys||[]);
   proposed=(observation?.snapshot?.objects||[]).filter(o=>scoped.has(o.objectKey)).map(o=>{
    const text=o.observedText,colon=text.search(/[：:]/),quote=(colon>=0?text.slice(colon+1):text).trim();
    return quote&&String(row.instruction||'').includes(quote)?{quote}:null;
   }).filter(Boolean);
  }
  const bound=bindReviewItems(observation,proposed),plan=bound.ok?tracker.prepare(observation.snapshot,bound.items):{allowed:false,reason:bound.reason};
  const reading={...Object.fromEntries(Object.entries(plan).filter(([k])=>k!=='token')),proposalSource};
  if(!plan.allowed)return {score:{pass:false,code:plan.reason==='no-new-review-evidence'?'repeated-reading':'unsupported-reading',reason:'content-review: '+plan.reason},originalScore,reading};
  pending=plan.token;return {score:originalScore,originalScore,reading,token:plan.token};
 }
 function confirm(evaluation,fresh,outcome){
  if(!evaluation.token)return {committed:false,reason:'not-a-reading-action'};
  if(pending===evaluation.token)pending=null;
  if(!fresh?.ready||fresh.issue){tracker.cancel(evaluation.token);return {committed:false,reason:'fresh-observation-unavailable'};}
  return tracker.confirm(evaluation.token,fresh.snapshot,outcome);
 }
 return {evaluate,confirm,cancel:e=>{if(e?.token){tracker.cancel(e.token);if(pending===e.token)pending=null;}}};
}
