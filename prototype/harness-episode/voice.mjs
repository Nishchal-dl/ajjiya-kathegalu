// PROTOTYPE. node voice.mjs test | all | join. One request per line, clips kept; join trims, levels, adds pauses, writes line times.
import fs from 'node:fs';import path from 'node:path';import {api,spend,total,readJ,writeJ,OUT} from './lib.mjs';
const SR=24000,GAP=.4,SCENE=1.0,C=path.join(OUT,'clips');fs.mkdirSync(C,{recursive:true});
const v=readJ('verdicts.json');const REDO=process.argv[2]==='redo'?process.argv.slice(3):[]; // redo: lines the owner corrected and asked for by name
if(!v?.approved&&!REDO.length)throw Error('script not approved');
const parts=readJ('review.json').script.map((p,pi)=>({part:p.part,lines:p.lines.map((l,li)=>({...l,...(v.lines?.[pi+'.'+li]||{}),id:`${pi}-${li}`})).filter(l=>!l.cut)}));
// owner-approved wording fixes, cuts, and the question in the middle (after scene 2, just before the moment)
const fx=readJ('fixes.json',{replace:[],cut:[]});for(const p of parts){p.lines=p.lines.filter(l=>!fx.cut.includes(l.id)).map(l=>{const r=fx.replace.find(x=>x.id===l.id);return r?{...l,kn:r.kn,type:r.type}:l;});}
if(fx.middle)parts.find(p=>p.part==='scene 2').lines.push({id:'2-q',type:'aside',kn:fx.middle,tag:'',src:[]});
const all=parts.flatMap(p=>p.lines),file=l=>path.join(C,l.id+'.wav');
async function say(l){if(fs.existsSync(file(l)))return;const text=(l.tag?l.tag+' ':'')+l.kn;if([...text].length>500)throw Error('too long '+l.id);
 const r=await api('/text-to-speech',{model:'bulbul:v4-pro',speaker:'suchitra_kn_narration',language_code:'kn-IN',text,pace:.85,speech_sample_rate:SR,output_audio_codec:'wav'});
 fs.writeFileSync(file(l),Buffer.from(r.audios[0],'base64'));spend('tts v4-pro (est ₹1.7/1000)',[...text].length*1.7/1000,{chars:[...text].length,id:l.id});}
const pcm=f=>{const b=fs.readFileSync(f);let o=12,sr,ch,bits;for(;;){const id=b.toString('latin1',o,o+4),n=b.readUInt32LE(o+4);if(id==='fmt '){ch=b.readUInt16LE(o+10);sr=b.readUInt32LE(o+12);bits=b.readUInt16LE(o+22);}if(id==='data'){const e=Math.min(b.length,o+8+n);const s=new Float32Array((e-o-8)>>1);for(let i=0;i<s.length;i++)s[i]=b.readInt16LE(o+8+i*2)/32768;return{s,sr,ch,bits};}o+=8+n+(n&1);if(o>=b.length)throw Error('no data '+f);}};
const trim=s=>{const w=240,on=i=>{let e=0;for(let j=i;j<i+w&&j<s.length;j++)e+=s[j]*s[j];return Math.sqrt(e/w)>.006;};let a=0,z=s.length;while(a<z&&!on(a))a+=w;while(z>a&&!on(z-w))z-=w;return s.slice(Math.max(0,a-480),Math.min(s.length,z+960));};
const rms=s=>{let e=0,n=0;for(const x of s)if(Math.abs(x)>.01){e+=x*x;n++;}return Math.sqrt(e/(n||1));};
const wav=(f,s)=>{const b=Buffer.alloc(44+s.length*2);b.write('RIFF',0);b.writeUInt32LE(36+s.length*2,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(SR,24);b.writeUInt32LE(SR*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(s.length*2,40);for(let i=0;i<s.length;i++)b.writeInt16LE(Math.max(-1,Math.min(1,s[i]))*32767,44+i*2);fs.writeFileSync(f,b);};
const M=process.argv[2];
if(M==='test'){const l=all.find(x=>x.tag)||all[0];await say(l);const p=pcm(file(l));console.log(l.id,l.tag,l.kn,p.sr,p.ch,p.bits,(p.s.length/p.sr).toFixed(2)+'s rms',rms(p.s).toFixed(3));}
if(M==='all'){const q=[...all];await Promise.all(Array.from({length:6},async()=>{while(q.length)await say(q.shift());}));console.log(fs.readdirSync(C).length,'clips of',all.length);}
if(M==='redo'){fs.mkdirSync(path.join(OUT,'clips-old'),{recursive:true});for(const l of all.filter(l=>REDO.includes(l.id))){if(fs.existsSync(file(l)))fs.renameSync(file(l),path.join(OUT,'clips-old',l.id+'-'+Date.now()+'.wav'));await say(l);console.log('redone',l.id,l.tag||'no tag',l.kn);}}
if(M==='join'||M==='all'||M==='redo'){const raw=new Map(all.map(l=>[l.id,pcm(file(l))]));const lv=[...raw.values()].map(p=>rms(p.s)).sort((a,b)=>a-b),mid=lv[lv.length>>1];console.log('sample rates',[...new Set([...raw.values()].map(p=>p.sr+'/'+p.ch))],'level spread before',(20*Math.log10(lv.at(-1)/lv[0])).toFixed(1)+' dB');
 const out=[];for(const [name,f,ps] of [['Story B: opening to closing question','main.wav',parts.filter(p=>p.part!=='teaser')],['Teaser','teaser.wav',parts.filter(p=>p.part==='teaser')]]){const chunks=[],times=[];let t=0;const push=s=>{chunks.push(s);t+=s.length;};
  ps.forEach((p,pi)=>p.lines.forEach((l,li)=>{if(chunks.length)push(new Float32Array(Math.round((li?GAP:SCENE)*SR)));const s=trim(raw.get(l.id).s),r=rms(s),g=Math.min(mid/r,.95/s.reduce((m,x)=>Math.max(m,Math.abs(x)),0));const a=t/SR;push(s.map(x=>x*g));times.push({part:p.part,n:li+1,start:+a.toFixed(2),end:+(t/SR).toFixed(2),kn:l.kn,tag:l.tag||'',type:l.type});}));
  const s=new Float32Array(t);let o=0;for(const c of chunks){s.set(c,o);o+=c.length;}wav(path.join(OUT,f),s);out.push({name:`${name} (${Math.floor(t/SR/60)}:${String(Math.round(t/SR%60)).padStart(2,'0')})`,file:'/'+f,times});console.log(f,(t/SR).toFixed(1)+'s',times.length,'lines, longest',Math.max(...times.map(x=>x.end-x.start)).toFixed(1)+'s');}
 writeJ('audio.json',out);}
console.log('₹'+total().toFixed(2));
