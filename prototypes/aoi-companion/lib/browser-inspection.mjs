import {taskNavigationFor} from './browser-rules.mjs';
// Private diagnostics only. This fixed reader is never a model-facing tool.
// Read button/link metadata, not field values or arbitrary page text.
function inspectBrowserControls(classifyNavigation) {
 const pageURL=location.href,epoch=performance.timeOrigin;
 const result={pageURL,epoch,route:location.pathname,controls:[],fields:[],surfaces:[],tableStructures:[],handlers:[],helpers:[],navigationFunctions:[],truncated:false,fieldsTruncated:false,budgetTruncated:false,unsupportedFrames:0};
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
 function structure(node) {
  const attributes={};
  for(const name of ['role','aria-controls','aria-labelledby','aria-selected','aria-expanded']){
   if(node.hasAttribute(name))attributes[name]=node.getAttribute(name).slice(0,160);
  }
  return {tag:node.tagName.toLowerCase(),id:(node.id||'').slice(0,160),classes:[...node.classList].slice(0,12).map(name=>name.slice(0,80)),
   ...attributes,visible:visible(node),childCount:node.children.length};
 }
 function context(node) {
  const ancestors=[];
  for(let parent=node.parentElement;parent&&ancestors.length<6;parent=parent.parentElement){
   const entry=structure(parent);
   entry.childIndex=parent.parentElement?[...parent.parentElement.children].indexOf(parent):0;
   // Structural panel metadata only: never contents, input values or data cells.
   const panels=[...parent.children].filter(child=>child.matches('[role=tabpanel],.tabs-panels,.ui-tabs-panel'));
   if(panels.length)entry.panels=panels.slice(0,12).map(panel=>({...structure(panel),children:[...panel.children].slice(0,12).map(structure)}));
   ancestors.push(entry);
  }
  const targets=(node.getAttribute('aria-controls')||'').split(/\s+/).filter(Boolean).slice(0,4);
  const href=node.getAttribute('href')||'';
  if(/^#[A-Za-z][\w:.-]*$/.test(href))targets.push(href.slice(1));
  const controls=[...new Set(targets)].map(id=>{const target=node.ownerDocument.getElementById(id);return target?structure(target):{id,missing:true};});
  return {ancestors,controlledElements:controls};
 }
 // Field diagnostics describe naming structure only. Never read .value,
 // editable text, selected options, file names, or general data-table cells.
 const fieldSelector='input:not([type=hidden],[type=button],[type=submit],[type=reset]),textarea,select,[contenteditable]:not([contenteditable=false]),[role=textbox],[role=combobox],[role=checkbox],[role=radio]';
 function staticCaption(element,semanticLabel=false){
  if(!element||!visible(element)||element.matches(fieldSelector)||!semanticLabel&&element.querySelector(fieldSelector))return '';
  const text=caption(element);
  // Numeric identifiers, dates, amounts and addresses are not label candidates.
  return text.length<=100&&!/[\d@]|https?:|[€$¥￥]/i.test(text)?text:'';
 }
 const tableCache=new Map();
 function tableStructure(table,frame){
  if(tableCache.has(table))return tableCache.get(table);
  if(result.tableStructures.length>=8){result.tableStructuresTruncated=true;return null;}
  const rows=[...table.rows].filter(row=>row.closest('table')===table);
  const firstFieldRow=rows.find(row=>row.querySelector(fieldSelector));
  const candidates=[...new Set([...rows.slice(0,2),firstFieldRow].filter(Boolean))];
  const index=result.tableStructures.length;tableCache.set(table,index);
  const entry={frame,bodyGroupCount:table.tBodies.length,headGroupRows:table.tHead?.rows.length||0,candidateRows:[]};
  for(const row of candidates){
   const cells=[...row.cells],first=cells[0],controls=first?[...first.querySelectorAll(fieldSelector)].filter(visible).length:0;
   // This boolean is the only observation of a potential numeric row-index cell.
   // No cell text, including static data values, is returned by this reader.
   const pureNumericRowIndex=row===firstFieldRow&&first&&controls===0&&!first.querySelector('a,button')&&/^\d{1,4}$/.test(caption(first));
   entry.candidateRows.push({index:row.rowIndex,groupTag:row.parentElement?.tagName.toLowerCase(),bodyGroupIndex:[...table.tBodies].indexOf(row.parentElement),groupRowCount:row.parentElement?.rows?.length||0,isFirstFieldRow:row===firstFieldRow,
    firstCell:{pureNumericRowIndex:!!pureNumericRowIndex,controlCount:controls},buttonCount:row.querySelectorAll('button,input[type=button],input[type=submit]').length,linkCount:row.querySelectorAll('a').length,
    cells:cells.slice(0,12).map(cell=>({tag:cell.tagName.toLowerCase(),classes:[...cell.classList].slice(0,6).map(name=>name.slice(0,80)),role:cell.getAttribute('role')||'',scope:cell.getAttribute('scope')||'',colSpan:cell.colSpan,rowSpan:cell.rowSpan,
     style:Object.fromEntries(['fontWeight','fontSize','textAlign','verticalAlign','width','height','display'].map(key=>[key,cell.style[key]||'']).filter(([,value])=>value)),fontWeight:cell.ownerDocument.defaultView.getComputedStyle(cell).fontWeight,
     controlCount:[...cell.querySelectorAll(fieldSelector)].filter(visible).length,buttonCount:cell.querySelectorAll('button,input[type=button],input[type=submit]').length,linkCount:cell.querySelectorAll('a').length}))});
  }
  result.tableStructures.push(entry);return index;
 }
 function fieldStructure(node,frame){
  const candidates=[],seen=new Set();
  const add=(source,element)=>{const text=staticCaption(element,['label','aria-labelledby'].includes(source));if(text&&!seen.has(text)&&candidates.length<8){seen.add(text);candidates.push({source,tag:element.tagName.toLowerCase(),text});}};
  for(const element of [...(node.labels||[])].slice(0,3))add('label',element);
  for(const id of (node.getAttribute('aria-labelledby')||'').split(/\s+/).filter(Boolean).slice(0,3))add('aria-labelledby',node.ownerDocument.getElementById(id));
  for(let wrapper=node,depth=0;wrapper&&depth<3;wrapper=wrapper.parentElement,depth++){
   if(wrapper!==node&&wrapper.matches('body,main,form,table,tr,td,th'))break;
   let before=wrapper.previousElementSibling;
   for(let count=0;before&&count<2;before=before.previousElementSibling,count++){
    if(before.matches('label,p,span,legend,th,td'))add('preceding_sibling',before);
   }
  }
  const cell=node.closest('td,th'),row=cell?.parentElement,table=cell?.closest('table');
  if(cell?.previousElementSibling)add('preceding_cell',cell.previousElementSibling);
  const headers=[];
  if(table){
   const rows=[...table.rows].filter(item=>item.closest('table')===table),first=rows[0];
   const headerRows=rows.filter(item=>{
    const cells=[...item.cells];
    return cells.length&& (item.parentElement?.tagName==='THEAD'||cells.every(cell=>cell.tagName==='TH'&&cell.getAttribute('scope')!=='row')||cells.some(cell=>cell.matches('[scope=col],[role=columnheader]')));
   }).slice(0,2);
   // A TH + TD detail row is a label/value pair, never a column heading row.
   // Legacy all-TD headings need a matching field in every following column.
   const firstCells=[...(first?.cells||[])],nextCells=[...(rows[1]?.cells||[])];
   const legacyHeader=!headerRows.length&&first!==row&&firstCells.length>1&&firstCells.every(cell=>cell.tagName==='TD'&&!!staticCaption(cell)&&!cell.querySelector('a,button'))&&
    nextCells.length===firstCells.length&&nextCells.every((cell,index)=>cell.tagName==='TD'&&cell.colSpan===firstCells[index].colSpan&&cell.rowSpan===1&&!!cell.querySelector(fieldSelector));
   if(legacyHeader)headerRows.push(first);
   for(const headerRow of headerRows)for(const header of [...headerRow.cells].slice(0,12)){
    const explicit=headerRow.parentElement?.tagName==='THEAD'||headerRow===first&&legacyHeader||header.tagName==='TH'&&header.getAttribute('scope')!=='row'||header.matches('[scope=col],[role=columnheader]');
    if(!explicit)continue;
    const text=staticCaption(header);if(text)headers.push({column:header.cellIndex,colSpan:header.colSpan,rowSpan:header.rowSpan,tag:header.tagName.toLowerCase(),text});
   }
  }
  const ancestors=[];
  for(let parent=node.parentElement;parent&&ancestors.length<4;parent=parent.parentElement){
   ancestors.push(structure(parent));if(parent===table||parent.matches('form,[role=dialog],.window-body,.easyui-window'))break;
  }
  const field={...structure(node),frame,name:(node.getAttribute('name')||'').slice(0,120),type:(node.getAttribute('type')||node.tagName.toLowerCase()).slice(0,40),
   disabled:!!node.disabled,readOnly:!!node.readOnly,candidates,ancestors,columnHeaders:headers.slice(0,16)};
  for(const attr of ['aria-label','title','placeholder']){const value=node.getAttribute(attr);if(value)field[attr]=value.slice(0,100);}
  if(cell)field.cell={tag:cell.tagName.toLowerCase(),index:cell.cellIndex,colSpan:cell.colSpan,rowSpan:cell.rowSpan};
  if(table)field.tableIndex=tableStructure(table,frame);
  return field;
 }
 function bounded(){
  // Keep one transport-sized reply, including all structural and source groups.
  const maxBytes=48000,encoder=new TextEncoder(),size=()=>encoder.encode(JSON.stringify(result)).length;
  if(size()<=maxBytes)return result;
  result.budgetTruncated=true;result.truncated=true;
  const sources=[...result.handlers,...result.helpers,...result.navigationFunctions];
  for(const entry of sources.reverse()){
   if(size()<=maxBytes)break;
   if(entry.source){entry.source='';entry.truncated=true;}
  }
  for(const control of [...result.controls].reverse()){
   if(size()<=maxBytes)break;
   control.ancestors=[];control.controlledElements=[];control.structureTruncated=true;
  }
  while(result.controls.length&&size()>maxBytes)result.controls.pop();
  for(const field of [...result.fields].reverse()){
   if(size()<=maxBytes)break;
   field.ancestors=[];field.structureTruncated=true;
  }
  for(const table of [...result.tableStructures].reverse()){
   if(size()<=maxBytes)break;table.candidateRows=[];table.structureTruncated=true;result.tableStructuresTruncated=true;
  }
  while(result.fields.length&&size()>maxBytes){result.fields.pop();result.fieldsTruncated=true;}
  // Source arrays retain stable indices even if their snippets were omitted.
  return result;
 }
 // Tokenize only names and punctuation outside comments/string literals. An
 // unsupported regexp/template literal yields no helper speculation.
 function directCalls(source) {
  const tokens=[];
  for(let i=0;i<source.length;){
   const char=source[i];
   if(/\s/.test(char)){i++;continue;}
   if(char==='"'||char==="'"){
    const quote=char;i++;
    for(;i<source.length;i++){if(source[i]==='\\'){i++;continue;}if(source[i]===quote){i++;break;}}
    tokens.push('literal');continue;
   }
   if(char==='/'&&source[i+1]==='/'){i=source.indexOf('\n',i+2);if(i<0)break;continue;}
   if(char==='/'&&source[i+1]==='*'){const end=source.indexOf('*/',i+2);if(end<0)return [];i=end+2;continue;}
   if(char==='/'||char==='`')return [];
   const word=/^[A-Za-z_$][\w$]*/.exec(source.slice(i));
   if(word){tokens.push(word[0]);i+=word[0].length;}else{tokens.push(char);i++;}
  }
  return [...new Set(tokens.filter((token,index)=>/^[A-Za-z_$][\w$]*$/.test(token)&&tokens[index+1]==='('&&
   !['.','function','new'].includes(tokens[index-1])&&!['$','jQuery','if','for','while','switch','catch','with','eval','Function'].includes(token)))].slice(0,12);
 }
 const helperCache=new Map();let helperRemaining=24000;
 function helpers(doc,frame,source,handler) {
  for(const name of directCalls(source)){
   const key=frame+':'+name;
   if(helperCache.has(key)){
    const index=helperCache.get(key);if(index!==null&&!result.helpers[index].referencedBy.includes(handler))result.helpers[index].referencedBy.push(handler);
    continue;
   }
   helperCache.set(key,null);
   if(result.helpers.length>=12||helperRemaining<=0)continue;
   const descriptor=Object.getOwnPropertyDescriptor(doc.defaultView,name);
   if(!descriptor||!Object.hasOwn(descriptor,'value')||typeof descriptor.value!=='function')continue;
   const full=Function.prototype.toString.call(descriptor.value);
   if(full.includes('[native code]'))continue;
   const text=full.slice(0,Math.min(12000,helperRemaining));helperRemaining-=text.length;
   helperCache.set(key,result.helpers.length);
   result.helpers.push({frame,name:name.slice(0,100),source:text,truncated:text.length<full.length,referencedBy:[handler]});
   // Deliberately do not inspect the helper's own callees (one level only).
  }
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
 // Structural modal evidence only: no titles, body text, controls or values.
 const surfaceSelector='dialog,[role=dialog],[aria-modal=true],.window,.window-body,.easyui-window,.window-mask,.modal-backdrop,.ui-widget-overlay';
 const rectOf=element=>{const r=element.getBoundingClientRect();return Object.fromEntries(['x','y','width','height'].map(key=>[key,Math.round(r[key]*10)/10]));};
 for(const entry of [...docs.slice(1),docs[0]]){
  const nodes=[...entry.document.querySelectorAll(surfaceSelector)].sort((a,b)=>Number(visible(b))-Number(visible(a)));
  for(const node of nodes){
   if(result.surfaces.length>=20)break;
   const style=entry.document.defaultView.getComputedStyle(node),parent=node.parentElement;
   const mask=node.matches('.window-mask,.modal-backdrop,.ui-widget-overlay');
   const surface={...structure(node),frame:entry.frame,kind:mask?'mask':'dialog',ariaModal:node.getAttribute('aria-modal'),zIndex:style.zIndex==='auto'?null:Number(style.zIndex),position:style.position,rect:rectOf(node)};
   if(parent)surface.parent={tag:parent.tagName.toLowerCase(),id:(parent.id||'').slice(0,160),classes:[...parent.classList].slice(0,8).map(name=>name.slice(0,80))};
   const enclosing=parent?.closest(surfaceSelector);
   if(enclosing)surface.enclosing={tag:enclosing.tagName.toLowerCase(),id:(enclosing.id||'').slice(0,160),classes:[...enclosing.classList].slice(0,8).map(name=>name.slice(0,80))};
   if(entry.frame!=='top')surface.frameRect=rectOf(entry.document.defaultView.frameElement);
   result.surfaces.push(surface);
  }
 }
 const navigationCache=new Map();let navigationRemaining=24000;
 function navigationDiagnosis(node,frame){
  const diagnosis=classifyNavigation(node,true),indices=[];
  for(const entry of diagnosis.functions||[]){
   const key=frame+':'+entry.name+':'+entry.source;
   if(navigationCache.has(key)){indices.push(navigationCache.get(key));continue;}
   if(result.navigationFunctions.length>=24||navigationRemaining<=0){diagnosis.sourcesTruncated=true;continue;}
   const source=entry.source.slice(0,navigationRemaining);navigationRemaining-=source.length;
   const index=result.navigationFunctions.length;navigationCache.set(key,index);indices.push(index);
   result.navigationFunctions.push({frame,name:entry.name,source,truncated:entry.truncated||source.length<entry.source.length});
  }
  return {...diagnosis,functions:indices};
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
  result.handlers.push({frame,name:name.slice(0,100),source,truncated:source.length<full.length});
  handlerCache.set(key,index);helpers(doc,frame,full,index);return index;
 }
 // Read visible declared fields before navigation so transport trimming keeps
 // the active form's naming evidence. A nested/hidden frame stays excluded.
 for(const entry of [...docs.slice(1),docs[0]]){
  for(const node of entry.document.querySelectorAll(fieldSelector)){
   if(!visible(node)||node.closest('[data-sage-task-cue]'))continue;
   if(result.fields.length>=60){result.fieldsTruncated=true;break;}
   result.fields.push(fieldStructure(node,entry.frame));
  }
  if(result.fieldsTruncated)break;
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
    ...context(node),visible:true,inViewport:rect.bottom>0&&rect.right>0&&rect.top<d.defaultView.innerHeight&&rect.left<d.defaultView.innerWidth,
    disabled:!!node.disabled||node.getAttribute('aria-disabled')==='true'};
   if(selected==='true'||selected==='false')control.selected=selected==='true';
   else if(node.matches('li > a.tabs-inner'))control.selected=node.parentElement.classList.contains('tabs-selected');
   if(expanded==='true'||expanded==='false')control.expanded=expanded==='true';
   const handler=handlerIndex(d,entry.frame,rawHandler);
   if(handler!==null)control.handlerIndex=handler;
   control.navigationDiagnosis=navigationDiagnosis(node,entry.frame);
   result.controls.push(control);
  }
  if(result.truncated)break;
 }
 return bounded();
}
export const BROWSER_INSPECTION='(() => ('+inspectBrowserControls.toString()+')('+taskNavigationFor.toString()+'))';
