// PROTOTYPE. usage: node write.mjs plan|draft|rounds. plan -> draft by scene -> score -> rewrite (max 3) -> episode.json; keeps every round in rounds.json
import {chat,prism,writeJ,readJ,total} from './lib.mjs';
import {SENT,byId,order,src,allSrc,AJJI,FORMAT,parse,codeCheck,repeats} from './common.mjs';
const PASS=0.8, MAX=3;
const STEP=process.argv[2], W={effort:'none',temperature:.7,max_tokens:2500};
if(STEP==='plan'){
 const o=await chat('plan',[{role:'system',content:'You plan episodes of a true-life audio story from numbered source sentences (id | Bengali | English). Use only what they say.'},{role:'user',content:`SOURCE (Rassundari Devi's own words; "I" is her):\n${allSrc()}\n\nPlan ONE 3-4 minute episode built around ONE moment: she takes one leaf out of the Chaitanya Bhagavata book and hides it.
Exactly 4 scenes, in the book's order. Each scene is one place and one action found in the source. Start close to the moment and end soon after it. Leave things out freely. Every scene needs 8-14 source ids. Scenes join by BUT or SO.
Output exactly these lines in English, nothing else:
MOMENT | <one sentence: the moment> | <ids>
BEFORE | <one sentence: what she did not dare> | <ids>
AFTER | <one sentence: the opposite, what she now dares> | <ids>
QUESTION | <one sentence: what she wants and what she could lose>
SCENE | <title> | <place> | <action> | <ids separated by commas> | <BUT or SO, then how it leads to the next scene; - for the last>
(replace every <...>; four SCENE lines, each starting with the word SCENE)`}],{...W,temperature:.4});
 console.log(o);const row=k=>o.split('\n').filter(l=>l.trim().startsWith(k+' |')).map(l=>l.split('|').map(x=>x.trim()));
 // expand ranges like 42.10-42.15
 const ids=s=>{const r=[];for(const m of s.matchAll(/(\d+\.\d+)(?:\s*[-–]\s*(\d+\.\d+))?/g)){if(!byId[m[1]])continue;if(m[2]&&byId[m[2]])for(let i=order(m[1]);i<=order(m[2]);i++)r.push(SENT[i].id);else r.push(m[1]);}return [...new Set(r)];};
 writeJ('plan.json',{moment:row('MOMENT')[0][1],moment_src:ids(row('MOMENT')[0][2]),before:row('BEFORE')[0][1],after:row('AFTER')[0][1],big_question:row('QUESTION')[0][1],scenes:row('SCENE').map(r=>({title:r[1],place:r[2],action:r[3],src:ids(r[4]),link:r[5]||''}))});
 console.log(readJ('plan.json').scenes.map(s=>s.src.length),'₹'+total().toFixed(2));process.exit();}
const plan=readJ('plan.json');
const core=`EPISODE CORE\nMoment: ${plan.moment}\nBefore: ${plan.before}\nAfter: ${plan.after}\nBig question: ${plan.big_question}`;
const told=ps=>ps.map(p=>`(${p.part})\n`+p.lines.map(l=>l.kn).join('\n')).join('\n');
const show=ls=>ls.map((l,i)=>`${i+1}. [${l.type}${l.src.length?' '+l.src.join(','):''}] ${l.kn}`).join('\n');
function ask(part,s,i,parts){
  if(part==='opening')return `Write the OPENING: exactly 5 lines. Line 1: an aside welcoming ಮಗು. Then book lines: her age, what she secretly wanted, how afraid she was and what people would say of her. Do NOT mention any book, dream or leaf yet.\nSOURCE (id | her own words in English; "I" = Rassundari):\n${src(plan.opening_src)}`;
  if(part==='closing')return `Write the CLOSING: exactly 1 or 2 aside lines, no book lines. Do not retell anything. Ajji asks the listener ONE warm, open question connected to this story that they could answer aloud in a few words. No facts, no moral.`;
  if(part==='teaser')return `Write the TEASER: exactly 2 or 3 lines hinting that she has the leaf but still cannot read it, so what will she do? Reveal no future event. Any fact needs src.\nSOURCE:\n${src(['44.8','44.11'])}`;
  return `Write SCENE ${i+1} of ${plan.scenes.length}: "${s.title}". Place: ${s.place}. Action: ${s.action}.\n${i?`Its first line must join to the previous scene with ಆದ್ರೆ (but) or ಹಾಗಾಗಿ / ಅದಕ್ಕೆ (so): ${plan.scenes[i-1].link}`:'Put us in the place at once.'}\nEXACTLY 9 to 11 lines: mostly "book", at most 2 "aside"${i===1||i===2?', at most 1 "dramatised"':', no "dramatised"'}. Slow down around the moment if it is in this scene. Do not repeat what was already told.\nSOURCE (id | her own words in English; "I" = Rassundari):\n${src(s.src)}`;}
