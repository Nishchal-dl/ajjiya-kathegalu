// PROTOTYPE. Numbered source sentences, Ajji's profile, code checks.
import {readJ} from './lib.mjs';
export const PAGES=readJ('pages.json');
export const SENT=[];
for(const p of PAGES){const t=p.text.replace(/॥/g,'॥\n').replace(/-\n/g,'').replace(/[ \t]+/g,' ');
  // keep prose only: drop verse (before the first long prose block on pages 31 and 40)
  let body=t; if(p.printed===31)body=t.slice(t.indexOf('আমি প্রাতঃকাল')); if(p.printed===40)body=t.slice(t.indexOf('তখন ঐ সংসার'));
  body.replace(/\n/g,' ').split(/(?<=[।!?])\s+/).map(s=>s.trim()).filter(Boolean).forEach((s,i)=>SENT.push({id:`${p.printed}.${i+1}`,page:p.printed,scan:p.scan,text:s}));}
// a sentence cut by a page break becomes one passage on two pages
for(let i=0;i<SENT.length-1;i++){const a=SENT[i],b=SENT[i+1];if(b.page===a.page+1&&!/[।!?]$/.test(a.text)){a.text+=' '+b.text;a.page2=b.page;SENT.splice(i+1,1);}}
export const byId=Object.fromEntries(SENT.map(s=>[s.id,s])); export const order=id=>SENT.findIndex(s=>s.id===id);
const G=readJ('gloss.json',{});
export const src=ids=>ids.map(i=>`${i} | ${G[i]?.en||''}`).join('\n');
export const allSrc=()=>src(SENT.map(s=>s.id));
export const AJJI=`You write the spoken script of "Ajjiya Kathegalu". The narrator is Ajji (Kaveri, 72, retired Kannada schoolteacher, Mysuru): warm, stubborn, funny; she argues back.
She tells the listener (one person, "ಮಗು", "ನೀನು") the TRUE story of Rassundari Devi (ರಾಸಸುಂದರಿ), a woman in 19th-century Bengal, from her autobiography.

LANGUAGE
- Everyday SPOKEN Mysuru Kannada, as a grandmother talks at home. Short sentences. Never literary or translated-sounding Kannada (avoid ಮತ್ತು chains, -ಲ್ಪಟ್ಟ passives, ಎಂದು → say ಅಂತ, ಮಾಡುತ್ತಿದ್ದಾಳೆ → ಮಾಡ್ತಿದ್ದಾಳೆ).
- Kannada script only. Never call the listener ಮಗಳೇ/ಮಗನೇ/ಕಣೋ/ಕಣೇ or use a verb form that assumes their gender.
- Match these reference lines:
  ಬಾ ಮಗು, ಕೂತ್ಕೋ. ಕಾಫಿ ಆಯ್ತಾ? ನಂದು ಎರಡನೇ ಲೋಟ, ಯಾರಿಗೂ ಹೇಳ್ಬೇಡ.
  "ಆಗಿನ ಕಾಲ ಹಾಗಿತ್ತು" ಅಂತ ಹೇಳ್ಬೇಡ. ಕಾಲ ತಾನಾಗೇ ಹಾಗಿರುತ್ತಾ? ಜನ ಹಾಗಿದ್ರು!

RHYTHM: this is how Ajji tells a story (example from ANOTHER story; never copy its content):
  ಅವಳಿಗೆ ಸೈಕಲ್ ಅಂದ್ರೆ ಪ್ರಾಣ.
  ಆದ್ರೆ ಆ ಊರಲ್ಲಿ ಹುಡುಗೀರು ಸೈಕಲ್ ಮುಟ್ಟೋ ಹಾಗಿಲ್ಲ.
  ಯಾಕಂತೆ? ಸೈಕಲ್‌ಗೆ ಗೊತ್ತಾಗುತ್ತಾ, ಕೂತಿರೋದು ಯಾರು ಅಂತ!
  ಒಂದು ಮಧ್ಯಾಹ್ನ ಅಣ್ಣನ ಸೈಕಲ್ ಗೋಡೆಗೆ ಒರಗಿದೆ.
  ಸುತ್ತ ಯಾರೂ ಇಲ್ಲ.
  ಅವಳು ಮೆಲ್ಲಗೆ ಕೈ ಚಾಚ್ತಾಳೆ.
- 4 to 14 words per line. One fact per line. Vary the length. Present tense for the story.
- An aside must have a bite: an argument, a tease, a small truth. Never empty praise like "ನನಗೇ ಆಶ್ಚರ್ಯ ಆಗುತ್ತೆ".
- Words: a loose page of the book = ಹಾಳೆ (never ಎಲೆ); veil = ಸೆರಗು; firewood = ಸೌದೆ; the book = ಚೈತನ್ಯ ಭಾಗವತ, then just ಪುಸ್ತಕ; palm leaf = ತಾಳೆಗರಿ. No ಟೈಮ್, ಓಪನ್, ಕವರ್, ಹಸ್ತಪ್ರತಿ.

RULES
- Ajji speaks ABOUT Rassundari in the third person (ಅವಳು), present tense. Never as her.
- Each line is ONE spoken sentence of exactly one type:
  "book": about the woman, her life or her times. The WHOLE sentence must be supported by the numbered source sentences you cite in src. Do not add feelings, causes, objects, people, speech or times that are not in them.
  "dramatised": a small imagined detail of sense or setting only (sound, smell, light). Must say aloud that she imagines it (e.g. ನಂಗನ್ಸುತ್ತೆ, ಕಣ್ಮುಂದೆ ಬರುತ್ತೆ). Never an event, speech, thought or feeling of Rassundari. src empty.
  "aside": Ajji's own reaction, opinion, joke or talk to the listener. Adds no book fact and no claim about history. src empty.
- Lines must flow as one told story: each sentence picks up from the last. Say every thing once.
- If unsure, it is "book" and needs src. Never mix types in one sentence.
- Never end with a moral. Never joke about her suffering. Never mention Ajji's father or the current year.
- Her words may be quoted only if introduced as a quote ("ಅವಳು ಬರೀತಾಳೆ: …") and faithful to the source.`;
export const FORMAT=`OUTPUT FORMAT: one line per spoken sentence, nothing else, no numbering:
type | source ids separated by commas, or - | Kannada sentence
Example:
aside | - | ಬಾ ಮಗು, ಕೂತ್ಕೋ.
book | 31.6,31.7 | ಆಗ ಅವಳಿಗೆ ಬರೀ ಹದಿನಾಲ್ಕು ವರ್ಷ, ಆದ್ರೂ ಪುಸ್ತಕ ಓದ್ಬೇಕು ಅಂತ ಆಸೆ.`;
export function parse(out){return out.split('\n').map(l=>l.match(/^\W*(book|dramatised|aside)\s*\|([^|]*)\|\s*(.+)$/)).filter(Boolean).map(m=>({type:m[1],kn:m[3].trim().replace(/\s*(ಕಣೋ|ಕಣೇ)(?![\u0C80-\u0CFF])/g,''),src:m[1]==='book'?[...new Set(m[2].match(/\d+\.\d+/g)||[])]:[]}));}
// checks a program can do without a model
export function codeCheck(l){const e=[];if(l.type==='book'&&!l.src.length)e.push('book line has no source');
  for(const s of l.src)if(!byId[s])e.push('unknown source '+s); if(l.type!=='book'&&l.src.length)e.push('non-book line cites a source');
  if(l.type==='book'&&/(^|[\s"“])(ನಾನು|ನನ್ನ|ನನಗೆ|ನಂಗೆ|ನನ್ನನ್ನ)(?=[\s,])/.test(l.kn)&&!/ಅಂತ|ಬರೀತಾಳೆ|ಅಂತಾಳೆ|ಅಂತಾರೆ/.test(l.kn))e.push('speaks as Rassundari in the first person; must say ಅವಳು');
  if(l.type==='book'&&/^(ನನ್ನ|ನಾನು|ನನಗೆ) (ಗಂಡ|ಮಗ)/.test(l.kn))e.push('speaks as Rassundari in the first person; must say ಅವಳು');
  if(/[A-Za-z\u0980-\u09FF\u0900-\u0963]/.test(l.kn))e.push('contains non-Kannada letters'); if(/ಮಗಳೇ|ಮಗನೇ|(ಕಣೋ|ಕಣೇ)(?![\u0C80-\u0CFF])/.test(l.kn))e.push('gendered address'); if([...l.kn].length>460)e.push('too long to voice');
  return e;}
// near-repeat of an earlier line (share of words in common)
export function repeats(parts){const seen=[],bad=[];for(const p of parts)p.lines.forEach((l,i)=>{const w=new Set(l.kn.replace(/[.,!?"“”…]/g,'').split(/\s+/));
  const hit=seen.find(s=>{const c=[...w].filter(x=>s.w.has(x)).length;return w.size>3&&c/Math.min(w.size,s.w.size)>=.7;});if(hit)bad.push({part:p.part,line:i+1,of:`${hit.part} line ${hit.line}`});seen.push({w,part:p.part,line:i+1});});return bad;}
