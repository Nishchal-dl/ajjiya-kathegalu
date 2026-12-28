// PROTOTYPE. node serve.mjs -> http://localhost:4736 . Order is shuffled per question and stays on the server.
import http from 'node:http';import fs from 'node:fs';import {readJ,writeJ,OUT} from './lib.mjs';
const all=readJ('answers.json'),src=Object.fromEntries(readJ('scenes.json').flatMap(s=>s.src).map(x=>[x.id,x.text]));
const ids=['q1','q3','q4','q7','q8','r1','r2','o1'];let key=readJ('key.json');
if(!key){key={};for(const id of ids){const a=[1,2,3];for(let i=2;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}key[id]=a;}writeJ('key.json',key);}
const EN={q1:'Where did the money for her sister’s studies come from?',q3:'How did she learn maths?',q4:'Did she like the university in Paris?',q7:'Did the officials let her in?',q8:'How did the X-rays help the soldiers?',r1:'You told her: “My mother sold her bangles to pay my college fees.”',r2:'You told her: “I would have stayed home, Ajji. I would have been scared.”',o1:'Your name is Ravi. Last time you told her: “I like drawing, but I gave it up.”'};
const KN={r1:'ನಮ್ಮಮ್ಮ ತನ್ನ ಬಳೆ ಮಾರಿ ನನ್ನ ಕಾಲೇಜ್ ಫೀಸ್ ಕಟ್ಟಿದ್ರು.',r2:'ನಾನಾಗಿದ್ರೆ ಮನೇಲೇ ಇರ್ತಿದ್ದೆ ಅಜ್ಜಿ, ನಂಗೆ ಭಯ ಆಗ್ತಿತ್ತು.',o1:'ನಂಗೆ ಚಿತ್ರ ಬಿಡಿಸೋದು ಇಷ್ಟ, ಆದ್ರೆ ಬಿಟ್ಟುಬಿಟ್ಟೆ.'};
const get=(id,v)=>all.find(a=>a.id===id&&a.v===v);
http.createServer((q,r)=>{const u=q.url.split('?')[0],J=o=>{r.setHeader('content-type','application/json');r.end(JSON.stringify(o));};
 if(q.method==='POST'&&u==='/save'){if(q.headers.origin!=='http://localhost:4736'){r.statusCode=403;return r.end();}let b='';q.on('data',c=>b+=c).on('end',()=>{try{writeJ('judge.json',JSON.parse(b));J({ok:1});}catch{r.statusCode=400;r.end();}});return;}
 if(u==='/data')return J({judge:readJ('judge.json',{}),items:ids.map(id=>({id,kind:id[0]==='q'?'question':id[0]==='r'?'reply':'opening',kn:KN[id]||get(id,1).q,en:EN[id],cards:key[id].map((v,i)=>{const a=get(id,v);return{n:i+1,lines:a.kept.map(l=>l.kn),src:[...new Set(a.kept.flatMap(l=>l.src||[]))].map(s=>src[s])};})}))});
 const m=u.match(/^\/audio\/([qro]\d)-([123])$/);if(m&&key[m[1]]){const b=fs.readFileSync(`${OUT}/audio/${m[1]}-${key[m[1]][m[2]-1]}.wav`);r.setHeader('content-type','audio/wav');r.setHeader('content-length',b.length);return r.end(b);}
 if(u==='/'){r.setHeader('content-type','text/html; charset=utf-8');return r.end(fs.readFileSync(new URL('judge.html',import.meta.url)));}r.statusCode=404;r.end();
}).listen(4736,'127.0.0.1',()=>console.log('http://localhost:4736'));
