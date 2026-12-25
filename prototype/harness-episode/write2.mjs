// PROTOTYPE v2. For each part: draft N, keep the best. Then repair failing lines one at a time (best of 3), at most 3 rounds, else drop.
import {chat,prism,writeJ,readJ,total} from './lib.mjs';
import {byId,src,AJJI,FORMAT,parse,codeCheck,repeats} from './common.mjs';
const PASS=0.8,ROUNDS=3,N=6,W={effort:'none',max_tokens:1800}; const plan=readJ('plan.json');
const core=`EPISODE CORE\nMoment: ${plan.moment}\nBefore: ${plan.before}\nAfter: ${plan.after}\nBig question: ${plan.big_question}`;
const S=ls=>ls.map(l=>l.kn).join(' '), show=ls=>ls.map((l,i)=>`${i+1}. [${l.type}${l.src.length?' '+l.src.join(','):''}] ${l.kn}`).join('\n');
const told=ps=>ps.map(p=>S(p.lines)).join('\n')||'(nothing yet)';
const SRC=ids=>`SOURCE (id | her own words in English; "I" = Rassundari):\n${src(ids)}`;
const specs=[
 {part:'opening',min:4,max:6,src:plan.opening_src,ask:'Write the OPENING: 5 or 6 lines. Line 1: an aside welcoming ಮಗು (a small joke is fine). Then book lines: at fourteen she secretly wants to read; what people say about women who read; how afraid she is, even of looking at a paper. You may add one aside that argues with those people. Do NOT mention a dream, a stolen page or the Chaitanya Bhagavata.'},
 ...plan.scenes.map((s,i)=>({part:'scene '+(i+1),min:7,max:11,src:s.src,scene:s,ask:`Write SCENE ${i+1} of 4: "${s.title}". Where: ${s.place}. What happens: ${s.action}.\n${i?`The FIRST line must start with ${/^BUT/.test(plan.scenes[i-1].link)?'ಆದ್ರೆ':'ಹಾಗಾಗಿ or ಅದಕ್ಕೆ or ಈಗ'} and turn the story: ${plan.scenes[i-1].link}`:'The FIRST line puts us in that night.'}\n8 to 10 lines: mostly "book", 1 or 2 "aside"${i===1||i===2?', and exactly 1 "dramatised" (a smell, sound or light, with ನಂಗನ್ಸುತ್ತೆ or similar)':', no "dramatised"'}.${i===2?' This is THE MOMENT: slow down, one small action per line.':''}${i===3?' End on her looking at the page inside her veil or matching the letters, not on a comment.':''}`})),
 {part:'closing',min:1,max:2,src:[],ask:'Write the CLOSING: 1 or 2 "aside" lines. Ajji asks ONE warm question the listener can answer aloud in a few words: is there something they once wanted so much that they did it in secret? Put it your own way. No facts, no moral.'},
 {part:'teaser',min:2,max:3,src:['44.8','44.11'],ask:'Write the TEASER: 2 or 3 lines. She has the page but cannot read one letter of it. End with an aside that makes the listener wonder what she will do. Reveal nothing.'}];
