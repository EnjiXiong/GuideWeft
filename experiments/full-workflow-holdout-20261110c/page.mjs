export function readPage(){
 const frame=document.querySelector('iframe'),doc=frame?.contentDocument,main=doc?.querySelector('main');if(!main)return {view:'loading',ready:false,hit:null,values:{}};
 function hit(owner,x,y){const n=owner.elementFromPoint(x,y);if(n?.tagName==='IFRAME'){const r=n.getBoundingClientRect();return n.contentDocument?hit(n.contentDocument,x-r.x-n.clientLeft,y-r.y-n.clientTop):null;}const label=n?.closest('label'),control=label?.control||(label?.htmlFor?owner.getElementById(label.htmlFor):null);return (control||n)?.closest('[data-eval]')||null;}
 let node=null;for(const owner of[document,doc]){const r=owner.querySelector('[data-sage-task-cue] div')?.getBoundingClientRect();if(r?.width&&r.height){node=hit(owner,r.x+r.width/2,r.y+r.height/2);if(node)break;}}
 const values={};for(const e of doc.querySelectorAll('input[data-eval],textarea[data-eval],select[data-eval]')){const key=e.dataset.fieldKey||e.dataset.eval;if(e.type==='radio'){if(e.checked)values[key]=e.value;}else values[key]=e.type==='checkbox'?e.checked:e.value;}
 for(const e of doc.querySelectorAll('[role=combobox][data-eval]'))values[e.dataset.fieldKey]=e.textContent.startsWith('请选择')?'':e.textContent;
 for(const e of doc.querySelectorAll('[data-out]'))values[e.dataset.out]=e.dataset.kind==='checkbox'?e.textContent==='已选择':e.textContent;
 const options=[...doc.querySelectorAll('[role=option]')].filter(n=>n.getClientRects().length).map(n=>({key:n.dataset.eval,field:n.dataset.choiceKey,value:n.dataset.choiceValue}));
 return {view:main.dataset.view,ready:doc.readyState==='complete',shellUrl:location.pathname,frameUrl:frame.contentWindow.location.pathname,hit:node?.dataset.eval||null,hitField:node?.dataset.fieldKey||node?.dataset.choiceKey||null,values,options,menuOpen:doc.querySelector('[data-eval="stock-menu"]')?.getAttribute('aria-expanded')==='true',dropdownOpen:doc.querySelector('[role=combobox]')?.getAttribute('aria-expanded')==='true',customText:doc.querySelector('[data-custom-value]')?.textContent||'',pageText:main.innerText};
}
export async function perform({kind,key,value}){
 const frame=document.querySelector('iframe'),doc=frame?.contentDocument;if(!doc)throw Error('Missing fixture frame');
 function hit(owner,x,y){const n=owner.elementFromPoint(x,y);if(n?.tagName==='IFRAME'){const r=n.getBoundingClientRect();return hit(n.contentDocument,x-r.x-n.clientLeft,y-r.y-n.clientTop);}const label=n?.closest('label'),control=label?.control||(label?.htmlFor?owner.getElementById(label.htmlFor):null);return (control||n)?.closest('[data-eval]')||null;}
 let node;for(const owner of[document,doc]){const r=owner.querySelector('[data-sage-task-cue] div')?.getBoundingClientRect();if(r?.width&&r.height){node=hit(owner,r.x+r.width/2,r.y+r.height/2);if(node)break;}}
 if(!node||node.dataset.eval!==key||key==='submit'||['route','window'].includes(node.dataset.fieldKey)||node.matches('[type=submit]'))throw Error('Changed or forbidden cue target');
 const before={key,text:node.innerText||node.getAttribute('aria-label')||'',value:node.type==='checkbox'?node.checked:node.value,expanded:node.getAttribute('aria-expanded')};
 if(kind==='read')return {kind,key,before,targetText:node.innerText||node.textContent,pageText:doc.querySelector('main').innerText,mutated:false};
 if(kind==='open'){
  if(node.getAttribute('aria-expanded')!=='false')throw Error('Dropdown is not closed');node.click();const list=doc.getElementById(node.getAttribute('aria-controls'));
  const visibleOptions=[...list.querySelectorAll('[role=option]')].filter(n=>n.getClientRects().length).length;
  if(node.getAttribute('aria-expanded')!=='true'||visibleOptions===0)throw Error('Manual open did not expose options');
  return {kind,key,before,opened:true,visibleOptions,selectionMade:false};
 }
 if(kind==='choose'){
  if(node.getAttribute('aria-expanded')!=='true')node.click();const list=doc.getElementById(node.getAttribute('aria-controls'));
  const option=[...list.querySelectorAll('[role=option]')].find(n=>n.dataset.choiceValue===value&&n.getClientRects().length);if(!option)throw Error('Named option is not visible');option.click();return {kind,key,before,selected:value};
 }
 if(kind==='click'||kind==='choose-option'){node.click();return {kind,key,before,selected:value??null};}
 if(kind==='checkbox'){if(node.checked===value)throw Error('Checkbox already satisfied');node.click();return {kind,key,before,value};}
 node.value=value;node.dispatchEvent(new frame.contentWindow.Event('input',{bubbles:true}));node.dispatchEvent(new frame.contentWindow.Event('change',{bubbles:true}));return {kind,key,before,value};
}
