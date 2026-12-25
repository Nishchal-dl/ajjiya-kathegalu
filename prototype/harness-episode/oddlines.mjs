// PROTOTYPE. Find lines that may sound off: (1) Saaras transcript vs script, (2) Prism on grammar and naturalness, with known-bad controls.
import fs from 'node:fs';import {prism,readJ,writeJ,spend,total} from './lib.mjs';
const key=(fs.readFileSync('../../.env','utf8').match(/^\s*SARVAM?_API_KEY\s*=\s*["']?([^"'\s]+)/m))[1];
const L=readJ('review.json').script.flatMap((p,pi)=>p.lines.map((l,li)=>({id:`${pi}-${li}`,where:`${p.part} ${li+1}`,kn:l.kn})));
const norm=s=>s.replace(/[^\u0C80-\u0CFF]/g,'').normalize('NFC');
const dist=(a,b)=>{let d=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let p=d[0];d[0]=i;for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=t;}}return d[b.length];};
const Q={gram:{type:'noul',instructions:'Is `line` a grammatically correct spoken Kannada sentence, with the right verb form, case endings and no repeated or missing words?'},natural:{type:'noul',instructions:'Would a native Kannada speaker from Mysuru say `line` this way in conversation?'}};
const ctl=['ಅವಳು ಪುಸ್ತಕ ಓದ್ತಾಳೆ ಅಂತ ಕನಸು ಕಾಣ್ತಾಳೆ.','ಅವಳು ಮನೆಗೆ ಹೋಗ್ತಾರೆ ಅಂತ ಕನಸು ಬೀಳ್ತಾನೆ.','ಅವಳನ್ನ ಟೈಮ್ ಸಿಗೋದು ಇರಲಿಲ್ಲ.'];
async function stt(l){const f=new FormData();f.append('file',new Blob([fs.readFileSync(`out/clips/${l.id}.wav`)],{type:'audio/wav'}),'a.wav');f.append('model','saaras:v4');f.append('language_code','kn-IN');f.append('mode','transcribe');
 for(let i=0;i<3;i++){const r=await fetch('https://api.sarvam.ai/speech-to-text',{method:'POST',headers:{'api-subscription-key':key},body:f});if(r.ok){spend('saaras check',fs.statSync(`out/clips/${l.id}.wav`).size/48000/60*.49,{id:l.id});return(await r.json()).transcript;}if(r.status!==429)throw Error(r.status+await r.text());await new Promise(x=>setTimeout(x,5000));}}
const q=[...L];await Promise.all([Promise.all(Array.from({length:8},async()=>{while(q.length){const l=q.shift();l.heard=await stt(l);const a=norm(l.kn),b=norm(l.heard);l.err=dist(a,b)/a.length;}})),Promise.all(L.map(async l=>Object.assign(l,await prism('natural',{line:l.kn},Q))))]);
const c=await Promise.all(ctl.map(k=>prism('natural',{line:k},Q)));console.log('controls good,bad,bad',c.map(x=>x.gram.toFixed(2)+'/'+x.natural.toFixed(2)).join('  '));
writeJ('oddlines.json',L);console.log('\nHEARD DIFFERENTLY');[...L].sort((a,b)=>b.err-a.err).slice(0,9).forEach(l=>console.log(l.where,l.err.toFixed(2),'\n  script',l.kn,'\n  heard ',l.heard));
console.log('\nLOWEST grammar/natural');[...L].sort((a,b)=>a.gram+a.natural-b.gram-b.natural).slice(0,14).forEach(l=>console.log(l.where,l.gram.toFixed(2)+'/'+l.natural.toFixed(2),l.kn));console.log('median',L.map(l=>l.gram).sort()[25].toFixed(2),L.map(l=>l.natural).sort()[25].toFixed(2),'₹'+total().toFixed(2));
