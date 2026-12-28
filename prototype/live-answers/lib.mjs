// PROTOTYPE, throwaway. Shared: key loading, API calls, spend ledger with a hard stop.
import fs from 'node:fs'; import path from 'node:path'; import {fileURLToPath} from 'node:url';
export const DIR=path.dirname(fileURLToPath(import.meta.url)); export const OUT=path.join(DIR,'out');
const env=fs.readFileSync(path.join(DIR,'../../../../../.env'),'utf8');
const KEY=(env.match(/^\s*SARVAM?_API_KEY\s*=\s*["']?([^"'\s]+)/m)||[])[1]; if(!KEY)throw Error('no key in .env');
export const CAP=9.5;
const LEDGER=path.join(OUT,'ledger.jsonl');
export const readJ=(f,d)=>fs.existsSync(path.join(OUT,f))?JSON.parse(fs.readFileSync(path.join(OUT,f),'utf8')):d;
export const writeJ=(f,o)=>fs.writeFileSync(path.join(OUT,f),JSON.stringify(o,null,1));
const rows=()=>fs.existsSync(LEDGER)?fs.readFileSync(LEDGER,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l)):[];
export function spend(what,inr,detail){fs.appendFileSync(LEDGER,JSON.stringify({t:new Date().toISOString(),what,inr,detail})+'\n');}
export const total=()=>rows().reduce((a,x)=>a+x.inr,0);
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export async function api(p,body,method='POST'){
  if(method==='POST'&&total()>=CAP)throw Error(`spend cap reached: ₹${total().toFixed(2)}`);
  for(let i=0;;i++){
    let r;try{r=await fetch('https://api.sarvam.ai'+p,{method,headers:{'api-subscription-key':KEY,'content-type':'application/json'},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(240000)});}
    catch(e){if(i<3){await sleep(3000);continue;}throw e;}
    if(r.ok)return r.json();
    const t=await r.text(); if([429,500,502,503].includes(r.status)&&i<4){await sleep(4000*(i+1));continue;}
    throw Error(`${p} ${r.status} ${t.slice(0,400)}`);
  }}
export async function chat(label,messages,{model="sarvam-105b",schema,effort='low',temperature,max_tokens=4096}={}){
  for(let i=0;i<2;i++){
    const off=effort==='none',b={model,messages,max_tokens,reasoning_effort:off?null:effort};
    if(temperature!=null)b.temperature=temperature;
    if(schema)b.response_format={type:'json_schema',json_schema:{name:'out',strict:true,schema}};
    const r=await api(off?'/v1/chat/completions':'/v2/chat/completions',b),u=r.usage||{};
    spend('105b '+label,(u.prompt_tokens||0)*10/1e6+(u.completion_tokens||0)*25/1e6,{in:u.prompt_tokens,out:u.completion_tokens,finish:r.choices[0].finish_reason});
    const c=r.choices[0].message.content||'';
    if(!schema&&c.trim())return c.trim();
    try{return JSON.parse(c)}catch{console.log('  retry',label,r.choices[0].finish_reason,c.length)}
  } throw Error('no usable output: '+label);}
export async function prism(label,state,questions){
  const r=await api('/v2/systemone',{model:'sarvam-prism',state,questions});
  spend('prism '+label,(r.usage?.input_tokens||0)*4/1e6,r.usage);
  return Object.fromEntries(Object.entries(r.answers).map(([k,v])=>[k,v.noul]));}
