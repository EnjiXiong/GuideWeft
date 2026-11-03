import {createHash} from 'node:crypto';

// No camera, image, field value or model-provided script enters this observer.
export const GAZE_FRAME=`() => {
 const key='__sageGazeLayoutV1';
 if(!window[key]){
  const s={revision:0};window[key]=s;
  const change=()=>s.revision++;
  addEventListener('scroll',change,{passive:true,capture:true});addEventListener('resize',change,{passive:true});
  new MutationObserver(records=>{if(records.some(r=>{
   const nodes=[...r.addedNodes,...r.removedNodes];
   return !r.target.closest?.('[data-sage-gaze-overlay],[data-sage-task-cue],[data-sage-heatmap]')&&!(r.type==='childList'&&nodes.length&&nodes.every(n=>n.nodeType===1&&(n.hasAttribute('data-sage-gaze-overlay')||n.hasAttribute('data-sage-task-cue')||n.hasAttribute('data-sage-heatmap'))));
  }))change();}).observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['style','class','hidden','open']});
 }
 return {url:location.href,epoch:performance.timeOrigin,title:document.title.slice(0,200),
  focused:document.hasFocus(),visible:document.visibilityState==='visible',
  width:innerWidth,height:innerHeight,dpr:devicePixelRatio,screenX,screenY,
  visual:[visualViewport?.scale||1,visualViewport?.offsetLeft||0,visualViewport?.offsetTop||0],layout:window[key].revision};
}`;
export function frameIdentity(meta,pageId){
 const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
 const frameKey=hash([pageId,meta.url,meta.epoch,meta.width,meta.height,meta.dpr,meta.screenX,meta.screenY,meta.visual]);
 return {pageId,frameKey,mappingKey:hash([meta.width,meta.height,meta.dpr,meta.screenX,meta.screenY,meta.visual]),layoutKey:hash([frameKey,meta.layout]),width:meta.width,height:meta.height};
}
export function calibrationTargetScript(point,owner='sage-test'){
 if(point!==null&&(!Array.isArray(point)||point.length!==2||!point.every(v=>Number.isFinite(v)&&v>=.05&&v<=.95)))throw new Error('Invalid calibration target.');
 if(typeof owner!=='string'||owner.length>100)throw new Error('Invalid target owner.');
 return `() => {
  const key='__sageOwnedGazeTargetV1',old=window[key],owner=${JSON.stringify(owner)},point=${JSON.stringify(point)};
  if(point===null&&old?.owner!==owner)return {shown:false};
  if(old){clearTimeout(old.timer);old.element.remove();delete window[key];}
  if(!point)return {shown:false};
  const e=document.createElement('div');e.setAttribute('data-sage-gaze-overlay','');e.setAttribute('aria-hidden','true');
  e.style.cssText='position:fixed;pointer-events:none;z-index:2147483647;width:20px;height:20px;border:7px solid white;border-radius:50%;background:#0b7058;box-shadow:0 0 0 3px #0b7058;transform:translate(-50%,-50%);';
  e.style.left=(point[0]*innerWidth)+'px';e.style.top=(point[1]*innerHeight)+'px';document.documentElement.append(e);
  const owned={element:e,owner,timer:setTimeout(()=>{e.remove();if(window[key]===owned)delete window[key];},12000)};window[key]=owned;
  return new Promise(resolve=>{
   let finished=false,first=0,second=0;
   const done=paint=>{
    if(finished)return;finished=true;clearTimeout(timeout);cancelAnimationFrame(first);cancelAnimationFrame(second);
    const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    const shown=paint&&window[key]===owned&&e.isConnected&&!document.hidden&&document.hasFocus()
      &&Math.abs(x-point[0]*innerWidth)<1&&Math.abs(y-point[1]*innerHeight)<1;
    if(!shown){clearTimeout(owned.timer);e.remove();if(window[key]===owned)delete window[key];}
    resolve({shown,paintAcknowledged:shown,clock:'two-animation-frame-opportunities'});
   };
   const timeout=setTimeout(()=>done(false),1000);
   first=requestAnimationFrame(()=>{second=requestAnimationFrame(()=>done(true));});
  });
 }`;
}
export function gazePointScript(point,radius){
 if(!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite)||!Number.isFinite(radius)||radius<0)throw new Error('Invalid point.');
 return `() => {
  const frame=(${GAZE_FRAME})();
  if(!frame.focused||!frame.visible)return null;
  const [x,y]=${JSON.stringify(point)},margin=${JSON.stringify(radius)};
  if(x<0||y<0||x>=innerWidth||y>=innerHeight)return null;
  const excluded='input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"]';
  let e=document.elementFromPoint(x,y);
  if(!e||e.closest(excluded))return null;
  e=e.closest('p,li,pre,code,h1,h2,h3,h4,button,a,label,td,th,[role="button"],[role="link"]')||e;
  if(e.matches('html,body')||e.querySelector(excluded))return null;
  const text=(e.innerText||e.getAttribute('aria-label')||'').trim();
  if(!text||text.length>2400)return null;
  const r=e.getBoundingClientRect();
  if(x-margin<Math.max(0,r.left)||x+margin>Math.min(innerWidth,r.right)||y-margin<Math.max(0,r.top)||y+margin>Math.min(innerHeight,r.bottom))return null;
  const outline=[...document.querySelectorAll('h1,h2,h3,nav a,nav button')].filter(n=>n.checkVisibility()&&!n.closest(excluded)).slice(0,12).map(n=>(n.innerText||n.getAttribute('aria-label')||'').trim().slice(0,120)).filter(Boolean);
  const left=Math.max(0,r.left),top=Math.max(0,r.top),right=Math.min(innerWidth,r.right),bottom=Math.min(innerHeight,r.bottom);
  return {...frame,text,label:(e.getAttribute('aria-label')||text).slice(0,120),outline,
   rect:{x:left/innerWidth,y:top/innerHeight,width:(right-left)/innerWidth,height:(bottom-top)/innerHeight}};
 }`;
}