const spec=[['opening'],...plan.scenes.map((s,i)=>['scene '+(i+1),s,i]),['closing'],['teaser']];
let parts=STEP==='draft'?[]:readJ('draft.json');
if(STEP==='draft'){for(const [part,s,i] of spec){const r=await chat('draft '+part,[{role:'system',content:AJJI},{role:'user',content:`${core}\n\nALREADY TOLD:\n${told(parts)||'(nothing yet)'}\n\n${ask(part,s,i,parts)}\n\n${FORMAT}`}],W);
  parts.push({part,lines:parse(r)}); console.log('\n##',part,'\n'+show(parts.at(-1).lines));}
writeJ('draft.json',parts);console.log('₹'+total().toFixed(2));process.exit();}
const Q={ // how each check is asked
 book:{true_to_page:{type:'noul',instructions:'`claim` is a Kannada sentence told about the narrator of the Bengali `passages` (she is "I" in them). Do the passages support EVERYTHING the claim says?',criteria:{true:'Every detail in the claim is stated in, or directly follows from, the passages',false:'Any detail (person, object, place, time, feeling, reason, speech) is missing from or contradicts the passages'}}},
 aside:{label:{type:'noul',instructions:'`line` is spoken by a storytelling grandmother, Ajji. Is it ONLY her own reaction, opinion, question, joke or talk to the listener?',criteria:{true:'It is only Ajji talking for herself or to the listener',false:'It states a new fact about Rassundari, her family, her life or how people lived in history'}}},
 dramatised:{label:{type:'noul',instructions:'Does `line` say aloud that the speaker is imagining it, and describe only a sound, smell, light or setting?',criteria:{true:'It says it is imagined and gives only sense or setting',false:'It is told as fact, or invents an event, speech, thought or feeling'}}}};
const checked=new Map();
async function scoreLine(l){const k=JSON.stringify(l);if(checked.has(k))return checked.get(k);const code=codeCheck(l);let r;
  if(l.type==='book'){r=l.src.some(s=>byId[s])?await prism('line',{passages:l.src.filter(s=>byId[s]).map(s=>byId[s].text),claim:l.kn},Q.book):{true_to_page:0};}
  else r=await prism('line',{line:l.kn},Q[l.type]);
  const o={...r,code};checked.set(k,o);return o;}
async function scoreEpisode(parts){
  const text=parts.map(p=>({part:p.part,text:p.lines.map(l=>l.kn).join(' ')}));
  const q={one_moment:{type:'noul',instructions:'Does this Kannada episode build to ONE clear change in Rassundari, rather than listing several events?'},
   opposite_start:{type:'noul',instructions:'Does the opening show Rassundari in a state that is the opposite of how she is at the end of the last scene?'},
   stakes:{type:'noul',instructions:'By the end of the opening, does the listener know what Rassundari wants and what she could lose or suffer?'}};
  plan.scenes.forEach((s,i)=>{q['scene_'+(i+1)]={type:'noul',instructions:`Does the part "scene ${i+1}" show one identifiable place and Rassundari doing something there, rather than only explaining?`};
   if(i)q['link_'+(i+1)]={type:'noul',instructions:`Does "scene ${i+1}" happen BECAUSE OF or DESPITE the scene before it (joined by "but" or "so"), rather than just coming next ("and then")?`};});
  return prism('episode',text,q);}
