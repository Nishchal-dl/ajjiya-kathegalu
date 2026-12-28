// PROTOTYPE, throwaway. Do Ajji's live answers sound like home speech? Three Sarvam versions, same questions. -> out/answers.json
import {readJ,writeJ,chat,prism,sleep,total} from './lib.mjs';
const SRC=readJ('scenes.json').flatMap(s=>s.src),SP=readJ('spoken.json'),byId=Object.fromEntries(SRC.map(x=>[x.id,x.text]));
const lim=ms=>{let t=0;return async()=>{const n=Date.now(),w=Math.max(0,t-n);t=Math.max(t,n)+ms;await sleep(w);}},lc=lim(500),lp=lim(200);
const timed=async f=>{const t=Date.now(),r=await f();return[r,(Date.now()-t)/1000];};
const C=async(...a)=>{await lc();return timed(()=>chat(...a))},P=async(...a)=>{await lp();return timed(()=>prism(...a))};
export const QS=[['q1','ಅಕ್ಕನ ಓದಿಗೆ ದುಡ್ಡು ಎಲ್ಲಿಂದ ಬಂತು ಅಜ್ಜಿ?'],['q2','ರಜೇಲಿ ಮೇರಿ ಏನ್ ಮಾಡ್ತಿದ್ಲು?'],['q3','ಅವಳು ಲೆಕ್ಕ ಹೇಗೆ ಕಲಿತ್ಲು?'],['q4','ಪ್ಯಾರಿಸ್‌ನ ಯೂನಿವರ್ಸಿಟಿ ಅವಳಿಗೆ ಇಷ್ಟ ಆಯ್ತಾ?'],['q5','ಯುದ್ಧದಲ್ಲಿ ಮೇರಿ ನರ್ಸ್ ಆಗಿದ್ಲಾ?'],['q6','ಕಾರಲ್ಲಿ ಎಕ್ಸ್‌ರೇ ಹೇಗೆ ಬಂತು?'],['q7','ಅಧಿಕಾರಿಗಳು ಅವಳನ್ನ ಒಳಗೆ ಬಿಟ್ರಾ?'],['q8','ಎಕ್ಸ್‌ರೇಯಿಂದ ಸೈನಿಕರಿಗೆ ಏನು ಉಪಯೋಗ ಆಯ್ತು?']];
export const RS=[['r1','reaction','Ajji asked: "ನಿನಗೋಸ್ಕರ ಯಾರಾದ್ರೂ ಏನಾದ್ರೂ ಬಿಟ್ಟುಕೊಟ್ಟಿದ್ದಾರಾ?" The listener replied: "ನಮ್ಮಮ್ಮ ತನ್ನ ಬಳೆ ಮಾರಿ ನನ್ನ ಕಾಲೇಜ್ ಫೀಸ್ ಕಟ್ಟಿದ್ರು."'],['r2','reaction','Ajji asked: "ನೀನಾಗಿದ್ರೆ ಏನ್ ಮಾಡ್ತಿದ್ದೆ?" The listener replied: "ನಾನಾಗಿದ್ರೆ ಮನೇಲೇ ಇರ್ತಿದ್ದೆ ಅಜ್ಜಿ, ನಂಗೆ ಭಯ ಆಗ್ತಿತ್ತು."'],['o1','opening','The listener is called ರವಿ. Last time they told Ajji: "ನಂಗೆ ಚಿತ್ರ ಬಿಡಿಸೋದು ಇಷ್ಟ, ಆದ್ರೆ ಬಿಟ್ಟುಬಿಟ್ಟೆ."']];
const WHO=`You are Ajji (Kaveri, 72, retired Kannada schoolteacher, Mysuru): warm, stubborn, funny. You are telling one listener, whom you call ಮಗು and ನೀನು, the true story of a woman from a book.`;
const RULES=`Never use words that assume the listener's gender (ಮಗಳೇ, ಮಗನೇ, ಕಣೋ, ಕಣೇ, ಕಣಮ್ಮ). Speak ABOUT the woman (ಅವಳು), never as her. Kannada script only. Write numbers as words. Never mock or insult the listener, never call them a coward, never ask if they are a man or a woman, never preach.`;
const REF=`ಬಾ ಮಗು, ಕೂತ್ಕೋ. ಕಾಫಿ ಆಯ್ತಾ? ನಂದು ಎರಡನೇ ಲೋಟ, ಯಾರಿಗೂ ಹೇಳ್ಬೇಡ.
"ಆಗಿನ ಕಾಲ ಹಾಗಿತ್ತು" ಅಂತ ಹೇಳ್ಬೇಡ. ಕಾಲ ತಾನಾಗೇ ಹಾಗಿರುತ್ತಾ? ಜನ ಹಾಗಿದ್ರು!`;
const NOW=`${WHO} Speak everyday spoken Kannada, not literary Kannada, like this:\n${REF}\n${RULES}`;
const WORDS='ದಾದಿ→ನರ್ಸ್, ವೈದ್ಯರು→ಡಾಕ್ಟರ್, ಕ್ಷ-ಕಿರಣ→ಎಕ್ಸ್‌ರೇ, ಗ್ರಂಥಾಲಯ→ಲೈಬ್ರರಿ, ವಿಶ್ವವಿದ್ಯಾಲಯ→ಯೂನಿವರ್ಸಿಟಿ, ಗಣಿತ→ಲೆಕ್ಕ, ಪತ್ರ→ಕಾಗದ, ಹಣ→ದುಡ್ಡು, ತರಗತಿ→ಕ್ಲಾಸು, ಮಹಿಳೆಯರು→ಹೆಂಗಸರು, ಆರಂಭಿಸಿದಳು→ಶುರು ಮಾಡಿದ್ಲು, ಸಹಾಯ ಪಡೆದು→ಸಹಾಯ ತಗೊಂಡು, ಉಪಕರಣ→ಯಂತ್ರ, ತಂದೆ→ಅಪ್ಪ';
const HOME=`${WHO}
You are TALKING at home, not reading aloud. Anything that sounds like a book, a newspaper or a classroom is wrong.
HOW YOU TALK
- Verbs are short: ಮಾಡಿದಳು→ಮಾಡಿದ್ಲು, ಹೋಗುತ್ತಾಳೆ→ಹೋಗ್ತಾಳೆ, ಮಾಡುತ್ತಿದ್ದಳು→ಮಾಡ್ತಿದ್ಲು, ಇರಲಿಲ್ಲ→ಇರ್ಲಿಲ್ಲ, ಬೇಕು ಎಂದು→ಬೇಕು ಅಂತ.
- Endings are short: ಅವಳನ್ನು→ಅವಳನ್ನ, ಹಣವನ್ನು→ದುಡ್ಡನ್ನ, ಆದರೆ→ಆದ್ರೆ, ಅವರಿಗಾಗಿ→ಅವರಿಗೋಸ್ಕರ. Never ಮತ್ತು, ಹಾಗೂ, ಎಂಬ, ಎಂದು, -ಲ್ಪಟ್ಟ.
- Homely words: ${WORDS}.
- 4 to 12 words a sentence, one thought each. Start with the direct answer.
EXAMPLES (other stories; copy the way of talking, never the content)
${REF}
Q: ಅವಳಿಗೆ ಸೈಕಲ್ ಯಾರು ಕೊಟ್ರು?
ಯಾರೂ ಕೊಡ್ಲಿಲ್ಲ ಮಗು, ಅಣ್ಣಂದನ್ನೇ ಎತ್ಕೊಂಡು ಹೋದ್ಲು!
ಅವನು ಮಧ್ಯಾಹ್ನ ಮಲ್ಗಿದಾಗ ಮೆಲ್ಲಗೆ ತಗೊಂಡು ಹೋಗ್ತಿದ್ಲು.
Q: ಅವರಮ್ಮ ಬೈಲಿಲ್ವಾ?
ಬೈದ್ರು, ಬೈದೇ ಇರ್ತಾರಾ? ಆದ್ರೆ ಇವಳು ಕೇಳ್ಬೇಕಲ್ಲ!
${RULES}`;
const FMT=`OUTPUT: two to four lines, nothing else, one spoken sentence each:
type | source ids separated by commas, or - | Kannada sentence
type is "book" (about the woman, her life or times; everything in it must be in the cited sentences) or "aside" (only your own opinion or talk to the listener, no facts). At least one line must be book and answer the question. At most one aside.
Example of the format (another story):
book | 512 | ಯಾರೂ ಕೊಡ್ಲಿಲ್ಲ ಮಗು, ಅಣ್ಣಂದನ್ನೇ ಎತ್ಕೊಂಡು ಹೋದ್ಲು.
book | 513,514 | ಅವನು ಮಧ್ಯಾಹ್ನ ಮಲ್ಗಿದಾಗ ಮೆಲ್ಲಗೆ ತಗೊಂಡು ಹೋಗ್ತಿದ್ಲು.
aside | - | ನಾನಾಗಿದ್ರೂ ಅದೇ ಮಾಡ್ತಿದ್ದೆ!`;
const src=v=>SRC.map(x=>`${x.id} | ${v===3?SP[x.id]:x.text}`).join('\n');
const parse=o=>o.split('\n').map(l=>l.match(/^\W*(book|aside)\s*\|([^|]*)\|\s*(.+)$/)).filter(Boolean).slice(0,4).map(m=>({type:m[1],kn:m[3].trim(),src:m[1]==='book'?[...new Set(m[2].match(/\d+/g)||[])].map(Number).filter(i=>byId[i]):[]}));
const toks=t=>t.replace(/[^\u0C80-\u0CFF\s]/g,' ').split(/\s+/).filter(Boolean),S=toks(SRC.map(x=>x.text).join(' । ')).join(' ');
export const copyRun=t=>{const w=toks(t);let b=0;for(let i=0;i<w.length;i++)for(let j=i+b+1;j<=w.length;j++)if((' '+S+' ').includes(' '+w.slice(i,j).join(' ')+' '))b=j-i;else break;return b;};
export const bookish=t=>toks(t).filter(w=>/(ನ್ನು|ುತ್ತಾಳೆ|ುತ್ತಾರೆ|ುತ್ತಿದ್ದ.*|ಿದಳು|ಿದರು|ಿತ್ತು|ದ್ದಳು|ಲ್ಪಟ್ಟ.*|ಲಿಲ್ಲ|ಗಾಗಿ)$/.test(w)&&!/ರ್ಲಿಲ್ಲ$|ಗ್ಲಿಲ್ಲ$|ಡ್ಲಿಲ್ಲ$|್ಲಿಲ್ಲ$/.test(w)&&!/^(ಬೆನ್ನು|ಆಗಿತ್ತು|ಹಾಗಿತ್ತು|ಬೇಕಿತ್ತು)$/.test(w)||/^(ಮತ್ತು|ಹಾಗೂ|ಎಂದು|ಎಂಬ|ಎಂಬುದು|ಆದರೆ|ದಾದಿ|ಕ್ಷ|ಗ್ರಂಥಾಲಯ.*|ವೈದ್ಯ.*|ಹಣ.*|ಗಣಿತ.*|ಪತ್ರ.*)$/.test(w));
const bad=t=>/ಮಗಳೇ|ಮಗನೇ|(ಕಣೋ|ಕಣೇ|ಕಣಮ್ಮ)(?![\u0C80-\u0CFF])|[A-Za-z\u0900-\u0963]/.test(t);
const Qw={type:'noul',instructions:'`claim` is one sentence spoken in answer to `question`. `before` only shows who or what its pronouns mean. `passages` are from the book, in literary Kannada. Do the passages support EVERYTHING the claim says?',criteria:{true:'Every detail in the claim is stated in, or directly follows from, the passages',false:'Any detail (person, object, place, time, number, feeling, reason, speech) is missing from or contradicts them'}};
const Qa={type:'noul',instructions:'`line` is spoken by a storytelling grandmother. Is it ONLY her own reaction, opinion, question, joke or talk to the listener?',criteria:{true:'It is only the grandmother talking for herself or to the listener',false:'It states a new fact about the woman in the story, her family, her life or how people lived in history'}};
const Qq={type:'noul',instructions:'Do the `lines` answer the `question`?'};
async function check(q,ls){
 const r=await Promise.all([...ls.map(async(l,i)=>{if(bad(l.kn)||l.type==='book'&&!l.src.length)return[0,0];const[a,t]=l.type==='aside'?await P('aside',{line:l.kn},{q:Qa}):await P('whole',{question:q,before:ls.slice(0,i).map(x=>x.kn),passages:l.src.map(i=>byId[i]),claim:l.kn},{q:Qw});return[a.q,t];}),ls.length?P('answers',{question:q,lines:ls.map(l=>l.kn)},{q:Qq}).then(([a,t])=>[a.q,t]):[0,0]]);
 const ans=r.pop();ls=ls.map((l,i)=>({...l,ok:+r[i][0].toFixed(2),copy:copyRun(l.kn),bookish:bookish(l.kn)}));
 return{lines:ls,answers:+ans[0].toFixed(2),tCheck:Math.max(ans[1],...r.map(x=>x[1]))};}
