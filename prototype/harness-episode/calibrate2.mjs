// PROTOTYPE. Episode-level questions, asked of the story and of versions broken on purpose.
import {prism,readJ,writeJ,total} from './lib.mjs'; const plan=readJ('plan.json');
const ep=readJ('run1-rewrite-scenes/episode.json').parts; const S=p=>p.lines.map(l=>l.kn).join(' ');
const text=(ps)=>ps.map((p,i)=>({part:p.part,text:S(p)}));
const by=n=>structuredClone(ep.find(p=>p.part===n)); const parts=ep.filter(p=>!/closing|teaser/.test(p.part));
const ren=(ps)=>{let n=0;return ps.map(p=>p.part.startsWith('scene')?{...p,part:'scene '+(++n)}:p);};
const V={good:parts, no_moment:ren(parts.filter(p=>p.part!=='scene 3')), shuffled:ren([by('opening'),by('scene 4'),by('scene 2'),by('scene 1'),by('scene 3')]), no_fear:[{part:'opening',lines:by('opening').lines.slice(0,2)},...parts.slice(1)], bold_opening:[{part:'opening',lines:[{kn:'ಅವಳು ಧೈರ್ಯವಾಗಿ ಎಲ್ಲರ ಮುಂದೆ ಪುಸ್ತಕ ಓದ್ತಾಳೆ, ಯಾರಿಗೂ ಹೆದರೋಲ್ಲ.'}]},...parts.slice(1)]};
const Q={
 moment_old:'Does this Kannada episode build to ONE clear change in Rassundari, rather than listing several events?',
 moment_new:`The episode's key moment is meant to be: "${plan.moment}" Is that moment told in the episode, with the earlier scenes leading up to it?`,
 opposite_old:'Does the opening show Rassundari in a state that is the opposite of how she is at the end of the last scene?',
 opposite_new:`BEFORE: "${plan.before}" AFTER: "${plan.after}" Does the opening show BEFORE, and does the last scene show AFTER?`,
 stakes_old:'By the end of the opening, does the listener know what Rassundari wants and what she could lose or suffer?'};
const qs=Object.fromEntries(Object.entries(Q).map(([k,v])=>[k,{type:'noul',instructions:v}]));
const names=Object.keys(V);const r=await Promise.all(names.map(n=>prism('cal2',text(V[n]),qs)));
console.log(''.padEnd(14),names.join('  '));for(const k of Object.keys(Q))console.log(k.padEnd(14),r.map(x=>x[k].toFixed(2)).join('     '));
// scene and link asked one at a time
const sc=parts.filter(p=>p.part.startsWith('scene'));const talk='ಓದು ಬರಹ ಬಹಳ ಮುಖ್ಯ. ಹೆಣ್ಣುಮಕ್ಕಳಿಗೆ ಶಿಕ್ಷಣ ಬೇಕು. ಅವಳು ತುಂಬಾ ಒಳ್ಳೆಯವಳು.';
const sq={type:'noul',instructions:'Does `scene` show the woman doing or going through something specific (including dreaming), at one point in time, rather than only explaining or giving opinions?'};
console.log('scene_new',(await Promise.all([...sc.map(S),talk].map(t=>prism('cal2',{scene:t},{q:sq})))).map(x=>x.q.toFixed(2)).join(' '),'(last is a lecture: should fail)');
const lq={type:'noul',instructions:'Does scene B happen because of scene A, or against an obstacle left by scene A ("so" or "but")? Answer no if B merely comes later ("and then") or is unrelated.'};
const pairs=[[0,1],[1,2],[2,3],[3,0],[2,0],[3,1]];
console.log('link_new',(await Promise.all(pairs.map(([a,b])=>prism('cal2',{A:S(sc[a]),B:S(sc[b])},{q:lq})))).map((x,i)=>pairs[i].map(n=>n+1).join('>')+' '+x.q.toFixed(2)).join('  '),'(last three are wrong order: should fail)');
// batched true-to-page: many claims against one scene in one request
const {byId}=await import('./common.mjs');const cal=readJ('calibration.json');
console.log('₹'+total().toFixed(2));
