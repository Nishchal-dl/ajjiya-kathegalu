// PROTOTYPE. Voice the chosen answers, one request per answer. Clips are kept so a rerun never pays twice.
import fs from 'node:fs';import {api,spend,total,readJ,sleep,OUT} from './lib.mjs';
fs.mkdirSync(OUT+'/audio',{recursive:true});const ids=['q1','q3','q4','q7','q8','r1','r2','o1'];
const jobs=readJ('answers.json').filter(a=>ids.includes(a.id)&&a.kept.length).map(a=>({f:`${OUT}/audio/${a.id}-${a.v}.wav`,t:a.kept.map(l=>l.kn).join(' ')})).filter(j=>!fs.existsSync(j.f));
const n=jobs.reduce((a,j)=>a+[...j.t].length,0);console.log(jobs.length,'clips',n,'chars, about ₹'+(n*.002).toFixed(2),'spent ₹'+total().toFixed(2));
if(total()+n*.002>9.9)throw Error('would pass the ₹10 stop');
await Promise.all(jobs.map(async(j,i)=>{await sleep(i*500);const s=Date.now(),r=await api('/text-to-speech',{model:'bulbul:v4-flash',speaker:'suchitra_kn_narration',language_code:'kn-IN',text:j.t,pace:.85,speech_sample_rate:24000,output_audio_codec:'wav'});fs.writeFileSync(j.f,Buffer.from(r.audios[0],'base64'));const c=[...j.t].length;spend('tts flash',c*.002,{chars:c,secs:(Date.now()-s)/1000});j.s=(Date.now()-s)/1000;}));
console.log('voice time',jobs.map(j=>j.s.toFixed(1)).join(' '),'| ₹'+total().toFixed(2));