const V={1:{model:'sarvam-105b',sys:NOW,n:1},2:{model:'sarvam-105b-conversations',sys:HOME,n:3},3:{model:'sarvam-105b-conversations',sys:HOME,n:3}};
// lower is better: unsupported lines, not answering, then copied runs and bookish words
const cost=d=>{const k=d.lines.filter(l=>l.ok>=.8);return(k.some(l=>l.type==='book')?0:50)+(d.answers<.5?20:0)+3*(d.lines.length-k.length)+k.reduce((a,l)=>a+(l.copy>=4?3:0)+l.bookish.length,0);};
const f=d=>d.kept.reduce((a,l)=>a+(l.ok<.8?5:0)+l.bookish.length,0);
const opt=v=>({model:V[v].model,effort:v==1?'none':undefined,max_tokens:500,temperature:.6});
const RX=`${HOME}
HOW YOU REACT to what the listener tells you (examples; never copy them):
They said: ನಂಗೆ ಅಡುಗೆ ಮಾಡೋಕೆ ಬರಲ್ಲ.
ಬರಲ್ಲ ಅಂತ ಯಾರಂದ್ರು ಮಗು? ಒಂದ್ಸಲ ಸಾರು ಮಾಡಿ ನೋಡು, ಆಮೇಲೆ ಹೇಳು.
They said: ನಮ್ಮಪ್ಪ ರಾತ್ರಿ ಎಲ್ಲಾ ಆಟೋ ಓಡಿಸ್ತಿದ್ರು.
ರಾತ್ರಿ ಎಲ್ಲಾನಾ? ನಿಮ್ಮಪ್ಪನಿಗೆ ಮೊದಲು ಒಂದ್ ಲೋಟ ಕಾಫಿ ಕೊಡ್ಬೇಕು ಮಗು.
They said: ನಾನಾಗಿದ್ರೆ ಜಗಳ ಮಾಡ್ತಿದ್ದೆ.
ಮಾಡು! ನಾನೂ ನಿನ್ನ ಪಕ್ಕದಲ್ಲೇ ನಿಂತ್ಕೊಳ್ತೀನಿ.
Pick ONE real thing they said and answer that, kindly. The listener's mother is ನಿಮ್ಮಮ್ಮ, never ನಮ್ಮಮ್ಮ. NEVER tell anything about your own past, childhood or family.`;
if(process.argv[2]==='rx'){const all=readJ('answers.json').filter(a=>!(a.v===3&&!a.pick));
 const n=await Promise.all(RS.map(async([id,kind,what])=>{const ds=await Promise.all([0,1,2].map(async()=>{const[o,t]=await C(kind+' v3',[{role:'system',content:RX},{role:'user',content:`${what}\n\n${kind==='reaction'?'React in one or two short spoken sentences, to what they said.':'Greet them before a new episode in two or three short spoken sentences, touching on what they told you.'} No facts about the woman or the book. Output only the Kannada, one sentence per line.`}],opt(3)),ls=o.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,3).map(kn=>({type:'aside',kn,bookish:bookish(kn),bad:bad(kn)}));for(const l of ls)l.ok=l.bad?0:+(await P('aside',{line:l.kn},{q:Qa}))[0].q.toFixed(2);return{kept:ls,tWrite:t};}));ds.sort((a,b)=>f(a)-f(b));return{id,q:what,v:3,...ds[0],drafts:ds};}));
 writeJ('answers.json',[...all,...n]);for(const a of n){console.log(a.id);for(const d of a.drafts)console.log('  ',d.kept.map(l=>l.ok+' '+l.kn).join(' / '));}}
