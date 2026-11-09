export function webUrl(value) {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("只支持普通 HTTP/HTTPS 网页。请在浏览器选择网页标签页。");
  return url;
}
export function isSearch(meta, url) {
  const host = new URL(url).hostname;
  const engine = /(^|\.)(bing\.com|google\.com|google\.com\.hk|google\.com\.sg|baidu\.com|duckduckgo\.com)$/.test(host);
  return engine && meta.formMethod === "get" && !!meta.formAction && new URL(meta.formAction).origin === new URL(url).origin
    && (/^(q|wd|query|text)$/i.test(meta.name || "") || /search|搜索|搜一下|搜尋/i.test(meta.label || "") || meta.role === "searchbox");
}
const SENSITIVE = /password|one-time-code|cc-number|cc-csc|密码|验证码|api.?key|access.?token|secret/i;
const CONSEQUENTIAL = /logout|sign.?out|delete|remove|purchase|payment|pay\b|checkout|unsubscribe|授权|注销|退出登录|删除|付款|支付|购买|提交|批准|报销/i;

export function actionPolicy(kind, meta, pageUrl) {
  if (meta.disabled || meta.readOnly) throw new Error("该控件当前不可操作。");
  if (SENSITIVE.test([meta.type, meta.autocomplete, meta.name, meta.label].join(" ")))
    throw new Error("请自行处理密码、验证码或凭据输入，再重新委托。");
  if (kind === "fill") {
    if (!["INPUT", "TEXTAREA"].includes(meta.tag) || !["text", "search", "email", "url", "tel", "textarea"].includes(meta.type))
      throw new Error("这不是受支持的普通文本输入框。");
    return { approval: !isSearch(meta, pageUrl), operation: "fill" };
  }
  if (meta.tag === "A" && meta.href) {
    const url = webUrl(meta.href);
    if (meta.download) throw new Error("下载请由用户手动发起。");
    return { approval: CONSEQUENTIAL.test(meta.label + " " + url.pathname), operation: "navigate", url: url.href };
  }
  return { approval: !isSearch(meta, pageUrl), operation: "click" };
}

