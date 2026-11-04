import {isAbsolute} from 'node:path';
import {InputError} from './attention.mjs';

// Explicit machine configuration only. The official provider resolves the live
// DevToolsActivePort on connection; a saved WebSocket endpoint expires on restart.
export function chromeAttachArgs(config) {
 if(typeof config.cli!=='string'||!isAbsolute(config.cli))throw new InputError('Chrome 连接配置缺少浏览器组件。');
 const args=[config.cli];
 if(config.userDataDir!==undefined){
  if(typeof config.userDataDir!=='string'||!isAbsolute(config.userDataDir))throw new InputError('Chrome 连接配置中的用户目录无效。');
  args.push('--auto-connect','--user-data-dir',config.userDataDir);
 }else{
  let endpoint;try{endpoint=new URL(config.endpoint);}catch{}
  if(!endpoint||!['ws:','wss:'].includes(endpoint.protocol)||!['localhost','127.0.0.1'].includes(endpoint.hostname)||endpoint.username||endpoint.password)
   throw new InputError('Chrome 连接需要本机浏览器地址。');
  args.push('--ws-endpoint',endpoint.href);
 }
 return [...args,'--no-usage-statistics','--no-performance-crux'];
}

export function matchingPage(pages,url) {
 const matches=pages.filter(p=>{try{return new URL(p.url).href===url;}catch{return false;}});
 const selected=matches.filter(p=>p.selected);
 if(selected.length===1)return selected[0];
 if(matches.length===1)return matches[0];
 if(matches.length>1)throw new InputError('该地址有多个标签页，无法确定任务页面。请先关闭不需要的重复标签页，再重新指导。','BROWSER_AMBIGUOUS_PAGE',409);
 return null;
}
