// PROTOTYPE, throwaway. One pretend player, three screens (A, B, C).
const L = window.LINES, $ = s => document.querySelector(s), phone = $('#phone'), au = new Audio();
const NAMES = {D: 'B, with scrolling lines', A: 'Scrolling script', B: 'One line on stage', C: 'Page of a book'};
const kd = n => String(n).replace(/\d/g, d => '೦೧೨೩೪೫೬೭೮೯'[d]);
const ACTS = ['', 'ಕನಸು', 'ಪುಸ್ತಕ ಬಂತು', 'ಒಂದು ಹಾಳೆ', 'ಸೆರಗಿನ ಒಳಗೆ', 'ಮುಂದಿನ ಕಥೆ'];
const Q = 'ಅಜ್ಜಿ, ಓದೋದು ಯಾಕೆ ತಪ್ಪಾಗಿತ್ತು?';
const ANSWER = [['ಹೆಂಗಸರು ಓದಿದರೆ ಮನೆಗೆ ಕೇಡು ಅಂತ ಜನ ನಂಬಿದ್ದರು, ಮಗು.', 'People believed a woman who read would bring harm to the house, child.']];
const BRIDGE = [['ಸರಿ, ಎಲ್ಲಿ ನಿಲ್ಲಿಸಿದ್ದೆ? ಹಾಂ…', 'Right, where did I stop? Ah yes…']];
const REACT = [['ಹೌದಾ ಮಗು! ಹೇಳಿದ್ದು ಒಳ್ಳೇದಾಯ್ತು.', 'Is that so, child! I am glad you told me.']];
let variant = new URLSearchParams(location.search).get('variant'); if (!NAMES[variant]) variant = 'D';
// modes: ready playing paused finishing listening thinking answering waiting ended
const S = {mode: 'ready', i: 0, kind: 'question', say: null, en: true, follow: true, sheet: null, map: false, left: 0, notes: [], max: 0};
let seq = 0, resumeAfter = false;
const set = o => { Object.assign(S, o); render(); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function play(i) { seq++; S.max = Math.max(S.max, i); const l = L[i]; if (!l) return set({mode: 'ended'});
  const go = () => { au.currentTime = l.start; au.play().catch(() => {}); };
  if (!au.src.endsWith(l.file)) { au.src = l.file; au.addEventListener('loadedmetadata', go, {once: true}); } else go();
  set({mode: 'playing', i, say: null, sheet: null}); }
function pause() { seq++; au.pause(); set({mode: 'paused'}); }
function jump(i) { S.follow = true; play(i); }
function mic() { const inGap = au.currentTime >= L[S.i].end;
  if (S.mode === 'playing' && !inGap) return set({mode: 'finishing'});
  if (S.mode === 'finishing') return set({mode: 'playing'});
  listen('question'); }
async function listen(kind) { au.pause(); const my = ++seq; set({mode: 'listening', kind, left: 25, total: 25, say: null});
  const t0 = Date.now(); while (S.left > 0) { await sleep(100); if (my !== seq) return; S.left = S.total - (Date.now() - t0) / 1000; tick(); } heard(); }
function cancelListen() { S.kind === 'reply' ? play(S.i + 1) : resumeNext(); }
function resumeNext() { play(Math.min(S.i + (S.mode === 'paused' ? 0 : 1), L.length - 1)); }
async function heard() { const my = ++seq, kind = S.kind; set({mode: 'thinking'}); await sleep(2800); if (my !== seq) return;
  const lines = kind === 'question' ? [...ANSWER, ...BRIDGE] : REACT;
  if (kind === 'question') S.notes.push({after: S.i, q: Q, a: ANSWER[0]});
  for (const say of lines) { set({mode: 'answering', say}); await sleep(4200); if (my !== seq) return; }
  play(S.i + 1); }
async function wait() { au.pause(); const my = ++seq, n = +$('#optWait').value * (L[S.i].part === 'closing' ? 2 : 1); set({mode: 'waiting', left: n, total: n}); if (!n) return;
  const t0 = Date.now(); while (S.left > 0) { await sleep(100); if (my !== seq) return; S.left = S.total - (Date.now() - t0) / 1000; tick(); } play(S.i + 1); }
function openSrc(i) { resumeAfter = S.mode === 'playing' && $('#optSrc').value === '1'; if (resumeAfter) { au.pause(); S.mode = 'paused'; } set({sheet: i}); }
function closeSrc() { S.sheet = null; if (resumeAfter) play(S.i); else render(); resumeAfter = false; }

setInterval(() => { if (S.mode !== 'playing' && S.mode !== 'finishing') return; if (!au.src.endsWith(L[S.i].file) || au.seeking || au.readyState < 2) return;
  const t = au.currentTime, l = L[S.i], n = L[S.i + 1];
  if (t >= l.end || au.ended) { if (S.mode === 'finishing') return listen('question'); if (l.ask) return wait(); if (!n) return set({mode: 'ended'});
    if (n.file === l.file && t >= n.start) { S.max = Math.max(S.max, S.i + 1); set({i: S.i + 1}); } }
  tick(); }, 60);

// ---------- drawing
const svg = (p, w = 22, h = 22) => `<svg width="${w}" height="${h}" viewBox="0 0 22 ${h > w ? 26 : 22}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const MIC = svg('<rect x="7" y="2" width="8" height="13" rx="4"/><path d="M3 12a8 8 0 0 0 16 0M11 20v4"/>', 22, 26), PAUSE = svg('<path d="M7 3v16M15 3v16" stroke-width="4" stroke-linecap="butt"/>'), PLAY = svg('<path d="M6 3L18 11L6 19Z" fill="currentColor"/>'), BACK = svg('<path d="M14 4L7 11L14 18"/>'), FWD = svg('<path d="M8 4L15 11L8 18"/>'), X = svg('<path d="M4 4L18 18M18 4L4 18"/>');
const ajji = (talk, s = 150) => `<svg width="${s}" height="${s}" viewBox="0 0 200 200" role="img" aria-label="Ajji"><circle cx="141" cy="66" r="19" fill="#C9CDD6"/><path d="M30 200C32 156 62 138 100 138C138 138 168 156 170 200Z" fill="#7A1F2B" stroke="#F6F7F4"/><path d="M86 118H114V142C108 150 92 150 86 142Z" fill="#A56D4E"/><ellipse cx="100" cy="86" rx="38" ry="43" fill="#BC8462"/><path d="M60 92C54 36 146 36 140 92C136 70 118 58 100 55C82 58 64 70 60 92Z" fill="#DDE0E6"/><circle cx="100" cy="70" r="3.4" fill="#7A1F2B"/><g fill="none" stroke="#1E2440" stroke-width="2" stroke-linecap="round"><circle cx="84" cy="90" r="12"/><circle cx="116" cy="90" r="12"/><path d="M96 89Q100 86 104 89"/>${talk ? '' : '<path d="M78 91Q84 86 90 91M110 91Q116 86 122 91M89 114Q100 123 111 114"/>'}</g>${talk ? '<circle cx="84" cy="90" r="2.8" fill="#1E2440"/><circle cx="116" cy="90" r="2.8" fill="#1E2440"/><path d="M91 113Q100 110 109 113Q107 123 100 123Q93 123 91 113Z" fill="#5C1720"/>' : ''}<path d="M68 144L126 200H150L88 139Z" fill="#F6F7F4"/></svg>`;
const cap = t => S.en ? `<p class="en" lang="en">${t}</p>` : '';
const pages = l => [...new Set(l.src.map(s => s.page))];
const label = l => l.type === 'aside' ? '<div class="lab">ಅಜ್ಜಿಯ ಮಾತು</div>' : l.type === 'dramatised' ? '<div class="lab">ಅಜ್ಜಿಯ ಕಲ್ಪನೆ</div>' : '';
const btn = (act, cls, html, aria = '') => `<button class="${cls}" data-do="${act}" ${aria && `aria-label="${aria}"`}>${html}</button>`;
const head = t => `<div class="head">${btn('shelf', 'ic', BACK, 'Back to the shelf')}<div class="t">${t}</div>${btn('en', 'ic', `<span class="cc ${S.en ? 'on' : ''}">EN</span>`, 'English captions')}</div>`;
const segs = pad => `<div class="segs" style="padding:${pad}">${[1, 2, 3, 4].map(a => `<i><b data-act="${a}"></b></i>`).join('')}</div>`;
const playBtn = () => S.mode === 'playing' || S.mode === 'finishing' ? btn('pause', 'round', PAUSE, 'Pause') : btn('resume', 'round', PLAY, 'Play');
const micBtn = () => S.mode === 'finishing' ? btn('mic', 'pill wait', 'ಈ ಮಾತು ಮುಗಿಸ್ತೀನಿ…') : btn('mic', 'pill', MIC + 'ಅಜ್ಜಿಯನ್ನು ಕೇಳು');
const srcSheet = () => S.sheet == null ? '' : `${btn('closeSrc', 'veil', '', 'Close')}<div class="sheet"><div style="display:flex;align-items:center"><div style="flex:1;font-size:21px;color:var(--maroon)">ಪುಸ್ತಕದಲ್ಲಿ, ಪುಟ ${pages(L[S.sheet]).map(kd).join(', ')}</div>${btn('closeSrc', 'ic', X, 'Close')}</div><p style="font-size:18px;line-height:1.6">${L[S.sheet].kn}</p>${L[S.sheet].src.map(s => `<div class="src"><p class="bn" lang="bn">${s.bn}</p><p style="font-size:18px;line-height:1.6">${s.kn}</p><p class="en" lang="en">${s.en}</p></div>`).join('')}</div>`;
const doneBtns = () => btn('restart', 'pill', 'ಮತ್ತೆ ಕೇಳು') ;
// the conversation, shared words; each version decides where it sits
function talk() {
  if (S.mode === 'listening') return {t: S.kind === 'reply' ? 'ಹೇಳು ಮಗು…' : 'ಕೇಳು ಮಗು…', e: 'Listening. Tap when you are done.', b: btn('heard', 'ring', MIC, 'Done speaking'), x: btn('cancel', 'txt', 'ಬೇಡ, ಕಥೆ ಮುಂದುವರಿಸು'), c: 1};
  if (S.mode === 'thinking') return {t: 'ಹಾಂ… ತಾಳು, ನೋಡ್ತೀನಿ.', e: 'Hm… wait, let me see.', b: '', x: btn('cancel', 'txt', 'ಬೇಡ, ಕಥೆ ಮುಂದುವರಿಸು')};
  if (S.mode === 'answering') return {t: S.say[0], e: S.say[1], b: '', x: S.kind === 'question' && S.say !== BRIDGE[0] ? btn('again', 'txt', 'ಇನ್ನೊಂದು ಪ್ರಶ್ನೆ') : btn('cancel', 'txt', 'ಕಥೆ ಮುಂದುವರಿಸು')};
}
const count = on => on ? '<div class="count"><b data-count></b></div>' : '';

function A() { const l = L[S.i], tk = talk(); let last = 0;
  const list = L.slice(0, S.i + 2).map((l, i) => { const now = i === S.i, h = l.act !== last && l.act > 0 ? `<div class="actn">${ACTS[last = l.act]}</div>` : '';
    if (i > S.i && L[S.i].ask) return '';
    return h + `<div class="l ${l.type} ${now ? 'now' : i > S.i ? 'next' : ''}" ${now ? 'data-now' : ''}>${label(l)}<button class="kn" data-do="jump:${i}">${l.kn}</button>${now ? cap(l.en) : ''}${l.type === 'book' && i <= S.i ? btn('src:' + i, now ? 'tag' : 'pg', now ? `ಪುಸ್ತಕದಲ್ಲಿ ನೋಡು, ಪುಟ ${pages(l).map(kd).join(', ')}` : `ಪುಟ ${pages(l).map(kd).join(', ')}`) : ''}</div>`; }).join('');
  let foot = `<div class="ctl">${playBtn()}${micBtn()}</div>`;
  if (S.mode === 'waiting') foot = `${count(S.total)}<div class="ctl">${btn('reply', 'pill', MIC + 'ಅಜ್ಜಿಗೆ ಹೇಳು')}${btn('carry', 'txt', 'ಮುಂದುವರಿಸು')}</div>`;
  if (S.mode === 'ended') foot = `<div class="ctl">${doneBtns()}</div>`;
  return `${head('ರಾಸಸುಂದರಿ ದೇವಿ, ಕದ್ದ ಹಾಳೆ')}${segs('4px 24px 8px')}<div class="list" data-scroll>${list}</div>${S.follow || tk ? '' : btn('follow', 'back', 'ಅಜ್ಜಿ ಇರುವಲ್ಲಿಗೆ')}${foot}${tk ? `<div class="veil"></div><div class="sheet" style="align-items:center;text-align:center">${count(tk.c)}${S.kind === 'question' && S.mode !== 'listening' ? `<div class="lab">${Q}</div>` : ''}<p style="font-size:24px;line-height:1.6">${tk.t}</p>${cap(tk.e)}${tk.b}${tk.x}</div>` : ''}`; }

function B() { const l = L[S.i], tk = talk(), ask = l.ask && S.mode === 'waiting' || (tk && S.kind === 'reply');
  phone.className = 'B ' + (ask ? 'ask' : tk ? '' : l.type);
  const top = `${head(`${ACTS[l.act]}<br><span class="lab" data-left></span>`)}${segs('4px 24px 0')}`;
  if (tk) return `${top}<div class="stage">${S.kind === 'question' && S.mode !== 'listening' ? `<div class="lab">ನೀನು ಕೇಳಿದ್ದು: ${Q}</div>` : ''}${S.mode === 'listening' ? '' : ajji(S.mode === 'answering')}<p class="kn">${tk.t}</p>${cap(tk.e)}${tk.b}</div>${count(tk.c)}<div class="ctl" style="justify-content:center">${tk.x}</div>`;
  if (ask) return `${top}<div class="stage"><p class="kn">${l.kn}</p>${cap(l.en)}${btn('reply', 'ring', MIC, 'Reply to Ajji')}<div style="font-size:20px">ಅಜ್ಜಿಗೆ ಹೇಳು</div></div>${count(S.total)}<div class="ctl" style="justify-content:center">${btn('carry', 'txt', 'ಕಥೆ ಮುಂದುವರಿಸು')}</div>`;
  return `${top}<div class="stage">${ajji(l.type !== 'book' && S.mode !== 'paused', 120)}${label(l)}<p class="kn">${l.kn}</p>${cap(l.en)}</div><div class="slot">${l.type === 'book' ? btn('src:' + S.i, 'tag', `ಪುಸ್ತಕದಲ್ಲಿ ನೋಡು, ಪುಟ ${pages(l).map(kd).join(', ')}`) : ''}</div>${S.mode === 'ended' ? `<div class="ctl">${doneBtns()}</div>` : `<div class="ctl" style="padding-bottom:6px;justify-content:center;gap:28px">${btn('jump:' + Math.max(0, S.i - 1), 'ic', BACK, 'Previous line')}${playBtn()}${btn('jump:' + Math.min(L.length - 1, S.i + 1), 'ic', FWD, 'Next line')}</div><div class="ctl" style="padding-top:6px">${micBtn()}</div>`}`; }

function C() { const l = L[S.i], tk = talk();
  const body = L.map((x, i) => x.act !== l.act ? '' : `<span class="s ${x.type} ${i === S.i ? 'now' : ''}" ${i === S.i ? 'data-now' : ''} data-do="jump:${i}">${x.kn}</span>${x.type === 'book' ? btn('src:' + i, 'num', pages(x).map(kd).join(','), 'Page ' + pages(x)) : ' '}` + S.notes.filter(n => n.after === i).map(n => `<div class="note"><div class="lab">ನೀನು ಕೇಳಿದ್ದು: ${n.q}</div>${n.a[0]}</div>`).join('')).join('');
  const map = S.map ? `${btn('map', 'veil', '', 'Close')}<div class="sheet map"><div style="font-size:21px;color:var(--maroon)">ಕದ್ದ ಹಾಳೆ</div><div>${[1, 2, 3, 4].map(a => { const f = L.findIndex(x => x.act === a), e = L.filter(x => x.act === a); return `<button class="${a === l.act ? 'cur' : ''}" data-do="jump:${f}"><span>${kd(a)}</span><span style="flex:1">${a <= l.act ? ACTS[a] : '…'}</span><span class="lab">${kd(Math.max(1, Math.round((e.at(-1).end - e[0].start) / 60)))} ನಿಮಿಷ</span></button>`; }).join('')}</div></div>` : '';
  let dock = cap(l.en) + label(l), foot = `<div class="ctl">${playBtn()}${micBtn()}</div>`;
  if (tk) { dock = `${count(tk.c)}<p style="font-size:21px;line-height:1.5">${tk.t}</p>${cap(tk.e)}`; foot = `<div class="ctl" style="justify-content:center">${tk.b ? btn('heard', 'pill', MIC + 'ಆಯ್ತು') : ''}${tk.x}</div>`; }
  if (S.mode === 'waiting') { dock = `${count(S.total)}<p style="font-size:21px;line-height:1.5">${l.kn}</p>${cap(l.en)}`; foot = `<div class="ctl">${btn('reply', 'pill', MIC + 'ಅಜ್ಜಿಗೆ ಹೇಳು')}${btn('carry', 'txt', 'ಮುಂದುವರಿಸು')}</div>`; }
  if (S.mode === 'ended') foot = `<div class="ctl">${doneBtns()}</div>`;
  return `${head(`<button data-do="map" style="min-height:44px;color:var(--maroon)">ಭಾಗ ${kd(Math.min(4, l.act))} / ೪ ▾ <span class="lab" data-left></span></button>`)}<div class="page" data-scroll><h2>${ACTS[l.act]}</h2>${body}</div>${S.follow || tk ? '' : btn('follow', 'back', 'ಅಜ್ಜಿ ಇರುವಲ್ಲಿಗೆ')}<div class="dock">${dock}</div>${foot}${map}`; }

// D: B's screen, but the lines scroll through it; everything except the current line is faded
const FACE = 122; // one size on every screen, between the 96 and 150 first tried
function D() { const l = L[S.i], tk = talk(); if (S.mode === 'waiting' || tk && S.kind === 'reply' && S.mode === 'listening') return B().replace(/<div class="count">.*?<\/div>/, '');
  const top = `${head(`${ACTS[l.act]}<br><span class="lab" data-left></span>`)}${segs('4px 24px 0')}`, face = talking => `<div class="face">${ajji(talking, FACE)}</div>`;
  if (tk) { phone.className = 'B D' + (S.kind === 'reply' ? ' ask' : ''); return `${top}${face(S.mode === 'answering')}<div class="stage">${S.kind === 'question' && S.mode !== 'listening' ? `<div class="lab">ನೀನು ಕೇಳಿದ್ದು: ${Q}</div>` : ''}<p class="kn">${tk.t}</p>${cap(tk.e)}${tk.b}</div>${count(tk.c)}<div class="ctl" style="justify-content:center">${tk.x}</div>`; }
  phone.className = 'B D ' + l.type;
  const nx = L[S.i + 1], hideNext = nx && (nx.ask || (nx.part === 'scene 3' && L[S.i].part !== 'scene 3')); // never show a question or the moment early
  const list = L.slice(0, Math.max(S.max, S.i + (hideNext ? 0 : 1)) + 1).map((x, i) => { const now = i === S.i, heard = i <= S.max;
    return `<div class="l ${x.type} ${now ? 'now' : ''}" ${now ? 'data-now' : ''}>${now ? label(x) : ''}${heard ? btn('jump:' + i, 'kn', x.kn) : `<p class="kn">${x.kn}</p>`}${now ? cap(x.en) : ''}${x.type === 'book' && heard ? btn('src:' + i, now ? 'tag' : 'pg', now ? `ಪುಸ್ತಕದಲ್ಲಿ ನೋಡು, ಪುಟ ${pages(x).map(kd).join(', ')}` : `ಪುಟ ${pages(x).map(kd).join(', ')}`) : ''}</div>`; }).join('');
  const fwd = S.i < S.max ? btn('jump:' + (S.i + 1), 'ic', FWD, 'Next line') : '<span class="ic" style="opacity:.25">' + FWD + '</span>';
  return `${top}${face(l.type !== 'book' && S.mode !== 'paused')}<div class="list ${S.follow ? '' : 'free'}" data-scroll>${list}</div>${S.follow ? '' : btn('follow', 'back', 'ಅಜ್ಜಿ ಇರುವಲ್ಲಿಗೆ')}${S.mode === 'ended' ? `<div class="ctl">${doneBtns()}</div>` : `<div class="ctl" style="padding:8px 24px 6px;justify-content:center;gap:28px">${btn('jump:' + Math.max(0, S.i - 1), 'ic', BACK, 'Previous line')}${playBtn()}${fwd}</div><div class="ctl" style="padding-top:6px">${micBtn()}</div>`}`; }

let lastTop = 0, lastKey = '';
function render() { const old = phone.querySelector('[data-scroll]'); if (old) lastTop = old.scrollTop; phone.className = variant;
  phone.innerHTML = {A, B, C, D}[variant]() + srcSheet();
  const sc = phone.querySelector('[data-scroll]'), now = phone.querySelector('[data-now]');
  if (sc) { const key = variant + (variant === 'C' ? L[S.i].act : ''), jumpy = key !== lastKey || matchMedia('(prefers-reduced-motion: reduce)').matches; lastKey = key;
    sc.scrollTop = lastTop;
    if (S.follow && now) { const r = now.getBoundingClientRect(), b = sc.getBoundingClientRect(); sc.scrollTo({top: sc.scrollTop + r.top - b.top - (variant === 'D' ? Math.max(50, (b.height - r.height) / 2) : b.height * (variant === 'A' ? .3 : .35)), behavior: jumpy ? 'auto' : 'smooth'}); }
    for (const e of ['wheel', 'touchmove']) sc.addEventListener(e, () => { if (S.follow) { S.follow = false; sc.classList.add('free'); phone.insertAdjacentHTML('beforeend', btn('follow', 'back', 'ಅಜ್ಜಿ ಇರುವಲ್ಲಿಗೆ')); } }, {passive: true}); }
  $('#vname').textContent = `${variant}: ${NAMES[variant]}`; tick(); }
function tick() { const l = L[S.i], t = S.mode === 'ready' ? 0 : Math.max(l.start, Math.min(l.end, au.currentTime || 0));
  for (const b of phone.querySelectorAll('[data-act]')) { const e = L.filter(x => x.act === +b.dataset.act), s = e[0].start, f = e.at(-1).end; b.style.width = (l.act > +b.dataset.act ? 100 : l.act < +b.dataset.act ? 0 : Math.min(100, (t - s) / (f - s) * 100)) + '%'; }
  const c = phone.querySelector('[data-count]'); if (c) c.style.width = S.left / S.total * 100 + '%';
  const m = phone.querySelector('[data-left]'); if (m) m.textContent = l.act > 4 ? '' : `ಇನ್ನು ${kd(Math.max(1, Math.ceil((303 - t) / 60)))} ನಿಮಿಷ`;
  $('#state').textContent = JSON.stringify({mode: S.mode, line: `${S.i + 1} of ${L.length} (${l.type})`, act: l.act, ajjiQuestion: !!l.ask, talkingAbout: S.kind, secondsLeft: +S.left.toFixed(0), captions: S.en, following: S.follow, audio: +au.currentTime.toFixed(1)}, null, 1); }

const DO = {pause, mic, heard, reply: () => listen('reply'), carry: () => play(S.i + 1), cancel: cancelListen, again: () => listen('question'), closeSrc,
  resume: () => { S.follow = true; play(S.i); }, en: () => set({en: !S.en}), follow: () => set({follow: true}), map: () => set({map: !S.map}), restart: () => jump(0), shelf: () => alert('Back to the shelf (not in this prototype)'),
  jump: i => { S.map = false; jump(+i); }, src: i => openSrc(+i)};
phone.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (!b) return; const [k, a] = b.dataset.do.split(':'); DO[k](a); });
const JUMPS = [['Start', 0], ['A line Ajji imagines', L.findIndex(l => l.type === 'dramatised')], ["Ajji's question in the middle", L.findIndex(l => l.ask)], ['One of her own remarks', L.findIndex(l => l.part === 'scene 3' && l.type === 'aside')], ['Closing question', L.findLastIndex(l => l.ask)]];
$('#jumps').innerHTML = JUMPS.map(([n, i]) => `<button data-i="${i}">${n}</button>`).join(''); $('#jumps').onclick = e => e.target.dataset.i && jump(+e.target.dataset.i);
let jm = 0; $('#jumpm').onclick = () => jump(JUMPS[jm = (jm + 1) % JUMPS.length][1]);
const cyc = d => { const k = Object.keys(NAMES); variant = k[(k.indexOf(variant) + d + k.length) % k.length]; history.replaceState(0, '', '?variant=' + variant); S.map = false; S.follow = true; render(); };
$('#prev').onclick = () => cyc(-1); $('#next').onclick = () => cyc(1);
addEventListener('keydown', e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === 'ArrowLeft') cyc(-1); if (e.key === 'ArrowRight') cyc(1); });
render();
