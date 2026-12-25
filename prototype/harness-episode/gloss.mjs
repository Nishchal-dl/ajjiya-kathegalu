// PROTOTYPE. English + Kannada translation of every source sentence, plain-line output -> out/gloss.json
import {chat,writeJ,total} from './lib.mjs'; import {SENT} from './common.mjs';
const sysFor=L=>`Translate each numbered sentence of a 19th-century Bengali autobiography (Rassundari Devi; "I" is her) into ${L}. Add nothing, drop nothing. Words: পাত/পাতটি = one loose leaf (page) of the book; কর্তা = her husband, master of the house; পাকের ঘর/হেঁশেল = kitchen; খোড়ী = firewood; ঘোমটা = veil; পুঁথি = manuscript book; চৌত্রিশ অক্ষর, ফলা বানান = the 34 letters with their conjunct spellings; দুই প্রহর রাত্রি = midnight.\nOutput exactly one line per sentence and nothing else: id | translation`;
const run=async(L,key,g)=>{let todo=SENT;for(let r=0;r<3&&todo.length;r++){const ch=[];for(let i=0;i<todo.length;i+=8)ch.push(todo.slice(i,i+8));
 const out=(await Promise.all(ch.map(c=>chat('gloss '+key,[{role:'system',content:sysFor(L)},{role:'user',content:c.map(s=>`${s.id} | ${s.text}`).join('\n')}],{effort:'none',temperature:.3,max_tokens:2500})))).join('\n');
 for(const l of out.split('\n')){const m=l.match(/^\s*(\d+\.\d+)\s*\|\s*(.+)$/);if(m)(g[m[1]]??={})[key]=m[2].trim();}todo=SENT.filter(s=>!g[s.id]?.[key]);console.log(key,'round',r,'missing',todo.length);}};
const g={};await Promise.all([run('faithful plain English','en',g),run('simple, faithful Kannada in Kannada script','kn',g)]);
writeJ('gloss.json',g);for(const s of SENT)console.log(s.id+(s.page2?'-'+s.page2:''),g[s.id]?.en);console.log('₹'+total().toFixed(2));