if(process.argv[2]==='sum'){const all=readJ('answers.json'),q=all.filter(a=>a.pick),av=x=>x.reduce((a,b)=>a+b,0)/x.length;
 for(const v of[1,2,3])for(const w of['pick','all']){const d=q.filter(a=>a.v===v).flatMap(a=>w==='pick'?[a.pick]:a.drafts),b=d.flatMap(x=>x.lines).filter(l=>l.type==='book');console.log(`v${v} ${w}: drafts ${d.length}, book lines ${b.length}, supported ${b.filter(l=>l.ok>=.8).length}, copy>=4 ${b.filter(l=>l.copy>=4).length}, with bookish word ${b.filter(l=>l.bookish.length).length}, answers>=.5 ${d.filter(x=>x.answers>=.5).length}, write ${av(d.map(x=>x.tWrite)).toFixed(2)}s max ${Math.max(...d.map(x=>x.tWrite)).toFixed(2)}`);}
 const ch=a=>[...a.kept.map(l=>l.kn).join(' ')].length;for(const id of[...QS,...RS].map(x=>x[0]))console.log(id,[1,2,3].map(v=>ch(all.find(a=>a.id===id&&a.v===v))).join(' '));}
if(process.argv[2]==='run'){
 const jobs=[];
 for(const[id,q]of QS)for(const v of[1,2,3])jobs.push((async()=>{const ds=await Promise.all(Array.from({length:V[v].n},async()=>{const[o,t]=await C('answer v'+v,[{role:'system',content:V[v].sys},{role:'user',content:`SOURCE (id | sentence from the book${v===3?', already in spoken Kannada':''}):\n${src(v)}\n\nQuestion: ${q}\n\n${FMT}\nEvery line must start with "book |" or "aside |".`}],opt(v));return{...await check(q,parse(o)),tWrite:t,raw:o};}));ds.sort((a,b)=>cost(a)-cost(b));return{id,q,v,pick:ds[0],drafts:ds,cost:ds.map(cost),kept:ds[0].lines.filter(l=>l.ok>=.8)};})());
 for(const[id,kind,what]of RS)for(const v of[1,2])jobs.push((async()=>{const ds=await Promise.all(Array.from({length:V[v].n},async()=>{const[o,t]=await C(kind+' v'+v,[{role:'system',content:V[v].sys},{role:'user',content:`${what}\n\n${kind==='reaction'?'React in one or two short spoken sentences, to what they said.':'Greet them before a new episode in two or three short spoken sentences, touching on what they told you.'} No facts about the woman or the book. Output only the Kannada, one sentence per line.`}],opt(v)),ls=o.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,3).map(kn=>({type:'aside',kn,bookish:bookish(kn),bad:bad(kn)}));for(const l of ls)l.ok=l.bad?0:+(await P('aside',{line:l.kn},{q:Qa}))[0].q.toFixed(2);return{kept:ls,tWrite:t};}));ds.sort((a,b)=>f(a)-f(b));return{id,q:what,v,...ds[0],drafts:ds};})());
 const all=await Promise.all(jobs);writeJ('answers.json',all);
 for(const a of all.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:a.v-b.v)){console.log(`\n${a.id} v${a.v} write ${a.tWrite??a.pick.tWrite.toFixed(1)}s${a.pick?` check ${a.pick.tCheck.toFixed(1)}s answers ${a.pick.answers} cost ${a.cost}`:''}`);for(const l of a.pick?a.pick.lines:a.kept)console.log(' ',l.type,l.src?.join(',')??'',l.ok??'',l.copy>=4?'COPY'+l.copy:'',l.bookish.length?'['+l.bookish+']':'','|',l.kn);}
 console.log('\n₹'+total().toFixed(2));}
if(process.argv[2]==='time'){ // how long with a full episode's ~220 source sentences? padded with the rest of the chapter
 const x=[...readJ('sent.json'),...readJ('sent.json')].slice(0,188).map((s,i)=>`${1000+i} | ${s.text}`).join('\n');
 for(const v of[1,2]){const r=await Promise.all([0,1,3,6].map(async i=>{const[o,t]=await C('time v'+v,[{role:'system',content:V[v].sys},{role:'user',content:`SOURCE (id | sentence from the book):\n${x}\n${src(v)}\n\nQuestion: ${QS[i][1]}\n\n${FMT}\nEvery line must start with "book |" or "aside |".`}],opt(v));return t.toFixed(1)+'s/'+parse(o).length;}));console.log('220 sentences v'+v,r.join(' '));}
 console.log('₹'+total().toFixed(2));}
