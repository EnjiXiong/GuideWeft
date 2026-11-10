import {appendFile} from 'node:fs/promises';
import {loadMcpSdk} from '../../lib/mcp-sdk.mjs';
const sdk=await loadMcpSdk(),{Server,StdioServerTransport,ListToolsRequestSchema,CallToolRequestSchema}=sdk;
const log=event=>appendFile(process.env.SAGE_FAKE_MCP_AUDIT,JSON.stringify({...event,pid:process.pid})+'\n');
const server=new Server({name:'fake-browser-for-broker-tests',version:'1'},{capabilities:{tools:{}}});
server.oninitialized=()=>void log({kind:'initialize'});
server.setRequestHandler(ListToolsRequestSchema,()=>({tools:['read_status','evaluate_script','write','crash','strict_input'].map(name=>({name,description:'Synthetic test tool',inputSchema:name==='strict_input'?{type:'object',required:['pageId','function'],properties:{pageId:{type:'integer'},function:{type:'string'}},additionalProperties:false}:{type:'object',additionalProperties:true},annotations:{readOnlyHint:name==='read_status'}}))}));
server.setRequestHandler(CallToolRequestSchema,async request=>{
 const {name,arguments:args={}}=request.params;await log({kind:'start',name,marker:args.marker});
 if(name==='crash'){setTimeout(()=>process.exit(1),10);await new Promise(()=>{});}
 await new Promise(resolve=>setTimeout(resolve,args.delayMs||0));
 await log({kind:'finish',name,marker:args.marker});
 return {content:[{type:'text',text:JSON.stringify({pid:process.pid,name,marker:args.marker})}],...(args.errorAfterWrite?{isError:true}:{})};
});
process.stdin.once('end',()=>{void server.close().finally(()=>process.exit(0));});
await server.connect(new StdioServerTransport());
