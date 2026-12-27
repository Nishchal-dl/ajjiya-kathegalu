// PROTOTYPE, throwaway. Three arrivals, one pretend story screen.
const $=s=>document.querySelector(s),V={A:'Name on the start page',B:'Ajji at the door',C:'Say your name aloud'},K=Object.keys(V);
const q=new URLSearchParams(location.search);let v=V[q.get('variant')]?q.get('variant'):'C',S,timer;
const BOOKS=[['ರಾಸಸುಂದರಿ ದೇವಿ','ಕದ್ದು ಓದಲು ಕಲಿತವಳು','She learned to read in secret'],['ಬಿನೋದಿನಿ ದಾಸಿ','ರಂಗಮಂದಿರ ಕಟ್ಟಿಸಿದಳು, ಹೆಸರು ಮಾತ್ರ ಸಿಗಲಿಲ್ಲ','She got a theatre built, but not named after her',1],['ಕಾರ್ನೀಲಿಯಾ ಸೊರಾಬ್ಜಿ','ಕೋರ್ಟಿನ ಬಾಗಿಲು ತಟ್ಟಿದವಳು','She knocked on the door of the courts']];
const MIC='<svg width="28" height="32" viewBox="0 0 22 26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><rect x="7" y="2" width="8" height="13" rx="4"/><path d="M3 12a8 8 0 0 0 16 0M11 20v4"/></svg>';
const ajji=(s=122)=>`<svg width="${s}" height="${s}" style="flex-shrink:0" viewBox="0 0 200 200" role="img" aria-label="Ajji"><circle cx="141" cy="66" r="19" fill="#C9CDD6"/><path d="M30 200C32 156 62 138 100 138C138 138 168 156 170 200Z" fill="#7A1F2B" stroke="#F6F7F4"/><path d="M86 118H114V142C108 150 92 150 86 142Z" fill="#A56D4E"/><ellipse cx="100" cy="86" rx="38" ry="43" fill="#BC8462"/><path d="M60 92C54 36 146 36 140 92C136 70 118 58 100 55C82 58 64 70 60 92Z" fill="#DDE0E6"/><circle cx="100" cy="70" r="3.4" fill="#7A1F2B"/><g fill="none" stroke="#1E2440" stroke-width="2" stroke-linecap="round"><circle cx="84" cy="90" r="12"/><circle cx="116" cy="90" r="12"/><path d="M96 89Q100 86 104 89M78 91Q84 86 90 91M110 91Q116 86 122 91M89 114Q100 123 111 114"/></g><path d="M68 144L126 200H150L88 139Z" fill="#F6F7F4"/></svg>`;
const esc=s=>s.replace(/[&<>"]/g,c=>`&#${c.charCodeAt(0)};`);
const b=(d,c,h)=>`<button class="${c}" data-do="${d}">${h}</button>`,say=(k,e,c='big')=>`<p class="${c}">${k}</p><p class="en" lang="en">${e}</p>`;
const AI='<p class="ai">ಅಜ್ಜಿ ಒಂದು AI ಪಾತ್ರ. ಕಥೆಗಳು ನಿಜ, ಪುಸ್ತಕದಿಂದ ಬಂದವು.<br><span lang="en">Ajji is an AI character. The stories are true, from real books.</span></p>';
const NAMEQ=['ನಿನ್ನನ್ನ ಏನಂತ ಕರೀಲಿ, ಮಗು?','What shall I call you, child?'];
const nm=()=>S.name?esc(S.name)+', ':'';
function reset(){clearTimeout(timer);S={at:'',book:0,name:'',mic:'not asked',dlg:null,story:'opening',tries:0};
 const link=$('#entry').value==='link';S.at=v==='B'?'door':link?(v==='A'?'start':'sayname'):'shelf';draw();}
function begin(){S.at='story';S.story='opening';draw();}
function askMic(then){if(S.mic==='allowed')return then();S.dlg=then;draw();}
const scr={
 shelf:()=>`<div class="scr">${v==='B'?`<p class="h">${nm()}ಇವತ್ತು ಯಾರ ಕಥೆ?</p><p class="en" lang="en">Whose story today?</p>`:`<div style="display:flex;gap:14px;align-items:center">${ajji(96)}<div>${say('ಅಜ್ಜಿಯ ಕಥೆಗಳು',"True lives of remarkable women, told by a grandmother",'h')}</div></div>${AI}`}<div>${BOOKS.map((x,i)=>`<button class="book" data-do="book:${i}"><b>${x[0]}</b><span>${x[1]}</span><span class="en" lang="en">${x[2]}</span>${x[3]?'<span class="age">ವಯಸ್ಕರಿಗೆ · Adult content</span>':''}</button>`).join('')}</div></div>`,
 start:()=>`<div class="scr">${b('shelf','txt','← ಎಲ್ಲಾ ಕಥೆಗಳು')}${say(BOOKS[S.book][0],BOOKS[S.book][2])}<p class="en">ಕಂತು ೧ · ಸುಮಾರು ೨೦ ನಿಮಿಷ · <span lang="en">Episode 1, about 20 minutes</span></p>${$('#entry').value==='link'?AI:''}<div class="sp"></div><label for="nm">${say('ಅಜ್ಜಿ ನಿನ್ನನ್ನ ಏನಂತ ಕರೀಬೇಕು?','What should Ajji call you? You can leave this empty.','h')}</label><input id="nm" autocomplete="given-name" maxlength="40" value="${esc(S.name)}">${b('begin','pill','ಕಥೆ ಶುರು ಮಾಡು')}</div>`,
 door:()=>`<div class="scr mid"><div class="sp"></div>${ajji(170)}${say('ಅಜ್ಜಿಯ ಕಥೆಗಳು','True lives of remarkable women, told by a grandmother')}<div class="sp"></div>${b('hello','pill','ಅಜ್ಜಿ ಹತ್ರ ಬಾ')}<p class="en" lang="en">Come to Ajji. She will speak.</p></div>`,
 hello:()=>`<div class="scr mid own">${ajji()}<div class="sp"></div>${say('ಬಾ ಮಗು, ಕೂತ್ಕೋ. ನಾನು ನಿಜವಾದ ಅಜ್ಜಿ ಅಲ್ಲ, AI ಪಾತ್ರ. ಆದ್ರೆ ನಾನು ಹೇಳೋ ಕಥೆಗಳು ನಿಜ, ಪುಸ್ತಕದಲ್ಲಿ ಇರೋವು.','Come, child, sit. I am not a real grandmother, I am an AI character. But the stories I tell are true, and they are in the books.')}<div class="sp"></div>${b('toname','pill','ಸರಿ ಅಜ್ಜಿ')}</div>`,
 typename:()=>`<div class="scr mid ask">${ajji()}<div class="sp"></div><label for="nm">${say(...NAMEQ)}</label><input id="nm" style="color:var(--ink)" autocomplete="given-name" maxlength="40"><div class="sp"></div>${b('named','pill','ಹೀಗೆ ಕರಿ')}${b('noname','txt','ಹೆಸರು ಬೇಡ, ಮಗು ಅಂದ್ರೆ ಸಾಕು')}<p class="en" lang="en">No name, "child" is fine</p></div>`,
 sayname:()=>`<div class="scr mid ask">${ajji()}<div class="sp"></div>${say('ನಾನು ಅಜ್ಜಿ. ನಿಜವಾದವಳಲ್ಲ, AI ಪಾತ್ರ. '+NAMEQ[0],'I am Ajji. Not a real one, an AI character. '+NAMEQ[1])}<button class="ring" data-do="micname" aria-label="Say your name">${MIC}</button><p class="h">ಹೆಸರು ಹೇಳು</p>${AI}<div class="sp"></div>${b('nobegin','txt','ಹೆಸರು ಬೇಡ, ಕಥೆ ಶುರು ಮಾಡು')}<p class="en" lang="en">No name, start the story</p></div>`,
 hearname:()=>`<div class="scr mid ask">${ajji()}<div class="sp"></div>${say('ಹೇಳು ಮಗು…','Listening. Tap when you are done.')}<button class="ring" data-do="gotname" aria-label="Done">${MIC}</button><div class="sp"></div>${b('nobegin','txt','ಹೆಸರು ಬೇಡ, ಕಥೆ ಶುರು ಮಾಡು')}<p class="en" lang="en">No name, start the story</p></div>`,
 confirm:()=>`<div class="scr mid ask">${ajji()}<div class="sp"></div>${say(`${esc(S.name)}, ಸರಿನಾ?`,'Did I get your name right?')}<div class="sp"></div>${b('begin','pill','ಹೌದು, ಕಥೆ ಶುರು ಮಾಡು')}${b('wrong','txt','ಅಲ್ಲ, ಮತ್ತೆ ಹೇಳ್ತೀನಿ')}<p class="en" lang="en">No, I'll say it again</p>${b('nobegin','txt','ಹೆಸರು ಬೇಡ, ಕಥೆ ಶುರು ಮಾಡು')}<p class="en" lang="en">No name, start the story</p></div>`,
 giveup:()=>`<div class="scr mid own">${ajji()}<div class="sp"></div>${say('ಸರಿ, ಮಗು ಅಂತಾನೇ ಕರೀತೀನಿ.','All right, I will just call you child.')}<div class="sp"></div>${b('begin','pill','ಕಥೆ ಶುರು ಮಾಡು')}</div>`,
 refused:()=>`<div class="scr mid">${ajji()}<div class="sp"></div>${say('ಮೈಕ್ ಆಫ್ ಆಗಿದೆ.','The microphone is off. Allow it in the browser\'s settings for this site to talk to Ajji. You can still listen.')}<div class="sp"></div>${b('begin','pill','ಕಥೆ ಮುಂದುವರಿಸು')}</div>`,
 story:()=>({
  opening:()=>`<div class="scr mid own">${ajji()}<div class="sp"></div>${say(S.name?`ಬಾ ${esc(S.name)}, ಕೂತ್ಕೋ. ಕಾಫಿ ಆಯ್ತಾ?`:'ಬಾ ಮಗು, ಕೂತ್ಕೋ. ಕಾಫಿ ಆಯ್ತಾ?',`Come, ${S.name?esc(S.name):'child'}, sit. Had your coffee?`)}<div class="sp"></div>${b('mic','pill',MIC+'ಅಜ್ಜಿಯನ್ನು ಕೇಳು')}${b('q1','txt','Prototype: jump to her first question →')}</div>`,
  question:()=>`<div class="scr mid ask">${ajji()}<div class="sp"></div>${say('ನೀನು ಯಾವತ್ತಾದ್ರೂ ಕದ್ದು ಏನಾದ್ರೂ ಕಲಿತಿದ್ದೀಯಾ?','Have you ever learned something in secret?')}<button class="ring" data-do="mic" aria-label="Reply">${MIC}</button><div class="sp"></div>${b('opening','txt','ಕಥೆ ಮುಂದುವರಿಸು')}</div>`,
  listening:()=>`<div class="scr mid">${ajji()}<div class="sp"></div>${say('ಕೇಳ್ತಿದ್ದೀನಿ ಮಗು…','Listening.')}<button class="ring" data-do="opening" aria-label="Done">${MIC}</button><div class="sp"></div></div>`})[S.story]()};
function draw(){$('#phone').innerHTML=scr[S.at]()+(S.dlg?`<div class="dlg" lang="en"><div><b>"ajjiya-kathegalu" would like to use the microphone</b><nav>${b('deny','','Don\'t allow')}${b('allow','','Allow')}</nav></div></div>`:'');
 $('#vname').textContent=`${v} (${V[v]})`;$('#state').textContent=`screen: ${S.at}${S.at==='story'?' / '+S.story:''}\nname: ${S.name||'(none)'}\nmic: ${S.mic}`;}
const D={
 book:i=>{S.book=+i;S.at=v==='A'?'start':v==='B'?'story':'sayname';},shelf:()=>S.at='shelf',begin:()=>{const n=$('#nm');if(n)S.name=n.value.trim();S.at='story';S.story='opening';},
 hello:()=>S.at='hello',toname:()=>S.at='typename',named:()=>{S.name=$('#nm').value.trim();after();},noname:()=>after(),nobegin:()=>{S.name='';S.at='story';},wrong:()=>{S.name='';S.at=++S.tries<2?'hearname':'giveup';},
 micname:()=>askMic(()=>{S.at='hearname';draw();}),gotname:()=>{S.name='ಅನು';S.at='confirm';},
 mic:()=>askMic(()=>{S.story='listening';draw();}),q1:()=>S.story='question',opening:()=>S.story='opening',
 allow:()=>{S.mic='allowed';const f=S.dlg;S.dlg=null;f();},deny:()=>{S.mic='refused';S.dlg=null;S.at='refused';},
 reset,prev:()=>go(-1),next:()=>go(1)};
function after(){S.at=$('#entry').value==='link'?'story':'shelf';}
function go(n){v=K[(K.indexOf(v)+n+K.length)%K.length];history.replaceState(0,'','?variant='+v);reset();}
document.addEventListener('click',e=>{const t=e.target.closest('[data-do]');if(!t)return;const[d,a]=t.dataset.do.split(':');D[d](a);draw();});
document.addEventListener('keydown',e=>{if(e.target.matches('input,select'))return;if(e.key==='ArrowLeft')go(-1);if(e.key==='ArrowRight')go(1);});
$('#entry').onchange=reset;reset();
