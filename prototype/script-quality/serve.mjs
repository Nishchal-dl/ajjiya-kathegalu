// PROTOTYPE. node serve.mjs -> http://localhost:4735 . Which version is which stays on the server until both scenes are judged.
import http from 'node:http';import fs from 'node:fs';import {readJ,writeJ} from './lib.mjs';
const all=readJ('all.json'),SC=readJ('scenes.json');let key=readJ('key.json');
if(!key){key={};for(const s of SC){const a=['A','B','C','D'];for(let i=3;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}key[s.id]=a;}writeJ('key.json',key);}
const NAME={A:'Sarvam, the current way',B:'Sarvam tells it freely, then retells it as speech',C:"Claude rewrites Sarvam's best draft",D:'Claude writes from the book alone'};
const get=(s,v)=>all.find(x=>x.scene===s&&x.v===v),done=j=>SC.every(s=>j?.[s.id]?.best);
const data=()=>({scenes:SC.map(s=>({id:s.id,title:s.title,pages:s.id==='sisters'?[31,32]:[35,36],src:s.src,versions:key[s.id].map((v,i)=>({n:i+1,times:readJ('times.json',{})[s.id+'-'+(i+1)],lines:get(s.id,v).lines.map(l=>({type:l.type,kn:l.kn,src:l.src}))}))})),judge:readJ('judge.json',{})});
http.createServer((q,r)=>{const u=q.url.split('?')[0],J=o=>{r.setHeader('content-type','application/json');r.end(JSON.stringify(o));};
 if(q.method==='POST'&&u==='/save'){if((q.headers.origin||'')!=='http://localhost:4735'){r.statusCode=403;return r.end();}let b='';q.on('data',c=>b+=c).on('end',()=>{try{writeJ('judge.json',JSON.parse(b));J({ok:1});}catch{r.statusCode=400;r.end();}});return;}
 if(u==='/data')return J(data());
 if(u==='/key')return done(readJ('judge.json',{}))?J(SC.map(s=>({id:s.id,versions:key[s.id].map(v=>{const x=get(s.id,v);return{name:NAME[v],copied:x.copied,flagged:x.lines.filter(l=>l.whole<.8||l.words&&l.words.min<.3).length,of:x.lines.length}})}))):(r.statusCode=403,r.end());
 const m=u.match(/^\/page\/(31|32|35|36)$/);if(m){r.setHeader('content-type','image/jpeg');return fs.createReadStream(`${process.argv[2]||new URL("out/pages",import.meta.url).pathname.replace(/^\/(\w:)/,"$1")}/${String(+m[1]+40).padStart(3,'0')}.jpg`).pipe(r);}
 const w=u.match(/^\/audio\/((?:sisters|cars)-[1-4])$/);if(w){r.setHeader('content-type','audio/wav');return r.end(fs.readFileSync(new URL('out/audio/'+w[1]+'.wav',import.meta.url)));}
 if(u==='/'){r.setHeader('content-type','text/html; charset=utf-8');return r.end(fs.readFileSync(new URL('judge.html',import.meta.url)));}r.statusCode=404;r.end();
}).listen(4735,'127.0.0.1',()=>console.log('http://localhost:4735'));
