// Private diagnostics only. This fixed reader is never a model-facing tool.
// Read button/link metadata, not field values or arbitrary page text.
function inspectBrowserControls() {
 const pageURL=location.href,epoch=performance.timeOrigin;
 const result={pageURL,epoch,route:location.pathname,controls:[],handlers:[],truncated:false,unsupportedFrames:0};
 if(document.visibilityState!=='visible')return {...result,error:'hidden_page'};
 const excluded='input:not([type=button],[type=submit],[type=reset]),textarea,select,[contenteditable]:not([contenteditable=false]),[role=textbox],[role=combobox],script,style,pre,code,[data-sage-task-cue]';
 const visible=node=>!!node && !node.closest('[hidden],[inert],[aria-hidden=true]') && node.checkVisibility({visibilityProperty:true,opacityProperty:true}) && node.getBoundingClientRect().width>0 && node.getBoundingClientRect().height>0;
 function caption(node) {
  if(!visible(node)||node.matches(excluded))return '';
  const words=[],walker=node.ownerDocument.createTreeWalker(node,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
   const parent=walker.currentNode.parentElement;
   if(parent && visible(parent) && !parent.closest(excluded))words.push(walker.currentNode.textContent);
  }
  return words.join(' ').replace(/\s+/g,' ').trim().slice(0,160);
 }
 function label(node) {
  // The static value attribute of a native button is its caption, never input.value.
  const native=node.matches('input[type=button],input[type=submit],input[type=reset]');
  return (native?node.getAttribute('value')||'':caption(node)).trim().slice(0,160) ||
   (node.getAttribute('aria-label')||node.getAttribute('title')||'').trim().slice(0,160);
 }
 function group(node) {
  const cell=node.closest('td');
  if(cell?.previousElementSibling?.matches('th'))return caption(cell.previousElementSibling);
  const parent=node.parentElement?.closest('fieldset,section,nav,[role=region],[role=group],[role=tablist],[role=menu]');
  if(!parent)return '';
  const named=(parent.getAttribute('aria-label')||'').trim();
  if(named)return named.slice(0,160);
  const heading=[...parent.children].find(child=>child.matches('legend,h1,h2,h3,h4,h5,h6'));
  return heading?caption(heading):'';
 }
 const docs=[{document,frame:'top'}];
 for(const [index,frame] of [...document.querySelectorAll('iframe')].entries()){
  if(!visible(frame))continue;
  try{
   const child=frame.contentDocument;
   if(child?.body){
    docs.push({document:child,frame:'iframe:'+index});
    result.unsupportedFrames += [...child.querySelectorAll('iframe')].filter(visible).length;
   }else result.unsupportedFrames++;
  }catch{result.unsupportedFrames++;}
 }
 const handlerCache=new Map();let sourceRemaining=32000;
 function handlerIndex(doc,frame,inline) {
  if(!inline||inline.length>2000)return null;
  const call=inline.match(/^\s*(?:return\s+)?([A-Za-z_$][\w$]*)\s*\(([\s\S]*)\)\s*;?\s*$/);
  // Only one global identifier and literal/event arguments. Never resolve paths,
  // evaluate arguments, invoke getters, or execute the referenced function.
  const literal=String.raw`(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|-?\d+(?:\.\d+)?|true|false|null|undefined|this|event)`;
  if(!call||!new RegExp('^\\s*(?:'+literal+'(?:\\s*,\\s*'+literal+')*)?\\s*$').test(call[2]))return null;
  const name=call[1],key=frame+':'+name;
  if(handlerCache.has(key))return handlerCache.get(key);
  handlerCache.set(key,null);
  const descriptor=Object.getOwnPropertyDescriptor(doc.defaultView,name);
  if(!descriptor||!Object.hasOwn(descriptor,'value')||typeof descriptor.value!=='function'||sourceRemaining<=0)return null;
  const full=Function.prototype.toString.call(descriptor.value),limit=Math.min(12000,sourceRemaining);
  const source=full.slice(0,limit);sourceRemaining-=source.length;
  const index=result.handlers.length;
  result.handlers.push({frame,name,source,truncated:source.length<full.length});
  handlerCache.set(key,index);return index;
 }
 // Active embedded content precedes the shell, as it does in task observation.
 for(const entry of [...docs.slice(1),docs[0]]){
  const d=entry.document;
  for(const node of d.querySelectorAll('a,button,input[type=button],input[type=submit],input[type=reset],[role=button],[role=link],[role=tab],[role=menuitem]')){
   if(!visible(node)||node.closest(excluded))continue;
   const text=label(node);
   // Bare account/identifier values are not navigation captions.
   if(!text||/^(?:[\d\s-]{7,}|[\d*•\s-]{10,})$/.test(text))continue;
   if(result.controls.length===100){result.truncated=true;break;}
   const rect=node.getBoundingClientRect(),rawHandler=node.getAttribute('onclick')||'',onclick=rawHandler.slice(0,2000);
   const selected=node.getAttribute('aria-selected'),expanded=node.getAttribute('aria-expanded');
   const control={label:text,tag:node.tagName.toLowerCase(),role:node.getAttribute('role')||'',type:node.getAttribute('type')||'',
    href:node.matches('a')?(node.getAttribute('href')||'').slice(0,2000):'',onclick,onclickTruncated:rawHandler.length>onclick.length,group:group(node),frame:entry.frame,documentURL:d.location.href,
    visible:true,inViewport:rect.bottom>0&&rect.right>0&&rect.top<d.defaultView.innerHeight&&rect.left<d.defaultView.innerWidth,
    disabled:!!node.disabled||node.getAttribute('aria-disabled')==='true'};
   if(selected==='true'||selected==='false')control.selected=selected==='true';
   else if(node.matches('li > a.tabs-inner'))control.selected=node.parentElement.classList.contains('tabs-selected');
   if(expanded==='true'||expanded==='false')control.expanded=expanded==='true';
   const handler=handlerIndex(d,entry.frame,rawHandler);
   if(handler!==null)control.handlerIndex=handler;
   result.controls.push(control);
  }
  if(result.truncated)break;
 }
 return result;
}
export const BROWSER_INSPECTION='('+inspectBrowserControls.toString()+')';
