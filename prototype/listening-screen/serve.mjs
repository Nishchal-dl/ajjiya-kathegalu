// PROTOTYPE. node prototype/listening-screen/serve.mjs         -> http://localhost:4313
//            node prototype/listening-screen/serve.mjs --lan   -> also reachable from a phone on the same wifi
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath} from 'node:url';
const D=path.dirname(fileURLToPath(import.meta.url)),lan=process.argv.includes('--lan');
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.wav':'audio/wav'};
http.createServer((q,r)=>{const u=q.url.split('?')[0],n=u==='/'?'index.html':u.slice(1);
 if(!['index.html','app.js','data.js','main.wav','teaser.wav'].includes(n)){r.statusCode=404;return r.end();}
 const f=path.join(D,n),s=fs.statSync(f).size,t=T[path.extname(n)],m=/bytes=(\d+)-(\d*)/.exec(q.headers.range||'');
 if(m){const a=+m[1],e=m[2]?Math.min(+m[2],s-1):s-1;r.writeHead(206,{'content-type':t,'content-range':`bytes ${a}-${e}/${s}`,'accept-ranges':'bytes','content-length':e-a+1});return fs.createReadStream(f,{start:a,end:e}).pipe(r);}
 r.writeHead(200,{'content-type':t,'content-length':s,'accept-ranges':'bytes','cache-control':'no-store'});fs.createReadStream(f).pipe(r);
}).listen(4313,lan?'0.0.0.0':'127.0.0.1',()=>{console.log('http://localhost:4313');if(lan)for(const a of Object.values(os.networkInterfaces()).flat())if(a.family==='IPv4'&&!a.internal)console.log(`phone: http://${a.address}:4313`);});
