#!/usr/bin/env node
import net from 'node:net';
import {lstat,realpath} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {brokerSocketPath} from '../lib/chrome-broker.mjs';

const argv=process.argv.slice(2);
if(argv.length!==2||argv[0]!=='--socket'){process.stderr.write('SAGE_CHROME_BROKER_UNAVAILABLE\n');process.exit(1);}
let socketPath;
try{
  socketPath=brokerSocketPath(argv[1]);
  const [parent,socket]=await Promise.all([lstat(dirname(socketPath)),lstat(socketPath)]);
  if(!parent.isDirectory()||parent.isSymbolicLink()||parent.uid!==process.getuid()||(parent.mode&0o077)!==0||
      await realpath(dirname(socketPath))!==resolve(dirname(socketPath))||!socket.isSocket()||socket.isSymbolicLink()||socket.uid!==process.getuid()||(socket.mode&0o077)!==0)
    throw new Error('invalid socket');
}catch{process.stderr.write('SAGE_CHROME_BROKER_UNAVAILABLE\n');process.exit(1);}
const socket=net.createConnection({path:socketPath});let connected=false,ending=false;
const stop=()=>{if(ending)return;ending=true;process.stdin.unpipe(socket);process.stdin.pause();socket.destroy();};
process.stdin.on('end',stop);process.stdin.on('error',stop);
process.stdout.on('error',stop);
process.once('SIGTERM',stop);process.once('SIGINT',stop);process.once('SIGHUP',stop);
socket.once('connect',()=>{connected=true;process.stdin.pipe(socket);socket.pipe(process.stdout,{end:false});});
socket.on('error',()=>{process.stderr.write('SAGE_CHROME_BROKER_UNAVAILABLE\n');process.exitCode=1;stop();});
socket.on('close',()=>{if(!ending&&connected){process.stderr.write('SAGE_CHROME_BROKER_UNAVAILABLE\n');process.exitCode=1;}stop();});
