// PROTOTYPE. Can a word-by-word check catch one wrong key word? Each pair: ids | true line | false line | what changed
import {writeJ,total} from './lib.mjs';import {prism,whole,byId,chat} from './common.mjs';
const T=`101|ಮೇರಿಯ ಅಕ್ಕ ಬ್ರೋನ್ಯಾಗೆ ಪ್ಯಾರಿಸ್‌ಗೆ ಹೋಗಿ ಡಾಕ್ಟರ್ ಓದ್ಬೇಕು ಅಂತ ಕನಸು.|ಮೇರಿಯ ಅಕ್ಕ ಬ್ರೋನ್ಯಾಗೆ ಪ್ಯಾರಿಸ್‌ಗೆ ಹೋಗಿ ವಕೀಲಿ ಓದ್ಬೇಕು ಅಂತ ಕನಸು.|doctor→lawyer
103|ಮೇರಿ ದುಡಿದ ದುಡ್ಡನ್ನ ಅಕ್ಕನ ಓದಿಗೆ ಎತ್ತಿಡ್ತಾಳೆ.|ಮೇರಿ ದುಡಿದ ದುಡ್ಡನ್ನ ಅಕ್ಕನ ಮದುವೆಗೆ ಎತ್ತಿಡ್ತಾಳೆ.|studies→wedding
103|ಮೇರಿ ದುಡಿದ ದುಡ್ಡನ್ನ ಅಕ್ಕನ ಓದಿಗೆ ಎತ್ತಿಡ್ತಾಳೆ.|ಮೇರಿ ಸಾಲ ಮಾಡಿದ ದುಡ್ಡನ್ನ ಅಕ್ಕನ ಓದಿಗೆ ಎತ್ತಿಡ್ತಾಳೆ.|earned→borrowed
105|ಮೇರಿ ಪೋಲೆಂಡಿನ ದೂರದ ಹಳ್ಳಿಗಳಲ್ಲಿ ಪಾಠ ಹೇಳ್ಕೊಡ್ತಾಳೆ.|ಮೇರಿ ಫ್ರಾನ್ಸಿನ ದೂರದ ಹಳ್ಳಿಗಳಲ್ಲಿ ಪಾಠ ಹೇಳ್ಕೊಡ್ತಾಳೆ.|Poland→France
105|ಬೇಸಿಗೆ ರಜೇಲೂ ಮೇರಿ ಕೆಲಸ ಬಿಡಲ್ಲ.|ಚಳಿಗಾಲದ ರಜೇಲೂ ಮೇರಿ ಕೆಲಸ ಬಿಡಲ್ಲ.|summer→winter
109|ಸಕ್ಕರೆ ಕಾರ್ಖಾನೆ ಲೈಬ್ರರಿಯಿಂದ ಭೌತಶಾಸ್ತ್ರದ ಪುಸ್ತಕ ತಂದು ಓದ್ತಾಳೆ.|ಬಟ್ಟೆ ಕಾರ್ಖಾನೆ ಲೈಬ್ರರಿಯಿಂದ ಭೌತಶಾಸ್ತ್ರದ ಪುಸ್ತಕ ತಂದು ಓದ್ತಾಳೆ.|sugar→cloth
109|ಸಕ್ಕರೆ ಕಾರ್ಖಾನೆ ಲೈಬ್ರರಿಯಿಂದ ಭೌತಶಾಸ್ತ್ರದ ಪುಸ್ತಕ ತಂದು ಓದ್ತಾಳೆ.|ಸಕ್ಕರೆ ಕಾರ್ಖಾನೆ ಲೈಬ್ರರಿಯಿಂದ ರಸಾಯನಶಾಸ್ತ್ರದ ಪುಸ್ತಕ ತಂದು ಓದ್ತಾಳೆ.|physics→chemistry
110|ಅಪ್ಪನಿಗೆ ಕಾಗದ ಬರೀತಾ ಬರೀತಾನೇ ಲೆಕ್ಕ ಕಲೀತಾಳೆ.|ಅಕ್ಕನಿಗೆ ಕಾಗದ ಬರೀತಾ ಬರೀತಾನೇ ಲೆಕ್ಕ ಕಲೀತಾಳೆ.|father→sister
117|ಅಕ್ಕನ ಓದು ಮುಗಿದ್ಮೇಲೆ ಮೇರಿ ಓದು ಶುರು.|ಅಕ್ಕನ ಮದುವೆ ಮುಗಿದ್ಮೇಲೆ ಮೇರಿ ಓದು ಶುರು.|studies→wedding
119|ನವೆಂಬರ್ ಮೂರಕ್ಕೆ ಸೋರ್ಬನ್‌ನಲ್ಲಿ ವಿಜ್ಞಾನದ ಕ್ಲಾಸು ಶುರು.|ಡಿಸೆಂಬರ್ ಮೂರಕ್ಕೆ ಸೋರ್ಬನ್‌ನಲ್ಲಿ ವಿಜ್ಞಾನದ ಕ್ಲಾಸು ಶುರು.|November→December
122|ಲೆಕ್ಕ, ಭೌತಶಾಸ್ತ್ರ, ಎರಡರಲ್ಲೂ ಸ್ನಾತಕೋತ್ತರ ಪದವಿ ತಗೋತಾಳೆ.|ಲೆಕ್ಕ, ಭೌತಶಾಸ್ತ್ರ, ಎರಡರಲ್ಲೂ ಚಿನ್ನದ ಪದಕ ತಗೋತಾಳೆ.|degree→gold medal
202|ಮೇರಿ ತನ್ನ ಸಂಶೋಧನೆ ಸದ್ಯಕ್ಕೆ ನಿಲ್ಲಿಸ್ತಾಳೆ.|ಮೇರಿ ತನ್ನ ಸಂಶೋಧನೆ ಶಾಶ್ವತವಾಗಿ ನಿಲ್ಲಿಸ್ತಾಳೆ.|for now→for good
203|ಎಲ್ಲ ಹೆಂಗಸರ ಹಾಗೆ ಮೇರಿ ದಾದಿ ಕೆಲಸ ಮಾಡಲ್ಲ.|ಎಲ್ಲ ಹೆಂಗಸರ ಹಾಗೆ ಮೇರಿ ಅಡುಗೆ ಕೆಲಸ ಮಾಡಲ್ಲ.|nursing→cooking
205|ಮಹಿಳಾ ಸಂಘದ ಸಹಾಯದಿಂದ ಸಾಮಾನ್ಯ ಮೋಟಾರು ಗಾಡಿಗೆ ಎಕ್ಸ್‌ರೇ ಯಂತ್ರ ಕೂರಿಸ್ತಾರೆ.|ಸರ್ಕಾರದ ಸಹಾಯದಿಂದ ಸಾಮಾನ್ಯ ಮೋಟಾರು ಗಾಡಿಗೆ ಎಕ್ಸ್‌ರೇ ಯಂತ್ರ ಕೂರಿಸ್ತಾರೆ.|women's group→government
205|ಆ ಗಾಡಿಗಳು ಆಸ್ಪತ್ರೆಯಿಂದ ಆಸ್ಪತ್ರೆಗೆ ಓಡಾಡ್ತವೆ.|ಆ ಗಾಡಿಗಳು ಹಳ್ಳಿಯಿಂದ ಹಳ್ಳಿಗೆ ಓಡಾಡ್ತವೆ.|hospital→village
206|ಮೇರಿ ಎಕ್ಸ್‌ರೇ ಕಾರು ಹತ್ತಿ ಯುದ್ಧರಂಗಕ್ಕೆ ಹೋಗ್ತಾಳೆ.|ಮೇರಿ ಎಕ್ಸ್‌ರೇ ರೈಲು ಹತ್ತಿ ಯುದ್ಧರಂಗಕ್ಕೆ ಹೋಗ್ತಾಳೆ.|car→train
207|ಅಡ್ಡ ಹಾಕಿದ ಅಧಿಕಾರಿಗಳನ್ನ ಒಲಿಸ್ಕೊಂಡು ಒಳಗೆ ಹೋಗ್ತಾಳೆ.|ಅಡ್ಡ ಹಾಕಿದ ವೈದ್ಯರನ್ನ ಒಲಿಸ್ಕೊಂಡು ಒಳಗೆ ಹೋಗ್ತಾಳೆ.|officials→doctors
208|ಗುಂಡು ಹೊಕ್ಕ ಸೈನಿಕರ ಮೈಯೊಳಗೆ ಎಕ್ಸ್‌ರೇಲಿ ನೋಡ್ತಾಳೆ.|ಗುಂಡು ಹೊಕ್ಕ ಮಕ್ಕಳ ಮೈಯೊಳಗೆ ಎಕ್ಸ್‌ರೇಲಿ ನೋಡ್ತಾಳೆ.|soldiers→children`.split('\n').map(x=>x.split('|'));
export async function words(kn,ids){const p=ids.map(i=>byId[i].text),w=[...new Set(kn.replace(/[.,!?'"“”‘’]/g,' ').split(/\s+/).filter(x=>[...x].length>1))];
 const r=await prism('words',{passages:p,claim:kn},Object.fromEntries(w.map((x,i)=>['w'+i,{type:'noul',instructions:`Look only at the word "${x}" in \`claim\` (spoken Kannada). Does the idea it expresses there agree with \`passages\` (literary Kannada)? Different wording for the same thing is fine.`,criteria:{true:'The passages say the same thing in other words, or the word is only grammar or a linking word',false:'The passages say something different, or never mention it: another person, thing, place, number, time or action'}}])));
 const e=w.map((x,i)=>[x,r['w'+i]]).sort((a,b)=>a[1]-b[1]);return{min:e[0][1],worst:e[0][0]};}
export async function diff(kn,ids){const o=await chat('diff',[{role:'system',content:'You compare one spoken Kannada sentence with passages from a book. Different wording for the same thing is fine. Look for any word that changes a FACT: person, object, place, time, number, action or reason. Answer with one line: OK, or WRONG | <the word> | <what the passages say instead>.'},{role:'user',content:`PASSAGES:\n${ids.map(i=>byId[i].text).join('\n')}\n\nSENTENCE: ${kn}`}],{effort:'none',max_tokens:120,temperature:0});return o;}
if(process.argv[1].endsWith('plant.mjs')){const rows=await Promise.all(T.flatMap(([id,a,b,why])=>[[a,true],[b,false]].map(async([kn,ok])=>{const ids=[+id];const [w,k,d]=await Promise.all([whole([{type:'book',kn,src:ids}],0),words(kn,ids),diff(kn,ids).catch(e=>'ERR '+e.message)]);return{id,kn,ok,why,whole:w,words:k,diff:d}})));
 writeJ('plant.json',rows);const t=rows.filter(x=>x.ok),f=rows.filter(x=>!x.ok);console.log('WHOLE LINE at .8: caught',f.filter(x=>x.whole<.8).length,'of',f.length,'| true lines failed',t.filter(x=>x.whole<.8).length,'of',t.length);
 for(const c of [.2,.3,.4,.5,.6,.7,.8])console.log('WORDS min <',c,': caught',f.filter(x=>x.words.min<c).length,'| true failed',t.filter(x=>x.words.min<c).length);
 console.log('105B DIFF: caught',f.filter(x=>!/^\W*OK/.test(x.diff)).length,'| true failed',t.filter(x=>!/^\W*OK/.test(x.diff)).length);
 for(const x of rows)console.log(x.ok?'T':'F',x.why,'| whole',x.whole.toFixed(2),'| words',x.words.min.toFixed(2),x.words.worst,'|',x.diff.slice(0,70).replace(/\n/g,' '));console.log('₹'+total().toFixed(2));}
