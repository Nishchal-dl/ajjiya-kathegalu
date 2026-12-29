// Checking the failed claims of two versions without knowing which is which, and then picking a matching
// pair of clips.
import { useRef, useState } from 'preact/hooks';
import { onPages } from './parts.jsx';

/** @typedef {import('../compare.js').CompareData} Data */
/** @typedef {import('../compare.js').CheckData} CheckData */
/** @typedef {import('../compare.js').ClipsData} ClipsData */
/** @typedef {import('./main.jsx').ScreenProps<Data>} Props */

const inTime = (/** @type {number} */ s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** @param {Props} props */
export function Compare({ shown: { data, book, episode }, act }) {
  return data.phase === 'check' ? <Check data={data} act={act} /> : <Clips data={data} act={act} path={`${book.name}/${episode}`} />;
}

const verdicts = /** @type {const} */ ([
  ['supported', 'The book says this'],
  ['unsupported', "The book doesn't say this"],
  ['no-claim', 'It says nothing about her, her life or her times'],
]);

/** @param {{ data: CheckData, act: Props['act'] }} props */
function Check({ data: { items, left, sentences }, act }) {
  const [words, setWords] = useState('');
  const found = sentences.filter((s) => s.kn.normalize('NFC').includes(words.trim().normalize('NFC')));
  return (
    <main class="choose compare">
      <div class="left">
        <h2>Does the book say this?</h2>
        <p>Prism could not find these in the book's sentences. They come from two tellings of the same story, mixed, and you are not told which. Decide each from the sentences beside it.</p>
        <ol class="claims">
          {items.map((item) => (
            <li key={item.id} class={item.verdict ? '' : 'to-decide'}>
              {item.before.length > 0 && <p class="quiet before" lang="kn">{item.before.join(' ')}</p>}
              <p class="claim" lang="kn">{item.kn}</p>
              <p class="row pass" role="group" aria-label="Your decision">
                {verdicts.map(([verdict, label]) => <button key={verdict} class="chip" aria-pressed={item.verdict === verdict} onClick={() => act('decide', { item: item.id, print: item.print, verdict })}>{label}</button>)}
              </p>
            </li>
          ))}
        </ol>
        <section class={left ? 'approve' : 'approve approved'} role="status">
          <h3>{left ? `${left} to decide` : 'Every claim is decided'}</h3>
          <p>When you finish, the page says which telling is which, so you can't change a decision after that.</p>
          <button class="button" disabled={left > 0} onClick={() => act('finish', {})}>Finish the check</button>
        </section>
      </div>
      <aside class="source">
        <h3>The book's sentences</h3>
        <p class="quiet">Where they say "I", it is the woman whose book this is.</p>
        <label>Show only sentences with<input lang="kn" value={words} onInput={(e) => setWords(e.currentTarget.value)} /></label>
        <ol>{found.map((s, i) => <li key={i}><span lang="kn">{s.kn}</span> <span class="quiet">{onPages([s.page])}</span></li>)}</ol>
        {!found.length && <p class="quiet">None has that.</p>}
      </aside>
    </main>
  );
}

const names = { harness: 'Harness version', plain: 'Plain version' };

/** @param {{ data: ClipsData, act: Props['act'], path: string }} props */
function Clips({ data: { versions, command }, act, path }) {
  const isDone = versions.every((v) => v.clip);
  return (
    <main class="compare clips">
      <h2>Pick a matching pair of clips</h2>
      <p>Choose about a minute of each, where both tell the same part of the story. {isDone ? <>Both are picked. Now run <code>{command}</code></> : 'The results document will show their words and link to their sound.'}</p>
      <div class="side-by-side">{versions.map((v) => <Pick key={v.version} {...v} act={act} path={path} />)}</div>
    </main>
  );
}

/** @param {ClipsData['versions'][number] & { act: Props['act'], path: string }} props */
function Pick({ version, lines, clip, act, path }) {
  const [from, setFrom] = useState(clip?.from ?? 0);
  const [to, setTo] = useState(clip?.to ?? 0);
  const [half, setHalf] = useState(/** @type {'main' | 'ending'} */ ('main'));
  const audio = useRef(/** @type {HTMLAudioElement | null} */ (null));
  const start = useRef(0);
  const isSaved = clip !== null && clip.from === from && clip.to === to;
  const seconds = from && to >= from ? Math.round(lines[to - 1].end - lines[from - 1].start) : 0;

  /** @param {typeof lines[number]} line */
  function play(line) {
    if (!audio.current) return;
    start.current = line.start;
    if (line.half !== half) return setHalf(line.half);
    audio.current.currentTime = line.start;
    audio.current.play();
  }
  function loaded() {
    if (!audio.current || !start.current) return;
    audio.current.currentTime = start.current;
    audio.current.play();
  }
  return (
    <section aria-label={names[version]}>
      <h3>{names[version]}</h3>
      <audio ref={audio} controls preload="metadata" src={`/files/compare/${path}/${version === 'plain' ? 'plain' : half}.mp3`} onLoadedMetadata={loaded} />
      <p class="row" role="status">
        {from && to >= from ? <span>Lines {from} to {to}, {seconds} seconds</span> : <span class="quiet">Pick a first and a last line</span>}
        {isSaved ? <span class="done">Picked</span> : <button class="small-button" disabled={!(from && to >= from)} onClick={() => act('clip', { version, from, to })}>Pick this clip</button>}
      </p>
      <ol class="telling">
        {lines.map((line, i) => (
          <li key={i} class={from && i + 1 >= from && i + 1 <= to ? 'in-clip' : ''}>
            <button class="plain time" aria-label={`Play line ${i + 1}`} onClick={() => play(line)}>{inTime(line.start)}</button>
            <div>
              <p lang="kn">{line.kn}</p>
              {version === 'plain' && line.en !== null ? <Caption key={line.en} line={i + 1} en={line.en} act={act} /> : line.en && <p class="quiet">{line.en}</p>}
            </div>
            <span class="ends">
              <button class="plain" aria-pressed={from === i + 1} onClick={() => setFrom(i + 1)}>First</button>
              <button class="plain" aria-pressed={to === i + 1} onClick={() => setTo(i + 1)}>Last</button>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** @param {{ line: number, en: string, act: Props['act'] }} props */
function Caption({ line, en, act }) {
  const [draft, setDraft] = useState(en);
  return (
    <form class="row" onSubmit={(e) => { e.preventDefault(); act('caption', { line, en: draft }); }}>
      <input aria-label={`Caption of line ${line}`} value={draft} onInput={(e) => setDraft(e.currentTarget.value)} />
      {draft.trim() !== en && <button class="small-button">Save</button>}
    </form>
  );
}