// Contextual navigation evidence, not a general JavaScript executor or a claim
// that every server GET is side-effect free. Unknown syntax stays manual.
// Self-contained because the fixed cue reader uses the same rule before click.
export function taskNavigationFor(node, diagnostic = false) {
 // The optional result is used only by the fixed private inspection reader.
 // Ordinary callers receive exactly the original plan/null contract.
 const diagnosis={allowed:false,stage:'eligibility',reason:'',functions:[],sourcesTruncated:false};
 let sourceRemaining=24000;
 const finish=(reason,plan=null)=>diagnostic?{...diagnosis,allowed:!!plan,reason,...(plan?{kind:plan.kind}:{} )}:plan;
 try {
  const doc=node.ownerDocument,view=doc.defaultView;
  const own=(object,key)=>{const d=Object.getOwnPropertyDescriptor(object,key);return d&&Object.hasOwn(d,'value')?d.value:undefined;};
  const functions=[],objects=[node];
  const functionSource=name=>{
   if(diagnostic)diagnosis.functionName=name.slice(0,100);
   const fn=own(view,name);if(typeof fn!=='function')throw Error('unknown_function');
   const source=Function.prototype.toString.call(fn);
   if(diagnostic&&!diagnosis.functions.some(entry=>entry.name===name)){
    const limit=Math.min(12000,sourceRemaining);
    if(diagnosis.functions.length<12&&limit>0){const text=source.slice(0,limit);sourceRemaining-=text.length;diagnosis.functions.push({name:name.slice(0,100),source:text,truncated:text.length<source.length});}
    if(diagnosis.functions.length>=12||source.length>limit)diagnosis.sourcesTruncated=true;
   }
   if(source.length>16000)throw Error('large_function');
   functions.push(fn);return source;
  };
  const label=(node.textContent||node.getAttribute('aria-label')||node.getAttribute('value')||'').trim();
  if(node.matches(':disabled,[aria-disabled=true],input:not([type=button])')||node.readOnly||node.hasAttribute('download')||
    /提交|保存|签署|签名|删除|移除|批准|付款确认|支付确认|退出登录|注销|\b(?:save|submit|sign(?:ature)?|delete|remove|approve|logout|pay now)\b/i.test(label)||
    node.tagName==='BUTTON'&&node.type!=='button'&&node.form)return finish('ineligible_control');
  const href=node.getAttribute('href')||'',inline=node.getAttribute('onclick')||'';
  const harmlessHref=!href||href==='#'||/^javascript:\s*void\s*\(\s*0\s*\)\s*;?$/i.test(href);
  const visible=element=>element?.isConnected&&element.checkVisibility({visibilityProperty:true,opacityProperty:true});
  function proof(plan) {
   if(diagnostic)return finish('supported_navigation',plan);
   const registry=window.__sageTaskNavigationV1||={ids:new WeakMap(),sequence:0};
   const id=value=>{if(!registry.ids.has(value))registry.ids.set(value,++registry.sequence);return registry.ids.get(value);};
   return {...plan,proof:JSON.stringify([plan,inline,href,...objects.map(id),...functions.map(id)])};
  }
  diagnosis.stage='tab_relationship';
  // A real same-document tab/panel relationship, not an arbitrary list link.
  if(!inline && (harmlessHref||href.startsWith('#'))){
   let panel;
   if(node.getAttribute('role')==='tab'){
    const ids=(node.getAttribute('aria-controls')||href.slice(1)).trim().split(/\s+/);
    if(ids.length===1&&ids[0])panel=doc.getElementById(ids[0]);
    if(panel?.getAttribute('role')!=='tabpanel')panel=null;
    if(node.getAttribute('aria-selected')!=='false')return finish('tab_not_inactive');
   }else if(node.matches('li > a.tabs-inner')){
    const li=node.parentElement,list=li.parentElement,container=list.closest('.tabs-container');
    const header=list.closest('.tabs-header');
    const panels=container&&[...container.children].find(child=>child.classList.contains('tabs-panels'));
    const items=list.matches('ul.tabs')?[...list.children].filter(child=>child.tagName==='LI'):[];
    if(container&&header&&container.contains(header)&&panels&&items.length===panels.children.length){
     if(li.classList.contains('tabs-selected'))return finish('tab_already_selected');
     panel=panels.children[items.indexOf(li)];objects.push(container,list);
    }
   }
   if(panel&&panel!==node&&!panel.contains(node)&&!visible(panel)){
    objects.push(panel);return proof({kind:'tab',panelId:panel.id||'',panelIndex:panel.parentElement?[...panel.parentElement.children].indexOf(panel):0});
   }
  }
  if(!harmlessHref||!inline||inline.length>1000)return finish('no_supported_handler_or_tab');
  // Small complete grammar: strings/numbers, local concatenation, one optional
  // parameter assignment, jQuery empty/append/load, and one display helper.
  function tokens(source){
   const out=[];let i=0;
   while(i<source.length){
    if(/\s/.test(source[i])){i++;continue;}
    // Some legacy pages replace startsWith with a shim that ignores position.
    // Read delimiter characters directly so comments remain comments.
    if(source[i]==='/'&&source[i+1]==='/'){i=source.indexOf('\n',i+2);if(i<0)break;continue;}
    if(source[i]==='/'&&source[i+1]==='*'){const end=source.indexOf('*/',i+2);if(end<0)throw Error('comment');i=end+2;continue;}
    const quote=source[i];
    if(quote==='"'||quote==="'"){
     i++;let value='',closed=false;
     while(i<source.length){let c=source[i++];if(c===quote){closed=true;break;}if(c==='\\'){
       c=source[i++];const escapes={n:'\n',r:'\r',t:'\t',b:'\b',f:'\f',v:'\v','0':'\0'};
       if(c==='x'||c==='u'){const n=c==='x'?2:4,hex=source.slice(i,i+n);if(!new RegExp('^[a-fA-F0-9]{'+n+'}$').test(hex))throw Error('escape');value+=String.fromCharCode(parseInt(hex,16));i+=n;continue;}
       if(Object.hasOwn(escapes,c))c=escapes[c];else if(!['\\','"',"'",'/'].includes(c))throw Error('escape');
      }value+=c;}
     if(!closed)throw Error('string');out.push({t:'s',v:value});continue;
    }
    const word=/^[A-Za-z_$][\w$]*/.exec(source.slice(i));if(word){out.push({t:'i',v:word[0]});i+=word[0].length;continue;}
    const number=/^(?:\d+(?:\.\d*)?|\.\d+)/.exec(source.slice(i));if(number){out.push({t:'n',v:Number(number[0])});i+=number[0].length;continue;}
    const op=/^(?:===|!==|==|!=|<=|>=|&&|\|\||\+\+|--|[(){}.,;=+*\/%<>!:-])/.exec(source.slice(i));
    if(!op)throw Error('syntax');out.push({t:'p',v:op[0]});i+=op[0].length;
   }
   if(out.length>2500)throw Error('large_syntax');return out;
  }
  function reader(list){return {list,i:0,peek(){return this.list[this.i]?.v;},take(v){if(this.list[this.i]?.t!=='s'&&this.peek()===v){this.i++;return true;}return false;},need(v){if(!this.take(v))throw Error('expected');},id(){const t=this.list[this.i++];if(t?.t!=='i')throw Error('identifier');return t.v;},group(open,close){this.need(open);const start=this.i;let depth=1;for(;this.i<this.list.length;this.i++){const v=this.peek();if(this.list[this.i].t==='p'&&v===open)depth++;if(this.list[this.i].t==='p'&&v===close&&!--depth){const group=this.list.slice(start,this.i);this.i++;return group;}}throw Error('group');}};}
  function parts(source){const r=reader(tokens(source));r.need('function');if(r.peek()!=='(')r.id();const p=reader(r.group('(',')')),params=[];while(p.i<p.list.length){params.push(p.id());if(!p.take(','))break;}if(p.i!==p.list.length||new Set(params).size!==params.length||params.some(p=>['$','jQuery'].includes(p)))throw Error('parameters');const body=r.group('{','}');if(r.i!==r.list.length)throw Error('tail');return {params,body};}
  function concat(r,env){
   function atom(){const t=r.list[r.i++];if(!t)throw Error('literal');if(t.t==='s'||t.t==='n')return t.v;if(t.t==='i'&&env.has(t.v))return env.get(t.v);if(t.v==='undefined')return undefined;if(t.v==='null')return null;if(t.v==='true')return true;if(t.v==='false')return false;throw Error('nonliteral');}
   let value=atom();while(r.take('+'))value=value+atom();return value;
  }
  function argumentsOf(r,env){r.need('(');const args=[];if(!r.take(')')){do{args.push(concat(r,env));}while(r.take(','));r.need(')');}return args;}
  function until(r,ends){const start=r.i;let paren=0,brace=0;while(r.i<r.list.length){const v=r.peek(),punct=r.list[r.i].t==='p';if(punct&&!paren&&!brace&&ends.includes(v))break;if(punct&&v==='(')paren++;if(punct&&v===')')paren--;if(punct&&v==='{')brace++;if(punct&&v==='}')brace--;if(paren<0||brace<0)throw Error('expression');r.i++;}return r.list.slice(start,r.i);}
  diagnosis.stage='inline_handler';
  const call=reader(tokens(inline));call.take('return');const handler=call.id(),args=argumentsOf(call,new Map());call.take(';');if(call.i!==call.list.length)throw Error('inline_tail');
  diagnosis.stage='handler_body';
  const main=parts(functionSource(handler)),env=new Map(main.params.map((name,i)=>[name,args[i]]));
  const reads=[],cleanups=[],dollars=new Set(),jqueryMethods=new Set(['load','window']);let display;
  function jquery(r){const name=r.id();if(!['$','jQuery'].includes(name))throw Error('jquery');dollars.add(name);const a=argumentsOf(r,env);if(a.length!==1||typeof a[0]!=='string'||!/^#[A-Za-z_][\w:-]*$/.test(a[0]))throw Error('selector');r.need('.');return {id:a[0].slice(1),method:r.id()};}
  const r=reader(main.body);
  while(r.i<r.list.length){
   if(r.take(';'))continue;if(display)throw Error('after_display');
   if(['var','let','const'].includes(r.peek())){r.i++;const name=r.id();if(env.has(name))throw Error('local');r.need('=');env.set(name,concat(r,env));r.need(';');continue;}
   if(r.take('if')){r.need('(');const condition=r.id();r.need(')');if(!main.params.includes(condition))throw Error('condition');const block=r.take('{'),name=r.id();if(!env.has(name))throw Error('assignment');r.need('=');const value=concat(r,env);r.need(';');if(block)r.need('}');if(env.get(condition))env.set(name,value);continue;}
   if(['$','jQuery'].includes(r.peek())){
    const entry=jquery(r),values=argumentsOf(r,env);r.need(';');jqueryMethods.add(entry.method);
    if(entry.method==='load'&&values.length===1&&typeof values[0]==='string')reads.push({...entry,url:values[0]});
    else if(entry.method==='empty'&&!values.length)cleanups.push(entry);
    else if(['append','html'].includes(entry.method)&&values.length===1&&typeof values[0]==='string'){
     const markup=new DOMParser().parseFromString(values[0],'text/html');
     if(markup.head.childElementCount)throw Error('markup_head');
     for(const el of markup.body.querySelectorAll('*')){
      if(!['P','SPAN','DIV','IMG','BR','I'].includes(el.tagName))throw Error('markup');
      for(const a of el.attributes){
       if(['id','class'].includes(a.name))continue;
       if(a.name==='style'&&/^\s*vertical-align\s*:\s*(?:middle|top|bottom)\s*;?\s*$/i.test(a.value))continue;
       if(a.name==='src'&&el.tagName==='IMG'){const image=new URL(a.value,doc.location.href);if(image.origin===doc.location.origin&&!image.username&&!image.password&&/\.(?:gif|png|jpg|jpeg|webp)$/i.test(image.pathname)&&!image.search)continue;}
       throw Error('markup_attribute');
      }
     }
     cleanups.push(entry);
    }else throw Error('jquery_operation');
    continue;
   }
   const name=r.id(),values=argumentsOf(r,env);r.need(';');display={name,args:values};
  }
  if(reads.length!==1||!display||cleanups.some(entry=>entry.id!==reads[0].id))return finish('load_display_contract');
  diagnosis.stage='load_route';
  const load=reads[0],url=new URL(load.url,doc.location.href);
  const route=decodeURIComponent(url.pathname+url.search);if(/%[a-f0-9]{2}/i.test(route))return finish('nested_route_encoding');
  if(url.origin!==doc.location.origin||!/^https?:$/.test(url.protocol)||url.username||url.password||/\s/.test(load.url)||
    /save|submit|delete|remove|sign(?:ature)?|approve|logout|token|password|commit|payment/i.test(route))return finish('route_not_read_navigation');
  diagnosis.stage='display_helper';
  const helper=parts(functionSource(display.name)),params=new Map(helper.params.map((name,i)=>[name,display.args[i]])),locals=new Set(helper.params),assigned=new Set();
  let windowId='',windowLocal='',opened=0,configured=0,callbackName='';
  const metricCache=new Set();
  function pure(expression,names,metric=false){
   const q=reader(expression);
   while(q.i<q.list.length){
    const token=q.list[q.i];
    if(token.t==='n'||token.t==='s'){q.i++;continue;}
    if(['$','jQuery'].includes(token.v)&&metric){
     dollars.add(q.id());q.need('(');const target=until(q,[')']).map(t=>t.v).join('');q.need(')');q.need('.');const method=q.id();if(!['width','height','innerWidth','innerHeight'].includes(method))throw Error('metric_method');jqueryMethods.add(method);q.need('(');q.need(')');if(!['window','document','document.body','body'].includes(target))throw Error('metric_target');continue;
    }
    if(token.t==='i'&&q.list[q.i+1]?.v==='('){
     if(metric)throw Error('nested_metric');const name=q.id();q.need('(');q.need(')');
     if(!metricCache.has(name)){metricCache.add(name);const previous=diagnosis.stage;diagnosis.stage='geometry_helper';const fn=parts(functionSource(name));if(fn.params.length||!fn.body.some(token=>token.t==='i'&&token.v==='return'))throw Error('metric_parameters');localBody(reader(fn.body),new Set(),true);diagnosis.stage=previous;}
     continue;
    }
    if(metric&&['window','document','self'].includes(token.v)){
     let path=q.id();while(q.take('.'))path+='.'+q.id();
     if(!/^(?:(?:window|self)\.inner(?:Width|Height)|document\.(?:body|documentElement)\.(?:client|offset|scroll)(?:Width|Height)|document\.body)$/.test(path))throw Error('metric_path');continue;
    }
    if(token.t==='i'){if(!names.has(token.v)&&!['null','undefined','true','false','typeof'].includes(token.v))throw Error('unknown_read');q.i++;continue;}
    if(!['(',')','+','-','*','/','%','==','===','!=','!==','<','>','<=','>=','&&','||','!'].includes(token.v))throw Error('expression_operator');q.i++;
   }
  }
  function windowExpression(expression){
   const q=reader(expression),dollar=q.id();if(!['$','jQuery'].includes(dollar))throw Error('window_selector');dollars.add(dollar);
   const selector=argumentsOf(q,params);if(selector.length!==1||typeof selector[0]!=='string'||!/^#[A-Za-z_][\w:-]*$/.test(selector[0]))throw Error('window_id');
   q.need('.');q.need('window');q.need('(');const options=reader(q.group('{','}')),keys=new Set();
   while(options.i<options.list.length){const key=options.id();if(keys.has(key)||!['title','width','height','top','left','shadow','modal','iconCls','closed','onBeforeClose','minimizable','maximizable','collapsible','resizable','draggable'].includes(key))throw Error('window_option');keys.add(key);options.need(':');const value=until(options,[',']);pure(value,locals);
    if(key==='onBeforeClose'){if(value.length!==1||!params.has(value[0].v)||params.get(value[0].v)!=null)throw Error('callback');callbackName=value[0].v;}
    if(['modal','closed'].includes(key)&&!(value.length===1&&value[0].v==='true'))throw Error('window_mode');
    if(key==='title'||key==='iconCls'){const v=value.length===1?(value[0].t==='s'?value[0].v:params.get(value[0].v)):null;if(typeof v!=='string'||v.length>100||/[<>&]/.test(v))throw Error('window_caption');}
    if(!options.take(','))break;
   }
   if(!['title','width','height','modal','closed'].every(key=>keys.has(key)))throw Error('window_contract');
   q.need(')');if(q.i!==q.list.length)throw Error('window_chain');windowId=selector[0].slice(1);configured++;
  }
  function localBody(q,names,metric=false){
   while(q.i<q.list.length){
    if(q.take(';'))continue;
    if(q.take('if')){pure(q.group('(',')'),names,metric);if(q.peek()==='{')localBody(reader(q.group('{','}')),names,metric);else statement(q,names,metric);if(q.take('else')){if(q.peek()==='{')localBody(reader(q.group('{','}')),names,metric);else statement(q,names,metric);}continue;}
    if(q.take('return')){if(!metric)throw Error('display_return');pure(until(q,[';']),names,true);q.need(';');continue;}
    statement(q,names,metric);
   }
  }
  function statement(q,names,metric){
   const declaration=['var','let','const'].includes(q.peek());if(declaration)q.i++;
   const name=q.id();if(declaration){if(names.has(name))throw Error('redeclared');names.add(name);}else if(!names.has(name))throw Error('nonlocal_write');
   if(!metric&&name===windowLocal&&q.take('.')){q.need('window');q.need('(');const mode=q.list[q.i++];if(mode?.t!=='s'||mode.v!=='open')throw Error('window_action');q.need(')');q.need(';');opened++;return;}
   if(declaration&&q.take(';'))return;
   q.need('=');assigned.add(name);const expression=until(q,[';']);q.need(';');
   if(!metric&&['$','jQuery'].includes(expression[0]?.v)){windowExpression(expression);windowLocal=name;}else pure(expression,names,metric);
  }
  localBody(reader(helper.body),locals);
  if(configured!==1||opened!==1||callbackName&&assigned.has(callbackName)||
    helper.params.some(name=>typeof params.get(name)==='string'&&assigned.has(name)))return finish('display_contract');
  diagnosis.stage='popup_structure';
  const container=doc.getElementById(load.id),popup=doc.getElementById(windowId);
  if(diagnostic){
   const structure=element=>element?{exists:true,id:element.id.slice(0,160),tag:element.tagName.toLowerCase(),classes:[...element.classList].slice(0,12).map(name=>name.slice(0,80)),visible:!!visible(element)}:{exists:false};
   diagnosis.dom={container:structure(container),popup:structure(popup),contains:!!popup?.contains(container),sameElement:!!container&&container===popup};
  }
  if(!container||!popup||container===popup||!popup.contains(container)||!popup.matches('.window-body,.easyui-window')||visible(popup))return finish('popup_contract');
  diagnosis.stage='jquery_methods';
  for(const name of dollars){const jq=own(view,name),fn=typeof jq==='function'&&own(jq,'fn');if(!fn||typeof own(fn,'jquery')!=='string')return finish('jquery_contract');functions.push(jq);for(const method of jqueryMethods){const implementation=own(fn,method);if(typeof implementation!=='function')return finish('jquery_method_contract');functions.push(implementation);}}
  objects.push(container,popup);
  return proof({kind:'get-form',url:url.href,containerId:load.id,popupId:windowId});
 }catch(error){return finish(/^[a-z_]{1,50}$/.test(error.message||'')?error.message:'inspection_error');}
}
