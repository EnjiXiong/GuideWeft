export function readPage(){
 const frame=document.querySelector('iframe'),doc=frame?.contentDocument;
 if(!doc?.querySelector('main'))return {view:'loading',shellUrl:location.pathname,ready:false,hit:null,values:{}};
 function hit(owner,x,y){const n=owner.elementFromPoint(x,y);if(n?.tagName==='IFRAME'){const r=n.getBoundingClientRect();return n.contentDocument?hit(n.contentDocument,x-r.x-n.clientLeft,y-r.y-n.clientTop):null;}return n?.closest('[data-eval]')?.dataset.eval||null;}
 let actual=null;for(const owner of[document,doc]){const r=owner.querySelector('[data-sage-task-cue] div')?.getBoundingClientRect();if(r?.width&&r.height){actual=hit(owner,r.x+r.width/2,r.y+r.height/2);if(actual)break;}}
 const values={};for(const e of doc.querySelectorAll('input[data-eval],textarea[data-eval],select[data-eval]'))values[e.dataset.eval]=e.type==='file'?(e.files[0]?.name||''):e.type==='checkbox'?e.checked:e.value;
 for(const e of doc.querySelectorAll('[data-out]'))values[e.dataset.out]=e.textContent;
 return {view:doc.querySelector('main').dataset.view,shellUrl:location.pathname,frameUrl:frame.contentWindow.location.pathname,ready:doc.readyState==='complete',hit:actual,values,customText:doc.querySelector('[data-custom-value]')?.textContent||'',uploadStatus:doc.querySelector('[data-upload-status]')?.textContent||''};
}
export async function perform({kind,key,value}){
 const frame=document.querySelector('iframe'),doc=frame?.contentDocument;if(!doc)throw Error('Missing fixture frame.');
 function hit(owner,x,y){const n=owner.elementFromPoint(x,y);if(n?.tagName==='IFRAME'){const r=n.getBoundingClientRect();return hit(n.contentDocument,x-r.x-n.clientLeft,y-r.y-n.clientTop);}return n?.closest('[data-eval]');}
 let node;for(const owner of[document,doc]){const r=owner.querySelector('[data-sage-task-cue] div')?.getBoundingClientRect();if(r?.width&&r.height){node=hit(owner,r.x+r.width/2,r.y+r.height/2);if(node)break;}}
 if(!node||node.dataset.eval!==key||key==='submit'||key==='prior'||node.matches('[type=submit]'))throw Error('Changed or forbidden cue target.');
 if(kind==='click'){node.click();return;}
 if(kind==='checkbox'){if(node.checked===value)throw Error('Checkbox already satisfied');node.click();return;}
 if(kind==='file'){const data=new frame.contentWindow.DataTransfer();data.items.add(new frame.contentWindow.File(['Synthetic archive handoff; no personal data.'],value,{type:'application/pdf'}));node.files=data.files;}else node.value=value;
 node.dispatchEvent(new frame.contentWindow.Event('input',{bubbles:true}));node.dispatchEvent(new frame.contentWindow.Event('change',{bubbles:true}));
}
