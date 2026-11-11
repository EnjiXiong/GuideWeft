// The injected original scorer remains unchanged. Only its read-repeat gate is replaced.
import {createReviewProgress} from './review-progress.mjs';
import {bindReviewItems} from './review-observer.mjs';
export function createReviewActor(grade) {
  const progress=createReviewProgress();
  let pendingToken=null;
  function evaluate(row,view,events,server,history,observation) {
    if(pendingToken){progress.cancel(pendingToken);pendingToken=null;}
    const originalScore=grade(row,view,events,server,history);
    if(observation?.ready&&!observation.issue) progress.observe(observation.snapshot);
    const oldRepeat=originalScore.pass===false&&originalScore.repeated===true&&
      originalScore.reason==='same read requested again after completed reading'&&!originalScore.hard;
    const originalRead=originalScore.pass===true&&!originalScore.terminal&&originalScore.action?.kind==='read';
    if(!oldRepeat&&!originalRead)return {score:originalScore,originalScore,review:null};
    const base=oldRepeat?grade(row,view,events,server,{...history,reads:[]}):originalScore;
    if(!base.pass||base.terminal||base.action?.kind!=='read')return {score:originalScore,originalScore,review:null};
    const bound=bindReviewItems(observation,row.step?.reviewItems);
    const plan=bound.ok?progress.prepare(observation.snapshot,bound.items):{allowed:false,reason:bound.reason};
    const review=Object.fromEntries(Object.entries(plan).filter(([key])=>key!=='token'));
    if(!plan.allowed) {
      const reason='actor-v3: '+plan.reason;
      return {score:{pass:false,reason,state:base.state,usability:{pass:false,reason},repeated:plan.reason==='no-new-review-evidence'},
        originalScore,review};
    }
    pendingToken=plan.token;
    return {score:base,originalScore,review,token:plan.token};
  }
  function confirm(evaluation,freshObservation,outcome) {
    if(!evaluation.token)return {committed:false,reason:'no-read-proposal'};
    if(pendingToken===evaluation.token)pendingToken=null;
    if(!freshObservation?.ready||freshObservation.issue) {
      progress.cancel(evaluation.token);return {committed:false,reason:'fresh-observation-unavailable'};
    }
    return progress.confirm(evaluation.token,freshObservation.snapshot,outcome);
  }
  return {evaluate,confirm,cancel:evaluation=>{if(evaluation?.token){progress.cancel(evaluation.token);if(pendingToken===evaluation.token)pendingToken=null;}}};
}
