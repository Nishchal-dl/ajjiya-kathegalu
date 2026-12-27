// PROTOTYPE. node prototype/first-arrival/serve.mjs         -> http://localhost:4314
//            node prototype/first-arrival/serve.mjs --lan   -> also reachable from a phone on the same wifi
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath} from 'node:url';
const D=path.dirname(fileURLToPath(import.meta.url)),lan=process.argv.includes('--lan');
const T={'index.html':'text/html; charset=utf-8','app.js':'text/javascript; charset=utf-8'};
http.createServer((q,r)=>{const u=q.url.split('?')[0],n=u==='/'?'index.html':u.slice(1);if(!T[n]){r.statusCode=404;return r.end();}
 r.writeHead(200,{'content-type':T[n],'cache-control':'no-store'});fs.createReadStream(path.join(D,n)).pipe(r);
}).listen(4314,lan?'0.0.0.0':'127.0.0.1',()=>{console.log('http://localhost:4314');if(lan)for(const a of Object.values(os.networkInterfaces()).flat())if(a.family==='IPv4'&&!a.internal)console.log(`phone: http://${a.address}:4314`);});
