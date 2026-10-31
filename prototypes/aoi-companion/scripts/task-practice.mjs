import http from 'node:http';
import {readFile} from 'node:fs/promises';
const routes={'/':'index.html','/request':'request.html','/records':'records.html','/guide':'guide.md'};
const server=http.createServer(async(req,res)=>{
 const name=routes[new URL(req.url,'http://localhost').pathname];
 if(req.method!=='GET'||!name){res.writeHead(404);res.end('Not available');return;}
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Type',name.endsWith('.md')?'text/plain;charset=utf-8':'text/html;charset=utf-8');
 res.end(await readFile(new URL('../fixtures/task-guide/'+name,import.meta.url)));
});
server.listen(Number(process.env.PORT||48656),'127.0.0.1',()=>console.log('SAGE invented task portal ready'));