const rounds=[];
for(let round=0;;round++){
  const ep=await scoreEpisode(parts); const lines=[];
  for(const p of parts)lines.push(await Promise.all(p.lines.map(scoreLine)));
  const sc=parts.filter(p=>p.part.startsWith('scene')); const len=ls=>ls.reduce((a,l)=>a+[...l.kn].length,0);
  const stats={chars:len(parts.flatMap(p=>p.lines)),asideShare:len(sc.flatMap(p=>p.lines).filter(l=>l.type==='aside'))/len(sc.flatMap(p=>p.lines)),dramatised:parts.flatMap(p=>p.lines).filter(l=>l.type==='dramatised').length};
  const todo={};const add=(p,t)=>(todo[p]??=[]).push(t);
  parts.forEach((p,pi)=>p.lines.forEach((l,li)=>{const r=lines[pi][li];r.code.forEach(c=>add(p.part,`Line ${li+1}: ${c}.`));
    if(l.type==='book'&&r.true_to_page<PASS)add(p.part,`Line ${li+1} is not fully supported by its cited sentences (${r.true_to_page.toFixed(2)}). Say only what the source says, fix src, or drop the line.`);
    if(l.type!=='book'&&r.label<PASS)add(p.part,`Line ${li+1} is not a clear ${l.type} (${r.label.toFixed(2)}). ${l.type==='aside'?'Make it plainly Ajji\'s own reaction or talk to the listener, or make it a book line with src.':'Say aloud it is imagined and keep to sound, smell, light or setting, or drop it.'}`);}));
  for(const b of repeats(parts))add(b.part,`Line ${b.line} repeats ${b.of}. Drop it or say something new.`);
  if(ep.opposite_start<PASS)add('opening',`The opening does not contrast enough with the ending (${ep.opposite_start.toFixed(2)}). Show the "before" state: ${plan.before}`);
  if(ep.stakes<PASS)add('opening',`The listener does not yet know what she could lose (${ep.stakes.toFixed(2)}). Add the risk, from the source.`);
  if(ep.one_moment<PASS)add('scene '+plan.scenes.length,`The episode does not build to one clear change (${ep.one_moment.toFixed(2)}). Show the "after" state: ${plan.after}`);
  plan.scenes.forEach((s,i)=>{if(ep['scene_'+(i+1)]<PASS)add('scene '+(i+1),`Needs a clearer place and action (${ep['scene_'+(i+1)].toFixed(2)}): ${s.place}; ${s.action}`);
    if(i&&ep['link_'+(i+1)]<PASS)add('scene '+(i+1),`Its first line must join the previous scene by "but" or "so" (${ep['link_'+(i+1)].toFixed(2)}): ${plan.scenes[i-1].link}`);});
  if(stats.asideShare>.2)add(sc.map(p=>[len(p.lines.filter(l=>l.type==='aside')),p.part]).sort((a,b)=>b[0]-a[0])[0][1],`Too many asides overall (${Math.round(stats.asideShare*100)}%, limit 20%). Remove one.`);
  if(stats.dramatised>2)add(sc.filter(p=>p.lines.some(l=>l.type==='dramatised')).at(-1).part,'Too many dramatised lines. Remove one.');
  rounds.push({round,parts:structuredClone(parts),lines,ep,stats,todo:structuredClone(todo)}); writeJ('rounds.json',rounds);
  console.log(`\n==== ROUND ${round}`,JSON.stringify(ep),JSON.stringify(stats),'\n'+Object.entries(todo).map(([k,v])=>k+': '+v.join(' ')).join('\n'),`\nspent ₹${total().toFixed(2)}`);
  if(!Object.keys(todo).length||round===MAX)break;
  for(const p of parts)if(todo[p.part]){const i=+p.part.split(' ')[1]-1,s=plan.scenes[i];const at=parts.indexOf(p);
    const r=await chat(`rewrite${round+1} `+p.part,[{role:'system',content:AJJI},{role:'user',content:`${core}\n\nTOLD BEFORE THIS PART:\n${told(parts.slice(0,at))||'(nothing)'}\n\nCURRENT ${p.part.toUpperCase()}:\n${show(p.lines)}\n\nPROBLEMS TO FIX:\n- ${todo[p.part].join('\n- ')}\n\nChange only what the problems need; copy every other line exactly, with its type and src.\nOriginal task: ${ask(p.part,s,i,parts)}\n\nOutput the whole part.\n${FORMAT}`}],W);
    p.lines=parse(r);}
}
writeJ('episode.json',{plan,parts}); console.log('\nFINAL'); for(const p of parts)console.log('\n##',p.part,'\n'+show(p.lines));
