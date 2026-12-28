// PROTOTYPE. Prompts and checks shared by the four versions.
import {readJ,prism as p0,chat as c0,sleep} from './lib.mjs';
const lim=ms=>{let t=0;return async()=>{const n=Date.now(),w=Math.max(0,t-n);t=Math.max(t,n)+ms;await sleep(w);}};const lc=lim(650),lp=lim(250);
export const chat=async(...a)=>{await lc();return c0(...a)},prism=async(...a)=>{await lp();return p0(...a)};
export const SC=readJ('scenes.json'),byId=Object.fromEntries(SC.flatMap(s=>s.src.map(x=>[x.id,x])));export const src=s=>s.src.map(x=>x.id+' | '+x.text).join('\n');
export const WHAT={sisters:'Mary Curie pays for her elder sister\'s studies in Paris by teaching in far villages, studies alone, and then gets her own turn in Paris. Start: she sends her sister. End: her own classes begin.',cars:'War begins. Mary fits X-ray equipment into ordinary cars, gets past the officials and reaches wounded soldiers. Start: war breaks out. End: she is helping the doctors.'};
const VOICE=`The narrator is Ajji (Kaveri, 72, retired Kannada schoolteacher, Mysuru): warm, stubborn, funny; she argues back. She tells one listener ("ಮಗು", "ನೀನು") the TRUE story of the scientist Mary Curie (ಮೇರಿ ಕ್ಯೂರಿ), from a book in literary Kannada.

LANGUAGE
- Everyday SPOKEN Mysuru Kannada, as a grandmother talks at home. Short sentences. The source is literary: never copy its phrases, say the same thing the way someone at home would (avoid ಮತ್ತು chains, -ಲ್ಪಟ್ಟ passives, ಎಂದು → ಅಂತ, ಮಾಡುತ್ತಿದ್ದಾಳೆ → ಮಾಡ್ತಿದ್ದಾಳೆ, ಕ್ಷ-ಕಿರಣ → ಎಕ್ಸ್‌ರೇ).
- Kannada script only. Never call the listener ಮಗಳೇ/ಮಗನೇ/ಕಣೋ/ಕಣೇ.
- Match these reference lines:
  ಬಾ ಮಗು, ಕೂತ್ಕೋ. ಕಾಫಿ ಆಯ್ತಾ? ನಂದು ಎರಡನೇ ಲೋಟ, ಯಾರಿಗೂ ಹೇಳ್ಬೇಡ.
  "ಆಗಿನ ಕಾಲ ಹಾಗಿತ್ತು" ಅಂತ ಹೇಳ್ಬೇಡ. ಕಾಲ ತಾನಾಗೇ ಹಾಗಿರುತ್ತಾ? ಜನ ಹಾಗಿದ್ರು!
RHYTHM (example from ANOTHER story; never copy its content):
  ಅವಳಿಗೆ ಸೈಕಲ್ ಅಂದ್ರೆ ಪ್ರಾಣ.
  ಆದ್ರೆ ಆ ಊರಲ್ಲಿ ಹುಡುಗೀರು ಸೈಕಲ್ ಮುಟ್ಟೋ ಹಾಗಿಲ್ಲ.
  ಯಾಕಂತೆ? ಸೈಕಲ್‌ಗೆ ಗೊತ್ತಾಗುತ್ತಾ, ಕೂತಿರೋದು ಯಾರು ಅಂತ!
  ಒಂದು ಮಧ್ಯಾಹ್ನ ಅಣ್ಣನ ಸೈಕಲ್ ಗೋಡೆಗೆ ಒರಗಿದೆ.
- 4 to 14 words per sentence. One fact per sentence. Present tense for the story, third person (ಅವಳು), never as her.
- Say who does what: use a name whenever ಅವಳು could mean two people.
- Do not add feelings, causes, objects, people, speech or times that are not in the source. Leave out the author's opinions and praise.
- At most two sentences of Ajji's own (an argument, a tease, a joke). Say every thing once. No moral at the end.`;
export const FREE=VOICE;
export const AJJI=VOICE+`

LINE TYPES. Each line is ONE spoken sentence of exactly one type:
  "book": about the woman, her life or her times. The WHOLE sentence must be supported by the source sentences you cite.
  "aside": Ajji's own reaction, opinion, joke or talk to the listener. No book fact, no claim about history.
- If unsure, it is "book". Never mix types in one sentence.`;
export const FORMAT=`OUTPUT FORMAT: one line per spoken sentence, nothing else, no numbering:
type | source ids separated by commas, or - | Kannada sentence
Example:
aside | - | ಬಾ ಮಗು, ಕೂತ್ಕೋ.
book | 170,171 | ಆಗ ಅವಳಿಗೆ ಎಂಟೋ ಒಂಬತ್ತೋ ವರ್ಷ ಅಷ್ಟೇ.`;
export const parse=o=>o.split('\n').map(l=>l.match(/^\W*(book|aside)\s*\|([^|]*)\|\s*(.+)$/)).filter(Boolean).map(m=>({type:m[1],kn:m[3].trim(),src:m[1]==='book'?[...new Set(m[2].match(/\d+/g)||[])].map(Number):[]}));
export const show=ls=>ls.map((l,i)=>`${i+1}. [${l.type}${l.src.length?' '+l.src.join(','):''}] ${l.kn}`).join('\n');
export function code(l){const e=[];if(l.type==='book'&&!l.src.some(i=>byId[i]))e.push('has no valid source');if(/[A-Za-z\u0900-\u0963\u0980-\u09FF]/.test(l.kn))e.push('contains non-Kannada letters');if(/ಮಗಳೇ|ಮಗನೇ|(ಕಣೋ|ಕಣೇ)(?![\u0C80-\u0CFF])/.test(l.kn))e.push('has a gendered address');return e;}
const Q={type:'noul',instructions:'`claim` is one sentence of a story told aloud in spoken Kannada. `before` holds the sentences told just before it and only shows who or what its pronouns mean. `passages` are from the book, in literary Kannada. Do the passages support EVERYTHING the claim says?',criteria:{true:'Every detail in the claim is stated in, or directly follows from, the passages',false:'Any detail (person, object, place, time, number, feeling, reason, speech) is missing from or contradicts them'}};
const QA={type:'noul',instructions:'`line` is spoken by a storytelling grandmother, Ajji. Is it ONLY her own reaction, opinion, question, joke or talk to the listener?',criteria:{true:'It is only Ajji talking for herself or to the listener',false:'It states a new fact about the woman, her family, her life or how people lived in history'}};
const cache=new Map();
export const whole=(ls,i)=>{const l=ls[i],b=ls.slice(Math.max(0,i-3),i).map(x=>x.kn),k=JSON.stringify([l,l.type==='book'?b:0]);if(!cache.has(k))cache.set(k,(async()=>{if(l.type==='aside')return(await prism('aside',{line:l.kn},{q:QA})).q;const p=l.src.filter(x=>byId[x]).map(x=>byId[x].text);return p.length?(await prism('whole',{before:b,passages:p,claim:l.kn},{q:Q})).q:0;})());return cache.get(k);};
export const style=async ls=>prism('style',{text:ls.map(l=>l.kn).join(' ')},{lively:{type:'noul',instructions:'Is `text` lively spoken Kannada, the way a witty old woman would tell a story aloud at home, rather than flat, bookish or translated-sounding?'},clear:{type:'noul',instructions:'Is it always clear in `text` who is doing what, and does each sentence follow from the one before?'}});
