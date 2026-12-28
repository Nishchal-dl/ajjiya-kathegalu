// PROTOTYPE. node ocr.mjs <pagesDir> : machine-read book pages 31,32,35,36 -> out/ocr.json
import fs from 'node:fs';import {spend,writeJ,sleep,total} from './lib.mjs';
const env=fs.readFileSync(new URL('../../../../../.env',import.meta.url),'utf8'),KEY=env.match(/^\s*SARVAM?_API_KEY\s*=\s*["']?([^"'\s]+)/m)[1],H={'api-subscription-key':KEY},B='https://api.sarvam.ai/doc-ai/v1/job/';
const j=async(u,o={})=>{const r=await fetch(B+u,{headers:H,...o});const t=await r.text();if(!r.ok)throw Error(u+' '+r.status+' '+t.slice(0,300));return JSON.parse(t)};
const out=await Promise.all([31,32,35,36].map(async p=>{const f=new FormData();f.append('file',new Blob([fs.readFileSync(`${process.argv[2]}/${String(p+40).padStart(3,'0')}.jpg`)],{type:'image/jpeg'}),p+'.jpg');f.append('language','kn-IN');f.append('output_format','md');f.append('content_type','printed');
 const {job_id}=await j('parse',{method:'POST',body:f});spend('vision page '+p,.5);let s;for(let i=0;i<50;i++){s=await j(job_id+'/status');if(!/pending|running|processing|queued/i.test(s.status))break;await sleep(2000);}
 let res;try{res=await j(job_id+'/results')}catch(e){res={err:e.message,dl:await j(job_id+'/download-url')}}return{p,status:s.status,res};}));
writeJ('ocr.json',out);for(const o of out)console.log(o.p,o.status,JSON.stringify(o.res).slice(0,700));console.log('₹'+total());
