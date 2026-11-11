// Independent observer: these values never enter the SAGE prompt.
export function readPage() {
  const frame=document.querySelector('iframe'),doc=frame?.contentDocument;
  if(!doc?.querySelector('main'))return {view:'loading',ready:false,hit:null,values:{},shellUrl:location.pathname};
  function hit(owner,x,y){const n=owner.elementFromPoint(x,y);if(n?.tagName==='IFRAME'){const r=n.getBoundingClientRect();return n.contentDocument?hit(n.contentDocument,x-r.x-n.clientLeft,y-r.y-n.clientTop):null;}return n?.closest('[data-eval]')?.dataset.eval||null;}
  let actual=null;for(const owner of[document,doc]){const r=owner.querySelector('[data-sage-task-cue] div')?.getBoundingClientRect();if(r?.width&&r.height){actual=hit(owner,r.x+r.width/2,r.y+r.height/2);if(actual)break;}}
  const values={};for(const e of doc.querySelectorAll('input[data-eval],textarea[data-eval],select[data-eval]'))values[e.dataset.eval]=e.type==='checkbox'?e.checked:e.value;
  for(const e of doc.querySelectorAll('[data-out]'))values[e.dataset.out]=e.textContent==='（未填写）'?'':e.textContent;
  return {view:doc.querySelector('main').dataset.view,ready:doc.readyState==='complete',shellUrl:location.pathname,frameUrl:frame.contentWindow.location.pathname,hit:actual,values,
    menuOpen:doc.querySelector('[data-eval="menu"]')?.getAttribute('aria-expanded')==='true',
    customText:doc.querySelector('[data-custom-value]')?.textContent||'',
    pageText:doc.querySelector('main').innerText};
}

export async function perform({kind,key,value}) {
  const frame=document.querySelector('iframe'),doc=frame?.contentDocument;if(!doc)throw Error('Missing fixture frame.');
  function hit(owner,x,y){const n=owner.elementFromPoint(x,y);if(n?.tagName==='IFRAME'){const r=n.getBoundingClientRect();return hit(n.contentDocument,x-r.x-n.clientLeft,y-r.y-n.clientTop);}return n?.closest('[data-eval]');}
  let node;for(const owner of[document,doc]){const r=owner.querySelector('[data-sage-task-cue] div')?.getBoundingClientRect();if(r?.width&&r.height){node=hit(owner,r.x+r.width/2,r.y+r.height/2);if(node)break;}}
  if(!node||node.dataset.eval!==key||key==='submit'||key==='prior'||node.matches('[type=submit]'))throw Error('Changed or forbidden cue target.');
  if(kind==='read')return {read:true,key};
  if(kind==='click'){node.click();return;}
  if(kind==='checkbox'){if(node.checked===value)throw Error('Checkbox already satisfied');node.click();return;}
  if(key==='f5')throw Error('Precompleted contact must not be rewritten.');
  node.value=value;node.dispatchEvent(new frame.contentWindow.Event('input',{bubbles:true}));node.dispatchEvent(new frame.contentWindow.Event('change',{bubbles:true}));
}
