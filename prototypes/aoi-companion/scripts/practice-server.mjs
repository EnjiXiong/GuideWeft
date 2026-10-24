// Local, disposable practice page. Never use production workflows as a test fixture.
import http from 'node:http';
import {mkdir,writeFile} from 'node:fs/promises';
const page=`<!doctype html><html lang="zh"><meta charset="utf-8"><title>SAGE practice portal</title>
<style>body{font:18px system-ui;max-width:720px;margin:80px auto;background:#f4f7fb;color:#172d49}main{background:white;padding:32px;border-radius:16px}label,input,button{display:block;margin:16px 0}input,button{font:inherit;padding:10px}p{line-height:1.8}</style>
<main><h1>SAGE 练习门户</h1><p id="hint">申请资源前，请先填写项目名称。这个练习页没有真实审批或费用，提交后只会显示练习结果。</p>
<form action="/result" method="get"><label for="project">项目名称 / Project title</label><input id="project" name="project" autocomplete="off"><button type="submit">提交练习 / Submit practice</button></form><p>提示：先确认项目名称，再检查结果页面。</p></main></html>`;
let submissions=0;
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/status'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({submissions}));return;}
 res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Cache-Control','no-store');
 if(url.pathname==='/result'){submissions++;res.end('<!doctype html><title>SAGE practice complete</title><h1>练习已完成</h1><p>项目名称已收到。这不会创建真实申请。</p>');}
 else res.end(page);
});
server.listen(0,'127.0.0.1',async()=>{await mkdir('.runtime',{recursive:true});const state={url:`http://127.0.0.1:${server.address().port}/`,pid:process.pid};await writeFile('.runtime/practice.json',JSON.stringify(state));console.log('SAGE local practice server ready.');});
