// PROTOTYPE. node long.mjs <text file> <first line> <last line> <name>. Can the pipeline fill a 20-minute, four-act episode from ~28 pages? Text only, no voice.
import fs from 'node:fs';import {chat,prism,writeJ,spend,total} from './lib.mjs';import {AJJI,FORMAT,parse,repeats} from './common.mjs';
const [,,file,a,b,name]=process.argv,W={effort:'none',temperature:.4,max_tokens:3000};
const raw=fs.readFileSync(file,'utf8').split('\n').slice(+a,+b).map(s=>s.trim()).filter(s=>s&&!/^(CHAPTER|\W*\d+\W*|[A-Z\s'.,]{4,40})$/.test(s)).join(' ').replace(/(\w)- (\w)/g,'$1$2').split(/\s+/).slice(0,7300).join(' ');
const S=raw.split(/(?<=[.!?]["'’”]?)\s+(?=["'‘“A-Z])/).filter(s=>s.length>15).map((t,i)=>({id:`${(i/10|0)+1}.${i%10}`,t}));
const ix=Object.fromEntries(S.map((s,i)=>[s.id,i])),show=(i,j)=>S.slice(i,j+1).map(s=>`${s.id} | ${s.t}`).join('\n'),ids=s=>[...new Set(s.match(/\d+\.\d/g)||[])].filter(x=>x in ix);
console.log(name,S.length,'sentences',raw.split(' ').length,'words');
const sys='You plan episodes of a true-life audio story from numbered source sentences (id | text). Use only what they say. Answer in English, only in the line format asked for.';
const row=(o,k)=>o.split('\n').map(l=>l.trim()).filter(l=>l.startsWith(k+' |')).map(l=>l.split('|').map(x=>x.trim()));
async function tries(label,prompt,check){let fb='',last;for(let i=1;i<=4;i++){const o=await chat(label,[{role:'system',content:sys},{role:'user',content:prompt+fb}],W);last=check(o);if(!last.errors.length)return{...last,tries:i};fb=`\n\nYour last answer had these faults, fix them:\n- ${last.errors.join('\n- ')}\nLast answer:\n${o}`;}return{...last,tries:4};}
const E={};
// 1. the spine: one moment, four acts that follow each other in the book
const spine=await tries('long spine',`SOURCE ("I" is the woman, Cornelia Sorabji):\n${show(0,S.length-1)}\n\nPlan ONE 20-minute episode as four acts in the book's order. One MOMENT, the point where something in her or her life shifts, falls in act 3. Act 1: what she wants. Act 2: it gets harder. Act 3: the moment. Act 4: what is different now. Every act ends with a turn: something has changed since it began.
Each act covers a run of source sentences, at least 45 sentences long, and starts after the previous act's run ends.
MOMENT | <one sentence> | <ids>
BEFORE | <how she is at the start> | <ids>
AFTER | <the opposite, at the end> | <ids>
QUESTION | <what she wants and what she could lose>
ACT | <number> | <title> | <first id> | <last id> | <the turn, one sentence> | <ids of the turn>
(four ACT lines)`,o=>{const e=[],m=row(o,'MOMENT')[0],bf=row(o,'BEFORE')[0],af=row(o,'AFTER')[0],q=row(o,'QUESTION')[0],acts=row(o,'ACT').map(r=>({title:r[2],from:ix[ids(r[3]||'')[0]],to:ix[ids(r[4]||'')[0]],turn:r[5],src:ids(r[6]||'')}));
 if(!m||!bf||!af||!q)e.push('MOMENT, BEFORE, AFTER or QUESTION is missing');if(acts.length!==4)e.push('need exactly four ACT lines');
 acts.forEach((x,i)=>{if(x.from==null||x.to==null)return e.push(`act ${i+1}: unknown id`);if(x.to-x.from<44)e.push(`act ${i+1} covers only ${x.to-x.from+1} sentences, needs 45`);if(i&&x.from<=acts[i-1].to)e.push(`act ${i+1} starts before act ${i} ends`);if(!x.src.length||x.src.some(s=>ix[s]<x.from||ix[s]>x.to))e.push(`act ${i+1}: the turn's ids are outside the act`);});
 if(m&&acts[2]&&!ids(m[2]||'').some(s=>ix[s]>=acts[2].from&&ix[s]<=acts[2].to))e.push('the MOMENT is not inside act 3');
 return{errors:e,moment:m,before:bf,after:af,question:q,acts};});
E.spine=spine;
// 2. scenes, act by act; each act only sees its own run, so acts cannot overlap
await Promise.all(spine.acts.map(async(x,i)=>{const r=await tries('long scenes',`SOURCE:\n${show(x.from,x.to)}\n\nThis is act ${i+1} of 4, "${x.title}". It must end on this turn: ${x.turn}\nSplit it into exactly 4 scenes in the book's order. A scene is one place and one action found in the source. Each scene lists the 10 to 16 source ids it will tell, and no id is used twice.
SCENE | <title> | <place> | <action> | <ids separated by commas> | <BUT or SO, then how it leads on>
(four SCENE lines)`,o=>{const e=[],sc=row(o,'SCENE').map(r=>({title:r[1],place:r[2],action:r[3],src:ids(r[4]||'').filter(s=>ix[s]>=x.from&&ix[s]<=x.to).sort((p,q)=>ix[p]-ix[q]),link:r[5]||''}));if(sc.length!==4)e.push('need exactly four SCENE lines');
 sc.forEach((s,j)=>{if(s.src.length<8)e.push(`scene ${j+1} has ${s.src.length} usable ids, needs 10`);if(j&&s.src.length&&ix[s.src[0]]<=ix[sc[j-1].src.at(-1)])e.push(`scene ${j+1} starts before scene ${j} ends`);});return{errors:e,scenes:sc};});x.scenes=r.scenes;x.tries=r.tries;x.errors=r.errors;}));
// 3. Prism: is each scene's place and action in its sentences?
const T={type:'noul',instructions:'Do the `passages` (the woman is "I") support EVERYTHING in `claim`?',criteria:{true:'Every detail is stated in, or directly follows from, the passages',false:'Any detail is missing from or contradicts the passages'}};
const sc=spine.acts.flatMap((x,i)=>x.scenes.map(s=>({...s,act:i})));
await Promise.all(sc.map(async s=>{s.ok=(await prism('long scene',{passages:s.src.map(i=>S[ix[i]].t),claim:s.action},{q:T})).q;}));
// 4. one rough draft per scene, only to measure length and repeats
const who=AJJI.replace(/Rassundari Devi \(ರಾಸಸುಂದರಿ\), a woman in 19th-century Bengal/,'Cornelia Sorabji (ಕಾರ್ನೇಲಿಯಾ)').replaceAll('Rassundari','Cornelia').replace(/^- Words: .*\n/m,'');
await Promise.all(sc.map(async(s,k)=>{const o=await chat('long draft',[{role:'system',content:who+'\n\n'+FORMAT},{role:'user',content:`Write scene ${k%4+1} of act ${s.act+1}: "${s.title}". Place: ${s.place}. Action: ${s.action}\nEXACTLY 10 to 12 lines: mostly "book", at most 2 "aside". Do not greet the listener.\nSOURCE:\n${s.src.map(i=>`${i} | ${S[ix[i]].t}`).join('\n')}`}],{...W,temperature:.7,max_tokens:2500});s.lines=parse(o);}));
const L=sc.flatMap(s=>s.lines),ch=L.reduce((n,l)=>n+[...l.kn].length,0),rep=repeats(sc.map((s,k)=>({part:`act ${s.act+1} scene ${k%4+1}`,lines:s.lines})));
writeJ(`long-${name}.json`,{...E,scenes:sc});
const out=[`\n===== ${name}`,`spine tries ${spine.tries} errors ${spine.errors.join('; ')||'none'}`,`MOMENT ${spine.moment?.[1]} [${spine.moment?.[2]}]`,`BEFORE ${spine.before?.[1]}`,`AFTER ${spine.after?.[1]}`,`QUESTION ${spine.question?.[1]}`];
spine.acts.forEach((x,i)=>{out.push(`ACT ${i+1} ${x.title} (${x.to-x.from+1} sentences, tries ${x.tries}${x.errors.length?', LEFT: '+x.errors.join('; '):''}) TURN ${x.turn}`);sc.filter(s=>s.act===i).forEach(s=>out.push(`   - ${s.title} @ ${s.place}: ${s.action} | ${s.src.length} ids | support ${s.ok.toFixed(2)} | ${s.lines.length} lines | ${s.link}`));});
out.push(`cited ${new Set(sc.flatMap(s=>s.src)).size} sentences; ${L.length} lines, ${ch} chars = ${(ch/518).toFixed(1)} min of scenes; near-repeats ${rep.length}; ₹${total().toFixed(2)}`);console.log(out.join('\n'));
