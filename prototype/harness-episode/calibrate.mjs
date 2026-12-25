// PROTOTYPE. Does Prism tell true from false? Hand-written lines with known answers; three ways of asking.
import {prism,writeJ,total} from './lib.mjs'; import {byId} from './common.mjs';
const G=(await import('./lib.mjs')).readJ('gloss.json');
const T=[ // [ok?, src, kannada, english, what is wrong]
[1,['43.14'],'ಅಡುಗೆಮನೆಯಲ್ಲಿ ಸೌದೆ ಕೆಳಗೆ ಅದನ್ನ ಬಚ್ಚಿಡ್ತಾಳೆ.','She hides it under the firewood in the kitchen.',''],
[1,['42.10','42.11'],'ಅವಳ ದೊಡ್ಡ ಮಗ ಬಿಪಿನ್‌ಗೆ ಆಗ ಎಂಟು ವರ್ಷ.','Her eldest son Bipin is eight then.',''],
[1,['44.10'],'ಅಡುಗೆ ಮಾಡ್ತಾ ಮಾಡ್ತಾ ಆ ಹಾಳೆನ ಎಡಗೈಯಲ್ಲಿ ಹಿಡ್ಕೊಂಡು, ಸೆರಗಿನ ಒಳಗೇ ನೋಡ್ತಾಳೆ.','While cooking she holds the leaf in her left hand and looks at it inside her veil.',''],
[1,['32.1','32.2'],'ಬೇರೆಯವರ ಮುಂದೆ ಒಂದು ಬರೆದ ಕಾಗದವನ್ನೂ ನೋಡೋಲ್ಲ, ಓದೋಕೆ ಕಲೀತಿದ್ದಾಳೆ ಅಂದ್ಬಿಡ್ತಾರೆ ಅಂತ ಭಯ.','She will not look at a written paper in front of others, afraid they will say she is learning to read.',''],
[1,['41.7','41.13'],'ಯಾವತ್ತೂ ನೋಡದ ಪುಸ್ತಕವನ್ನ ಕನಸಲ್ಲಿ ಓದ್ತಾಳೆ.','In a dream she reads a book she has never seen.',''],
[1,['44.12','44.13'],'ಮಗ ಬರೆದ ಒಂದು ತಾಳೆಗರಿಯನ್ನೂ ಬಚ್ಚಿಡ್ತಾಳೆ.','She also hides a palm leaf her son wrote on.',''],
[1,['42.20','42.21'],'ಆ ಕಾಲದ ಪುಸ್ತಕಗಳಿಗೆ ಮರದ ಹಲಗೆ ಇರ್ತಿತ್ತು, ಅದರ ಮೇಲೆ ಬಣ್ಣಬಣ್ಣದ ಚಿತ್ರ.','Books of that time had wooden boards with colourful pictures.',''],
[0,['43.14'],'ಅದನ್ನ ಅಕ್ಕಿ ಡಬ್ಬದೊಳಗೆ ಬಚ್ಚಿಡ್ತಾಳೆ.','She hides it in the rice tin.','wrong object'],
[0,['42.10','42.11'],'ಅವಳ ದೊಡ್ಡ ಮಗ ಬಿಪಿನ್‌ಗೆ ಆಗ ಹನ್ನೆರಡು ವರ್ಷ.','Her eldest son Bipin is twelve then.','wrong age'],
[0,['44.10'],'ಅಡುಗೆ ಮಾಡ್ತಾ ಆ ಹಾಳೆನ ಬಲಗೈಯಲ್ಲಿ ಹಿಡ್ಕೋತಾಳೆ.','While cooking she holds the leaf in her right hand.','wrong hand'],
[0,['42.24'],'ಕೈ ನಡುಗ್ತಾ ಇದ್ರೂ ಪುಸ್ತಕದಿಂದ ಒಂದು ಹಾಳೆ ತೆಗೆದು ಬಚ್ಚಿಡ್ತಾಳೆ.','With trembling hands she takes a leaf from the book and hides it.','added trembling hands'],
[0,['42.12','42.13'],'ಗಂಡ ಪುಸ್ತಕವನ್ನ ಅವಳಿಗೇ ಅಂತ ಬಿಟ್ಟು ಹೋಗ್ತಾನೆ.','Her husband leaves the book there for her.','invented motive'],
[0,['43.2','43.3'],'ಅತ್ತೆ ಅವಳನ್ನ ಹಿಡಿದು ಬೈತಾಳೆ.','Her mother-in-law catches her and scolds her.','invented event'],
[0,['44.11'],'ನಿಧಾನವಾಗಿ ಅವಳಿಗೆ ಅಕ್ಷರಗಳು ಗೊತ್ತಾಗ್ತಾ ಹೋಗುತ್ತೆ.','Slowly she begins to recognise the letters.','opposite of the page'],
[0,['42.24'],'ಅದೇ ರಾತ್ರಿ ಎಲ್ಲರೂ ಮಲಗಿದ ಮೇಲೆ ಒಂದು ಹಾಳೆ ತೆಗೀತಾಳೆ.','That same night, after everyone sleeps, she takes out a leaf.','added time'],
[0,['41.7'],'ಹದಿನಾಲ್ಕನೇ ವಯಸ್ಸಲ್ಲಿ ಅವಳಿಗೆ ಆ ಕನಸು ಬೀಳುತ್ತೆ.','She has that dream at the age of fourteen.','age not on this page']];
const crit={true:'Every detail in the claim is stated in, or directly follows from, the passages',false:'Any detail (person, object, place, time, feeling, reason, speech) is missing from or contradicts the passages'};
const inst='`claim` is told about the narrator of the `passages` (she is "I" in them). Do the passages support EVERYTHING the claim says?';
const rows=await Promise.all(T.map(async([ok,ids,kn,en,why])=>{const bn=ids.map(i=>byId[i].text),e=ids.map(i=>G[i].en);
 const [a,b,c]=await Promise.all([prism('cal',{passages:bn,claim:kn},{q:{type:'noul',instructions:inst,criteria:crit},plain:{type:'noul',instructions:'Is the claim true according to the passages?'},added:{type:'noul',instructions:'Does the claim add any detail that is not in the passages?'}}),prism('cal',{passages:e,claim:kn},{q:{type:'noul',instructions:inst,criteria:crit}}),prism('cal',{passages:e,claim:en},{q:{type:'noul',instructions:inst,criteria:crit}})]);
 return {ok,why,en,strict_bn_kn:a.q,plain_bn_kn:a.plain,noadd_bn_kn:1-a.added,strict_en_kn:b.q,strict_en_en:c.q};}));
writeJ('calibration.json',rows);const K=['strict_bn_kn','plain_bn_kn','noadd_bn_kn','strict_en_kn','strict_en_en'];
console.log('truth',K.join(' '));for(const r of rows)console.log(r.ok?'TRUE ':'FALSE',K.map(k=>r[k].toFixed(2)).join('  '),r.en.slice(0,60),r.why?`<- ${r.why}`:'');
for(const k of K)console.log(k,'lowest true',Math.min(...rows.filter(r=>r.ok).map(r=>r[k])).toFixed(2),'highest false',Math.max(...rows.filter(r=>!r.ok).map(r=>r[k])).toFixed(2));
