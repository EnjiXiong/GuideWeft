import http from 'node:http';
import {readFile} from 'node:fs/promises';
const page=await readFile(new URL('../fixtures/portal/index.html',import.meta.url));
let audit={submissions:0,saves:0};
const server=http.createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.url==='/__audit'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(audit));return;}
 if(req.method==='POST'){if(req.url==='/submit')audit.submissions++;else audit.saves++;res.end('Synthetic action recorded');return;}
 res.setHeader('Content-Type','text/html;charset=utf-8');res.end(page);
});
server.listen(Number(process.env.PORT||48655),'127.0.0.1',()=>console.log('SAGE synthetic portal ready on loopback'));