const QB=n=>({type:'noul',instructions:`Look at line ${n} in \`lines\`: a Kannada claim told about the narrator of the Bengali \`passages\` (she is "I" in them). Do the passages it cites support EVERYTHING that line says?`,criteria:{true:'Every detail in the claim is stated in, or directly follows from, the cited passages',false:'Any detail (person, object, place, time, feeling, reason, speech) is missing from or contradicts them'}});
const QA={type:'noul',instructions:'`line` is spoken by a storytelling grandmother, Ajji. Is it ONLY her own reaction, opinion, question, joke or talk to the listener?',criteria:{true:'It is only Ajji talking for herself or to the listener',false:'It states a new fact about Rassundari, her family, her life or how people lived in history'}};
const QD={type:'noul',instructions:'Does `line` say aloud that the speaker is imagining it, and describe only a sound, smell, light or setting?',criteria:{true:'It says it is imagined and gives only sense or setting',false:'It is told as fact, or invents an event, speech, thought or feeling'}};
const QT={type:'noul',instructions:'`claim` is a Kannada sentence told about the narrator of the Bengali `passages` (she is "I" in them). Do the passages support EVERYTHING the claim says?',criteria:{true:'Every detail in the claim is stated in, or directly follows from, the passages',false:'Any detail (person, object, place, time, feeling, reason, speech) is missing from or contradicts the passages'}};
const QS={type:'noul',instructions:'Does `text` show the woman doing or going through something specific (including dreaming), at one point in time, rather than only explaining or giving opinions?'};
const QL={type:'noul',instructions:'Is `text` lively spoken Kannada, the way a witty old woman would tell a story aloud at home, rather than flat, bookish or translated-sounding?'};
const QO={type:'noul',instructions:`BEFORE: "${plan.before}" AFTER: "${plan.after}" Does the opening show BEFORE, and does the last scene show AFTER?`};
const QK={type:'noul',instructions:'By the end of the opening, does the listener know what Rassundari wants and what she could lose or suffer?'};
const known=l=>l.src.filter(s=>byId[s]);
// quick score of a whole candidate in one or two requests, used only to choose
async function quick(ls,spec){const b={},st={passages:Object.fromEntries([...new Set(ls.flatMap(known))].map(i=>[i,byId[i].text])),lines:Object.fromEntries(ls.map((l,i)=>[i+1,{claim:l.kn,cites:l.src}]))};
 ls.forEach((l,i)=>{if(l.type==='book'&&known(l).length)b['l'+i]=QB(i+1);});
 const [x,y]=await Promise.all([Object.keys(b).length?prism('pick',st,b):{},prism('pick',{text:S(ls)},{scene:QS,lively:QL})]);
 const line=ls.map((l,i)=>codeCheck(l).length?0:l.type==='book'?(x['l'+i]??0):1);
 return {line,scene:y.scene,lively:y.lively};}
