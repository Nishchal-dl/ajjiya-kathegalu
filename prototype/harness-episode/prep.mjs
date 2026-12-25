// PROTOTYPE. Collect everything the review page shows -> out/review.json
import {readJ,writeJ} from './lib.mjs'; import {byId} from './common.mjs';
const g=readJ('gloss.json'),h=readJ('harness.json'),p=readJ('plain.json'),log=readJ('harness-log.json');
const pool=new Map();for(const r of log.rounds)r.parts.forEach((x,pi)=>x.lines.forEach((l,li)=>pool.set(l.kn,{...l,p:r.scores[pi][li]})));for(const l of h.parts.flatMap(x=>x.lines))if(l.p!=null)pool.set(l.kn,l);
const pick=(type,lo,hi,n,re)=>[...pool.values()].filter(l=>l.type===type&&l.p>=lo&&l.p<hi&&(!re||re.test(l.kn))).slice(0,n);
const J=[...pick('book',.9,1,1,/ಬರೆದ ಹಾಳೆ/),...pick('book',0,.2,1,/ಬಿನೀತ್/),...pick('book',.2,.4,1,/ದೇವರಲ್ಲಿ/),...pick('aside',.7,.8,1,/ಕಾಲ ತಾನಾಗೇ/),...pick('book',.55,.65,1),...pick('book',.8,.95,1,/ಕಠಿಣ/),...pick('book',.05,.2,1,/ಕೂರಿಸ್ಕೊ/),...pick('dramatised',.8,1,1,/ಬೆಚ್ಚಗಿನ|ಪುಸ್ತಕ ಬಂತು/),...pick('book',.7,.8,1,/ಅಮ್ಮ/),...pick('book',.8,1,1,/ಚೆಕ್/),...pick('aside',.6,.72,1,/ಕಾಟ/),...pick('book',.8,1,1,/ಬೇರೆ ಪುಸ್ತಕ/)];
for(const x of h.parts)for(const l of x.lines)if(l.tag)l.tag=l.tag.replace('[angry]','<angry>');
const S=l=>l.src?.map(i=>({page:byId[i].page,bn:byId[i].text,en:g[i].en,kn:g[i].kn}));
writeJ('review.json',{A:p.lines.map(l=>({kn:l.kn,en:l.en})),B:h.parts.map(x=>({part:x.part,lines:x.lines.map(l=>({kn:l.kn,en:l.en}))})),judge:J.map(l=>({kn:l.kn,type:l.type,p:l.p,src:S(l)})),script:h.parts.map(x=>({part:x.part,lines:x.lines.map(l=>({...l,src:S(l)}))}))});console.log('judge items',J.length,J.map(l=>l.p.toFixed(2)).join(' '));
