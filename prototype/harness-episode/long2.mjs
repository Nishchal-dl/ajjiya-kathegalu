// PROTOTYPE. node long2.mjs <text> <first line> <last line> <name>. Model lists events and proposes the moment; the PROGRAM cuts acts and scenes; the model names them.
import fs from 'node:fs';import {chat,prism,writeJ,total} from './lib.mjs';
// PICK: a person's choice of moment, matched against saved events
const [,,file,a,b,name,PICK]=process.argv,W={effort:'none',temperature:.3,max_tokens:2500};
const raw=fs.readFileSync(file,'utf8').split('\n').slice(+a,+b).map(s=>s.trim()).filter(s=>s&&!/^(CHAPTER|\W*\d+\W*|[A-Z\s'.,]{4,40})$/.test(s)).join(' ').replace(/(\w)- (\w)/g,'$1$2').split(/\s+/).slice(0,7300).join(' ');
const S=raw.split(/(?<=[.!?]["'’”]?)\s+(?=["'‘“A-Z])/).filter(s=>s.length>15);const show=(i,j)=>S.slice(i,j+1).map((t,k)=>`${i+k} | ${t}`).join('\n');
const sys='You prepare a true-life audio story from numbered source sentences; "I" is the woman, Cornelia Sorabji. Use only what they say. Answer in English, only in the line format asked for.';
const ask=(l,p)=>chat(l,[{role:'system',content:sys},{role:'user',content:p}],W),rows=(o,k)=>o.split('\n').map(l=>l.trim()).filter(l=>l.startsWith(k+' |')).map(l=>l.split('|').map(x=>x.trim()));
// 1. events, 30 sentences at a time
const chunks=[];for(let i=0;i<S.length;i+=30)chunks.push([i,Math.min(S.length,i+30)-1]);if(chunks.at(-1)[1]-chunks.at(-1)[0]<10){const z=chunks.pop();chunks.at(-1)[1]=z[1];}
let ev=PICK?JSON.parse(fs.readFileSync(`out/long2-${name}.json`)).ev:(await Promise.all(chunks.map(async([i,j])=>{const o=await ask('long2 events',`SOURCE:\n${show(i,j)}\n\nList what happens, in order. Start a new event when the place, the time or what is being done changes. 4 to 8 events.\nEVENT | <number of its first sentence> | <place> | <what she or others do, one plain sentence>`);
 const r=rows(o,'EVENT').map(x=>({from:+x[1],place:x[2],what:x[3]})).filter(x=>x.from>=i&&x.from<=j).sort((p,q)=>p.from-q.from).filter((x,k,A)=>!k||x.from>A[k-1].from);if(r[0])r[0].from=i;return r;}))).flat();
ev.forEach((e,i)=>e.to=(ev[i+1]?.from??S.length)-1);let m;
if(PICK){let e=ev.findIndex(x=>new RegExp(PICK,'i').test(x.what));if(e<0)throw Error('no such event');const c=ev[e].from,from=Math.max(0,c-137),to=Math.min(S.length-1,from+219);const lo=ev.findIndex(x=>x.to>=from),hi=ev.findLastIndex(x=>x.from<=to);m={e:e-lo,what:ev[e].what};ev=ev.slice(lo,hi+1);console.log(name,'stretch: sentences',ev[0].from,'to',ev.at(-1).to);}
const n=(i,j)=>ev[j].to-ev[i].from+1,N=S.length,mid=e=>(ev[e].from+ev[e].to)/2/N;
// 2. the moment: model proposes three from the allowed stretch, a person picks (here: the first)
const okm=ev.map((_,i)=>i).filter(i=>mid(i)>.52&&mid(i)<.76);
let M=[m];if(!PICK){const mo=await ask('long2 moment',`EVENTS:\n${ev.map((e,i)=>`${i} | ${e.place} | ${e.what}`).join('\n')}\n\nAn episode turns on one MOMENT: something she does or that happens to her, after which she cannot go back to how she was. It must be an action in one place, not a reflection. Choose the three best from events ${okm[0]} to ${okm.at(-1)}, best first.\nMOMENT | <event number> | <what happens> | <how she was before> | <the opposite, afterwards>`);
M=rows(mo,'MOMENT').map(r=>({e:+r[1],what:r[2],before:r[3],after:r[4]})).filter(m=>okm.includes(m.e));if(!M.length)throw Error('no moment: '+mo);m=M[0];}
// 3. the program cuts: groups of whole events, as even as possible, moment in act 3
function cut(i,j,k,okf=()=>true){let best=null;const go=(s,left,cuts)=>{if(left===1){const c=[...cuts,[s,j]],z=c.map(x=>n(...x));if(!okf(c))return;const v=z.reduce((q,x)=>q+(x-n(i,j)/k)**2,0);if(!best||v<best.v)best={v,c};return;}for(let e=s;e<=j-left+1;e++)go(e+1,left-1,[...cuts,[s,e]]);};go(i,k,[]);return best?.c;}
const acts=cut(0,ev.length-1,4,c=>c[2][0]<=m.e&&m.e<=c[2][1]&&c.every(([p,q])=>q-p>=3&&cut(p,q,4,d=>d.every(x=>n(...x)>=8)))).map(([p,q],i)=>({i,p,q,scenes:(cut(p,q,4,c=>c.every(x=>n(...x)>=8))||[]).map(([x,y])=>({x,y}))}));
// 4. the model names each act and scene from its own sentences only
const T={type:'noul',instructions:'Do the `passages` (the woman is "I") support EVERYTHING in `claim`?',criteria:{true:'Every detail is stated in, or directly follows from, the passages',false:'Any detail is missing from or contradicts the passages'}};
const job=['what she wants','how it gets harder','the moment','what is different now'];
await Promise.all(acts.map(async c=>{const o=await ask('long2 names',`This is act ${c.i+1} of 4 (${job[c.i]}). Its four scenes are already cut:\n${c.scenes.map((s,k)=>`--- scene ${k+1}\n${show(ev[s.x].from,ev[s.y].to)}`).join('\n')}\n\nTITLE | <a short title>\nTURN | <what is different at the end of this act from its start, one plain sentence>\nSCENE | <1-4> | <place> | <one thing done there, one plain sentence>\n(one TITLE line, one TURN line, four SCENE lines)`);
 c.title=rows(o,'TITLE')[0]?.[1];c.turn=rows(o,'TURN')[0]?.[1];rows(o,'SCENE').forEach(r=>{const s=c.scenes[+r[1]-1];if(s){s.place=r[2];s.what=r[3];}});
 await Promise.all([...c.scenes.map(async s=>{s.ok=s.what?(await prism('long2 scene',{passages:S.slice(ev[s.x].from,ev[s.y].to+1),claim:s.what},{q:T})).q:0;}),(async()=>{c.ok=(await prism('long2 turn',{passages:S.slice(ev[c.p].from,ev[c.q].to+1),claim:c.turn||''},{q:T})).q;})()]);}));
writeJ(`long2-${name}${PICK?'-picked':''}.json`,{ev,moments:M,acts});
const z=acts.map(c=>n(c.p,c.q)),q=acts.flatMap(c=>c.scenes.map(s=>n(s.x,s.y)));
console.log([`\n===== ${name}: ${S.length} sentences, ${ev.length} events; acts ${z.join('/')} sentences; scenes ${Math.min(...q)}-${Math.max(...q)}`,...M.map((x,i)=>`${i?'or':'MOMENT'} (event ${x.e}) ${x.what} | before: ${x.before} | after: ${x.after}`),...acts.flatMap(c=>[`ACT ${c.i+1} ${c.title} | TURN ${c.turn} (${c.ok.toFixed(2)})`,...c.scenes.map((s,k)=>`   ${k+1}${m.e>=s.x&&m.e<=s.y?'*':' '} [${n(s.x,s.y)}] ${s.place}: ${s.what} (${s.ok.toFixed(2)})`)]),`₹${total().toFixed(2)}`].join('\n'));