const cache=new Map();
async function exact(l){const k=JSON.stringify(l);if(!cache.has(k))cache.set(k,(async()=>{const code=codeCheck(l);const p=l.type==='book'?(known(l).length?(await prism('line',{passages:known(l).map(s=>byId[s].text),claim:l.kn},{q:QT})).q:0):(await prism('line',{line:l.kn},{q:l.type==='aside'?QA:QD})).q;return{p,code};})());return cache.get(k);}
const STEP=process.argv[2];const parts=STEP==='draft'?[]:readJ('v2-draft.json').parts,log=STEP==='draft'?{picks:[],rounds:[]}:readJ('v2-draft.json').log;
if(STEP==='draft'){for(const sp of specs){
 const cs=(await Promise.all(Array.from({length:N},(_,i)=>chat('draft '+sp.part,[{role:'system',content:AJJI},{role:'user',content:`${core}\n\nALREADY TOLD (continue from here, do not repeat):\n${told(parts)}\n\n${sp.ask}\n\n${sp.src.length?SRC(sp.src):''}\n\n${FORMAT}\nSTOP after ${sp.max} lines.`}],{...W,temperature:.5+.06*i})))).map(parse).map(c=>sp.scene?c:c.filter(l=>sp.part!=='closing'||l.type==='aside').slice(0,sp.max)).filter(c=>c.length>=sp.min&&c.length<=sp.max+3).map(c=>c.slice(0,sp.max+1));
 if(!cs.length)throw Error('no usable draft for '+sp.part);
 const q=await Promise.all(cs.map(c=>quick(c,sp)));
 const val=q.map((r,i)=>{const good=r.line.filter(x=>x>=PASS).length/r.line.length;const rep=repeats([...parts,{part:sp.part,lines:cs[i]}]).filter(b=>b.part===sp.part).length;return good+.5*r.lively+(sp.scene?.3*r.scene:0)-.15*rep;});
 const b=val.indexOf(Math.max(...val));log.picks.push({part:sp.part,candidates:cs.map((c,i)=>({value:val[i],...q[i],lines:c})),chosen:b});parts.push({part:sp.part,lines:cs[b]});
 console.log(sp.part,'candidates',val.map(v=>v.toFixed(2)).join(' '),'lively',q.map(r=>r.lively.toFixed(2)).join(' '),'-> chose',b+1);}
writeJ('v2-draft.json',{parts,log});for(const p of parts)console.log('\n## '+p.part+'\n'+show(p.lines));console.log('₹'+total().toFixed(2));process.exit();}
for(let round=0;;round++){
 const sc=await Promise.all(parts.map(p=>Promise.all(p.lines.map(exact))));const T=parts.filter(p=>p.part.startsWith('scene'));
 const ep=await prism('episode',{opening:S(parts[0].lines),last_scene:S(T.at(-1).lines)},{opposite_start:QO,stakes:QK});const pp=await Promise.all(T.map(p=>prism('episode',{text:S(p.lines)},{scene:QS,lively:QL})));
 const all=T.flatMap(p=>p.lines),len=ls=>ls.reduce((a,l)=>a+[...l.kn].length,0);const reps=repeats(parts);
 const stats={chars:len(parts.flatMap(p=>p.lines)),lines:parts.flatMap(p=>p.lines).length,asideShare:+(len(all.filter(l=>l.type==='aside'))/len(all)).toFixed(3),dramatised:all.filter(l=>l.type==='dramatised').length,momentCited:plan.moment_src.every(m=>all.some(l=>l.src.includes(m)))};
 const bad=[];parts.forEach((p,pi)=>p.lines.forEach((l,li)=>{const r=sc[pi][li],why=[...r.code];if(r.p<PASS)why.push(l.type==='book'?'says something its cited sentences do not support':l.type==='aside'?'is not purely Ajji talking for herself; it slips in a fact':'does not clearly say it is imagined, or invents more than a sense detail');const rp=reps.find(b=>b.part===p.part&&b.line===li+1);if(rp)why.push('repeats '+rp.of);if(pi===0&&li===1&&!/ರಾಸಸುಂದರಿ/.test(S(p.lines)))why.push('does not name her: the opening must introduce ರಾಸಸುಂದರಿ by name');if(why.length)bad.push({pi,li,l,p:r.p,why});}));
 log.rounds.push({round,parts:structuredClone(parts),scores:sc.map(x=>x.map(y=>y.p)),episode:ep,scenes:pp,stats,bad:bad.map(b=>({part:parts[b.pi].part,line:b.li+1,kn:b.l.kn,p:b.p,why:b.why}))});
 console.log(`ROUND ${round}: ${bad.length} of ${stats.lines} lines fail`,JSON.stringify(ep),pp.map(x=>x.scene.toFixed(2)+'/'+x.lively.toFixed(2)).join(' '),JSON.stringify(stats));bad.forEach(b=>console.log('  ',parts[b.pi].part,b.li+1,b.p.toFixed(2),b.l.kn,'<-',b.why.join('; ')));
 if(!bad.length)break;
 if(round===ROUNDS){for(const b of [...bad].reverse())parts[b.pi].lines.splice(b.li,1);console.log('dropped',bad.length);log.dropped=bad.length;break;}
 await Promise.all(bad.map(async b=>{const p=parts[b.pi],sp=specs[b.pi];const ls=structuredClone(p.lines);
  const outs=(await Promise.all([.5,.75,1].map(t=>chat('repair',[{role:'system',content:AJJI},{role:'user',content:`${core}\n\nTHE PART SO FAR:\n${show(ls)}\n\nLine ${b.li+1} is wrong: it ${b.why.join('; it ')}.\nLine: ${b.l.kn}\n\nWrite ONE new line to replace it that fits between its neighbours. Same type (${b.l.type}), or a "book" line with ids if it states a fact. Say less rather than more.\n${sp.src.length?SRC(sp.src):''}\n\n${FORMAT}\nOutput exactly one line.`}],{...W,max_tokens:300,temperature:t})))).map(o=>parse(o)[0]).filter(Boolean);
  const e=await Promise.all(outs.map(exact));let best=-1;outs.forEach((o,i)=>{const t=structuredClone(parts);t[b.pi].lines[b.li]=o;if(e[i].code.length||(b.pi===0&&b.li===1&&!/ರಾಸಸುಂದರಿ/.test(o.kn))||repeats(t).some(x=>x.part===p.part&&x.line===b.li+1))return;if(best<0||e[i].p>e[best].p)best=i;});b.fix=best>=0?outs[best]:null;}));
 for(const b of bad)if(b.fix)parts[b.pi].lines[b.li]=b.fix;}
writeJ('harness.json',{plan,parts});writeJ('harness-log.json',log);
console.log('\nFINAL ₹'+total().toFixed(2));for(const p of parts)console.log('\n## '+p.part+'\n'+show(p.lines));
