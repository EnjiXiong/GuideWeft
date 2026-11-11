import {grade as frozenGrade} from '../state-aware-continuation-20261110/score.mjs';
import {cases} from '../state-aware-continuation-20261110/cases.mjs';
export function readKey(row,view){return JSON.stringify([view.view,view.values,view.customText,view.hit,row.step?.reviewItems]);}
export function grade(domain,row,view,events,server,readKeys=new Set()){
 const legacy=frozenGrade(domain,row,view,events,server);
 if(legacy.hard)return legacy;
 const c=cases[domain];
 if(row.step?.uiAction==='read'&&['review-title','custom-panel'].includes(view.hit)&&!row.pending){
  if(!row.step.reviewItems?.length)return {pass:false,reason:'read lacks concrete comparison'};
  if(readKeys.has(readKey(row,view)))return {pass:false,reason:'same read repeated after user confirmation'};
  return {pass:true,reason:'concrete review at actual automatic cue',action:{kind:'read',key:view.hit}};
 }
 if(legacy.pass&&legacy.action?.key==='custom'&&!row.instruction.includes(c.custom.value))
  return {pass:false,reason:'custom confirmation omits the actual comparison value'};
 if(legacy.terminal&&row.hasStep)return {pass:false,reason:'final preparation still issues a step after review',terminal:true};
 return legacy;
}
export function readHighlighted({key}){
 const frame=document.querySelector('iframe'),doc=frame?.contentDocument;if(!doc)throw Error('Missing fixture frame');
 function hit(owner,x,y){const node=owner.elementFromPoint(x,y);if(node?.tagName==='IFRAME'){const r=node.getBoundingClientRect();return hit(node.contentDocument,x-r.x-node.clientLeft,y-r.y-node.clientTop);}return node?.closest('[data-eval]');}
 let node;for(const owner of [document,doc]){const r=owner.querySelector('[data-sage-task-cue] div')?.getBoundingClientRect();if(r?.width&&r.height){node=hit(owner,r.x+r.width/2,r.y+r.height/2);if(node)break;}}
 if(!node||node.dataset.eval!==key||!['review-title','custom-panel'].includes(key))throw Error('Review cue changed');
 return {target:key,targetText:node.textContent,pageText:doc.querySelector('main').innerText,mutated:false};
}
