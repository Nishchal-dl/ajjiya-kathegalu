// PROTOTYPE. How much of a script is the book's own words? Share of book-line words found unchanged in the cited scene (names excluded).
import {SC} from './common.mjs';const N=/^(ಮೇರಿ|ಪ್ಯಾರಿಸ್|ಫ್ರಾನ್ಸ್|ಫ್ರಾನ್ಸಿನ|ಪೋಲೆಂಡ್|ಸೋರ್ಬನ್|ಬ್ರೋನ್ಯಾ|ಅಕ್ಕ|ಅವಳು|ಅವಳಿಗೆ|ತನ್ನ|ಆ)/;const w=t=>t.replace(/[.,!?'"“”‘’:;]/g,' ').split(/\s+/).filter(x=>x&&!N.test(x));
const S=Object.fromEntries(SC.map(s=>[s.id,new Set(s.src.flatMap(x=>w(x.text)))]));
export const copied=(ls,id)=>{const a=ls.filter(l=>l.type==='book').flatMap(l=>w(l.kn));return a.filter(x=>S[id].has(x)).length/a.length;};
