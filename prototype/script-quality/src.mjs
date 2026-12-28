// PROTOTYPE. Corrected source sentences for the two test scenes -> out/scenes.json. Text stays in out/ (ignored by git).
import {readJ,writeJ} from './lib.mjs';
const s=readJ('sent.json'),t=Object.fromEntries(s.map(x=>[x.i,x.text]));
const from=s.findIndex(x=>x.p===31&&x.text.includes('ಅಕ್ಕ ಬ್ರೋನ್ಯಾಳ ಕನಸಾಗಿತ್ತು'));if(from<0)throw Error('start not found');
const a=s.slice(from).filter(x=>x.p===31);let A=a.map(x=>({p:31,text:x.text}));
const clean=x=>x.replace(/^೩೨.*?ಸಂಕೀರ್ಣ\s*/,'').replace(/^೩೬.*?ಸಂಕೀರ್ಣ\s*/,'');
A.at(-1).text+=' '+clean(t[3200]);A.at(-1).p='31–32';
for(const i of [3201,3202,3203,3204,3205,3206,3207,3208,3209,3210,3211,3212,3213,3214,3215,3220])A.push({p:32,text:t[i].replace('ತಂದಿಯ ಓದು','ತಂಗಿಯ ಓದು')});
let B=[3517,3518,3519,3520,3521].map(i=>({p:35,text:t[i].replace('ಸಂಗದ','ಸಂಘದ')}));B.push({p:'35–36',text:t[3522]+' '+clean(t[3600])});for(const i of [3601,3602,3603,3604])B.push({p:36,text:t[i]});
const n=(l,b)=>l.map((x,k)=>({id:b+k+1,...x,text:x.text.replace(/ಪ್ಯಾರೀಸ್/g,'ಪ್ಯಾರಿಸ್')}));
writeJ('scenes.json',[{id:'sisters',title:'The sisters',src:n(A,100)},{id:'cars',title:'The X-ray cars',src:n(B,200)}]);
for(const x of [...n(A,100),...n(B,200)])console.log(x.id,x.p,x.text);
