// PROTOTYPE. node prototype/harness-episode/serve.mjs -> http://localhost:4311
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';const D=path.dirname(fileURLToPath(import.meta.url)),O=path.join(D,'out');
http.createServer((q,r)=>{const u=q.url.split('?')[0];
 if(q.method==='POST'&&u==='/save'){let b='';q.on('data',c=>b+=c).on('end',()=>{try{JSON.parse(b);fs.writeFileSync(path.join(O,'verdicts.json'),b);r.end('ok');}catch{r.statusCode=400;r.end();}});return;}
 const f=u==='/'?path.join(D,'review.html'):/^\/(review|verdicts|audio)\.json$/.test(u)?path.join(O,u):/^\/[\w-]+\.wav$/.test(u)?path.join(O,u):null;
 if(!f||!fs.existsSync(f)){r.statusCode=404;return r.end();}const s=fs.statSync(f).size,t=f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.wav')?'audio/wav':'application/json';const m=/bytes=(\d+)-(\d*)/.exec(q.headers.range||'');
 if(m){const a=+m[1],e=m[2]?+m[2]:s-1;r.writeHead(206,{'content-type':t,'content-range':`bytes ${a}-${e}/${s}`,'accept-ranges':'bytes','content-length':e-a+1});return fs.createReadStream(f,{start:a,end:e}).pipe(r);}
 r.writeHead(200,{'content-type':t,'content-length':s,'accept-ranges':'bytes','cache-control':'no-store'});fs.createReadStream(f).pipe(r);}).listen(4311,'127.0.0.1',()=>console.log('http://localhost:4311'));
