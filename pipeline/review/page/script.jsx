// Reading an episode's script one act at a time: each line beside its passages, with what the program
// found. Every change is saved at once, and changes the approval of that line only.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Approve } from './parts.jsx';

/** @typedef {import('../script.js').ScriptData} ScriptData */
/** @typedef {import('../script.js').ShownPart} Part */
/** @typedef {import('../script.js').ShownLine} Line */
/** @typedef {import('./main.jsx').ScreenProps<ScriptData>} Props */
/** @typedef {import('../../script.js').Notice} Notice */
/** @typedef {import('../../script.js').Job} Job */
/** @typedef {{ kn: string, type: Line['type'], sentences: string[], job: Job | null }} Draft */
/** @typedef {{ data: ScriptData, act: Props['act'], sentences: Map<string, ScriptData['sentences'][number]>, mark: (form: string, isOpen: boolean) => void }} Shared */

const acts = ['What she wants', 'It gets harder', 'Builds to the moment', 'What the moment changed'];
/** @type {Record<Line['type'], string>} */
const types = { book: 'Book line', dramatised: 'Dramatised line', aside: 'Aside' };
/** @type {Record<Job, string>} */
const jobs = {
  translated: 'Says the book is a translation',
  heavy: 'Says this part is heavy',
  'act-1': 'Her question that ends act 1',
  'before-moment': 'Her question before the moment',
  moment: 'The moment',
  closing: 'The closing question',
  'book-stops': 'Says where the book stops',
};
/** @type {Record<Job, Line['type']>} */
const typeOfJob = { translated: 'aside', heavy: 'aside', 'act-1': 'aside', 'before-moment': 'aside', moment: 'book', closing: 'aside', 'book-stops': 'aside' };
const count = (/** @type {number} */ n, /** @type {string} */ what) => `${n} ${what}${n === 1 ? '' : 's'}`;
const percent = (/** @type {number} */ share) => `${Math.round(share * 100)}%`;
const minutes = (/** @type {number} */ seconds) => (seconds < 60 ? 'Under a minute' : count(Math.round(seconds / 60), 'minute'));

/** The act's lines, and which of them a person still has to look at. @param {ScriptData} data @param {number} number */
function actIn(data, number) {
  const parts = data.parts.filter((p) => p.act === number);
  const lines = parts.flatMap((p) => p.lines);
  const flagged = new Set(data.notices.flatMap((n) => (n.line && (n.level === 'fault' || (n.level === 'decide' && !n.accepted)) ? [n.line] : [])));
  /** Once part of it is approved, only what is not needs reading. */
  const isPartly = lines.some((l) => l.state === 'approved');
  const isWaiting = (/** @type {Line} */ line) => flagged.has(line.id) || (isPartly && line.state !== 'approved');
  return { parts, lines, flagged: lines.filter((l) => flagged.has(l.id)).length, isPartly, isWaiting, waiting: lines.filter(isWaiting) };
}

/** @param {Props} props */
export function Script({ shown, act, tell }) {
  const { data, approvals } = shown;
  const [number, setNumber] = useState(() => {
    const first = data.acts.findIndex((a) => approvals[`act:${a.id}`].state !== 'approved');
    return first < 0 ? 1 : first + 1;
  });
  /** Lines whose form is open. */
  const [unsaved, setUnsaved] = useState(/** @type {string[]} */ ([]));
  const id = data.acts[number - 1].id;
  const isApproved = data.acts.every((a) => approvals[`act:${a.id}`].state === 'approved');
  const time = useReviewTime(id, !isApproved, data.time.total, tell);
  /** @type {Shared} */
  const shared = {
    data,
    act,
    sentences: new Map(data.sentences.map((s) => [s.id, s])),
    mark: (form, isOpen) => setUnsaved((all) => (all.includes(form) === isOpen ? all : isOpen ? [...all, form] : all.filter((f) => f !== form))),
  };
  const here = actIn(data, number);
  const waiting = unsaved.filter((form) => here.parts.some((p) => form === `add:${p.key}` || p.lines.some((l) => l.id === form)));
  const approval = approvals[`act:${id}`];

  return (
    <>
      <nav class="acts" aria-label="Acts">
        {data.acts.map((a, i) => {
          const { flagged, waiting, isPartly } = actIn(data, i + 1);
          const state = approvals[`act:${a.id}`].state === 'approved' ? 'Approved' : isPartly ? `${count(waiting.length, 'line')} to look at` : flagged ? `${flagged} flagged` : 'To read';
          return (
            <button key={a.id} aria-current={number === i + 1 ? 'true' : undefined} onClick={() => { setNumber(i + 1); scrollTo(0, 0); }}>
              <span>Act {i + 1}</span> <span class={state === 'Approved' ? 'done small' : 'small'}>{state}</span>
            </button>
          );
        })}
      </nav>
      <main class="choose script">
        <div class="left">
          {data.acts.map((a, i) => <Act key={a.id} number={i + 1} isShown={number === i + 1} shared={shared} />)}
        </div>
        <aside>
          <h2>Act {number}</h2>
          <Approve
            approval={{ ...approval, problems: [...new Set(approval.problems)] }}
            unsaved={waiting.length > 0}
            title={`Approve act ${number}`}
            ready={here.isPartly ? `You approved ${here.lines.length - here.waiting.length} of its ${here.lines.length} lines before. ${here.waiting.length ? `Read the ${count(here.waiting.length, 'line')} marked "Look again", then approve.` : 'Only the order has changed, or a line was taken out.'}` : 'Approving says that you have read every line, and that each book line is true to the passage beside it.'}
            button={`Approve act ${number}`}
            done={`Act ${number} approved`}
            after="Changing a line cancels the approval of that line only."
            approve={async () => { await time.send(); await act('approve', { what: `act:${id}`, print: approval.print }); }}
          />
          <Flagged data={data} number={number} />
          <Numbers data={data} number={number} seconds={time.seconds} isApproved={isApproved} />
          <WordList data={data} act={act} />
        </aside>
      </main>
    </>
  );
}

/** No sign of the person for this long, and the time stops. */
const AWAY = 120_000;
const SEND_EVERY = 20;

/**
 * Counts the seconds in which the page is in front and the person is there. See `review-time.js`.
 * @param {string} act @param {boolean} isRunning @param {number} before @param {Props['tell']} tell
 */
function useReviewTime(act, isRunning, before, tell) {
  const [start] = useState(before);
  const [counted, setCounted] = useState(0);
  const now = useRef({ act, isRunning });
  const unsent = useRef({ act, seconds: 0 });
  now.current = { act, isRunning };
  const send = async () => {
    const { act, seconds } = unsent.current;
    unsent.current = { act: now.current.act, seconds: 0 };
    if (seconds) await tell('time', { act, seconds });
  };
  useEffect(() => {
    let seen = Date.now();
    const there = () => void (seen = Date.now());
    const signs = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'scroll', 'touchstart'];
    for (const sign of signs) addEventListener(sign, there, { passive: true });
    const tick = setInterval(() => {
      if (!now.current.isRunning || document.hidden || Date.now() - seen > AWAY) return;
      if (unsent.current.act !== now.current.act) send();
      unsent.current.seconds++;
      setCounted((n) => n + 1);
      if (unsent.current.seconds >= SEND_EVERY) send();
    }, 1000);
    const hides = () => document.hidden && send();
    document.addEventListener('visibilitychange', hides);
    addEventListener('pagehide', send);
    return () => {
      send();
      clearInterval(tick);
      for (const sign of signs) removeEventListener(sign, there);
      document.removeEventListener('visibilitychange', hides);
      removeEventListener('pagehide', send);
    };
  }, []);
  return { seconds: start + counted, send };
}

/** @param {{ number: number, isShown: boolean, shared: Shared }} props Hidden, so that words being typed in it are not lost. */
function Act({ number, isShown, shared }) {
  const { data } = shared;
  const { parts, lines, waiting, isWaiting, isPartly } = actIn(data, number);
  const [isShort, setShort] = useState(false);
  const only = isShort && waiting.length > 0;
  const numbers = new Map(lines.map((l, i) => [l.id, i + 1]));
  const { title } = data.acts[number - 1];
  return (
    <section class="act" aria-label={`Act ${number}`} hidden={!isShown}>
      <h2>Act {number}: {acts[number - 1]} {title && <span lang="kn">{title.kn}</span>}</h2>
      {waiting.length > 0 && (
        <div class="views">
          <button aria-pressed={!only} onClick={() => setShort(false)}>All {count(lines.length, 'line')}</button>
          <button aria-pressed={only} onClick={() => setShort(true)}>Only the {waiting.length} to look at</button>
        </div>
      )}
      {parts.map((p) => (!only || p.lines.some(isWaiting)) && <ScriptPart key={p.key} part={p} isWaiting={isWaiting} isPartly={isPartly && waiting.length > 0} only={only} numbers={numbers} shared={shared} />)}
    </section>
  );
}

/** @param {{ part: Part, isWaiting: (line: Line) => boolean, isPartly: boolean, only: boolean, numbers: Map<string, number>, shared: Shared }} props */
function ScriptPart({ part, isWaiting, isPartly, only, numbers, shared }) {
  const { data, act, mark } = shared;
  const { key, label, place, action, isAdult, isOutdated, isWritten } = part;
  const isScene = action !== null;
  const [adding, setAdding] = useState(/** @type {{ after: string | null } | null} */ (null));
  const add = (/** @type {{ after: string | null } | null} */ where) => {
    setAdding(where);
    mark(`add:${key}`, where !== null);
  };
  const name = isScene ? `Scene ${label.split('.')[1]}` : /** @type {Record<string, string>} */ ({ opening: 'Opening', closing: 'Closing', ending: part.jobs.includes('book-stops') ? 'Farewell' : 'Teaser' })[key];
  const faults = data.notices.filter((n) => n.part === key && !n.line);
  const form = adding && (
    <LineForm
      part={part}
      start={{ kn: '', type: 'aside', sentences: [], job: null }}
      shared={shared}
      button="Add the line"
      cancel={() => add(null)}
      save={async (line) => { if (await act('add', { part: key, after: adding.after, ...line })) add(null); }}
    />
  );
  return (
    <section class="script-part" aria-label={name}>
      <div class="part-head">
        <h3>{name}{isScene && <span class="quiet"> {action}{place && `. Where: ${place}`}</span>}</h3>
        {isScene && data.isMarked && (
          <label class="check"><input type="checkbox" checked={isAdult} onChange={() => act('adult', { part: key, isAdult: !isAdult })} />Adult content</label>
        )}
      </div>
      {isOutdated && (
        <p class="near">The plan has changed since this was written. Draft it again with <code>--only {label}</code>, or <button class="plain" onClick={() => act('keep', { part: key })}>keep it as it is</button>.</p>
      )}
      {!isWritten && <p class="near">Not written yet.</p>}
      {faults.map((n) => <p key={n.text} class="near warning">{n.text}</p>)}
      <ol class="lines">
        {isWritten && !only && !part.lines.length && !adding && <li class="empty"><button class="plain" onClick={() => add({ after: null })}>Add a line</button></li>}
        {adding?.after === null && <li>{form}</li>}
        {part.lines.map((line) => (!only || isWaiting(line)) && (
          <LineRow key={line.id} line={line} number={numbers.get(line.id) ?? 0} part={part} isAgain={isWaiting(line)} isPartly={isPartly} shared={shared} add={() => add({ after: line.id })}>
            {adding?.after === line.id && form}
          </LineRow>
        ))}
      </ol>
    </section>
  );
}

/** @param {{ line: Line, number: number, part: Part, isAgain: boolean, isPartly: boolean, shared: Shared, add: () => void, children?: import('preact').ComponentChildren }} props */
function LineRow({ line, number, part, isAgain, isPartly, shared, add, children }) {
  const { data, act, sentences, mark } = shared;
  const [isOpen, setOpen] = useState(false);
  const [corrected, setCorrected] = useState(/** @type {{ say: string, not: string } | null} */ (null));
  const notices = data.notices.filter((n) => n.line === line.id);
  const open = (/** @type {boolean} */ to) => {
    setOpen(to);
    mark(line.id, to);
  };
  const siblings = data.parts.filter((p) => p.act === part.act).flatMap((p) => p.lines);
  const isReworded = line.drafted !== null && line.drafted !== line.kn;
  return (
    <li id={line.id} class={`line ${line.type} ${line.job === 'moment' ? 'has-moment' : ''}`} aria-label={`Line ${number}`}>
      <span class="number">{number}</span>
      <div class="said">
        {isOpen ? (
          <LineForm
            part={part}
            start={line}
            shared={shared}
            button="Save the line"
            cancel={() => open(false)}
            save={async (now) => {
              if (!(await act('edit', { line: line.id, ...now }))) return;
              const correction = correctionIn(line.kn, now.kn);
              // Putting right what the program flagged is no matter of taste.
              setCorrected(correction && !notices.some((n) => n.level === 'decide' && n.words?.includes(correction.not)) ? correction : null);
              open(false);
            }}
          />
        ) : (
          <>
            <p lang="kn">{marked(line.kn, notices.filter((n) => !n.accepted).flatMap((n) => n.words ?? []))}</p>
            <p class="about">
              <span class={`kind ${line.type}`}>{types[line.type]}</span>
              {line.job && <span class="chip strong">{jobs[line.job]}</span>}
              {isReworded && <span class="quiet" title={line.drafted ?? ''}>Reworded</span>}
              {line.drafted === null && <span class="quiet">Added</span>}
              {line.state === 'approved' ? isPartly && <span class="approved-line">Approved</span> : isAgain && line.state === 'changed' ? <span class="chip warn">Look again</span> : isAgain && !notices.some((n) => n.level !== 'note' && !n.accepted) && <span class="chip warn">Not read yet</span>}
              {line.outdated.length > 0 && <span class="chip">Out of date: {line.outdated.join(', ')}</span>}
              <span class="tools-row">
                <button class="plain" onClick={() => open(true)}>Edit</button>
                <button class="plain" onClick={add}>Add after</button>
                <button class="plain" aria-label="Move earlier" title="Move earlier" disabled={siblings[0]?.id === line.id} onClick={() => act('move', { line: line.id, by: -1 })}>↑</button>
                <button class="plain" aria-label="Move later" title="Move later" disabled={siblings.at(-1)?.id === line.id} onClick={() => act('move', { line: line.id, by: 1 })}>↓</button>
                <button class="plain" onClick={() => confirm(`Delete this line?\n\n${line.kn}`) && act('remove', { line: line.id })}>Delete</button>
              </span>
            </p>
          </>
        )}
        {notices.length > 0 && (
          <ul class="flags">
            {notices.map((n) => (
              <li key={n.key ?? n.text + n.words} class={n.level === 'note' || n.accepted ? 'soft' : n.level}>
                <span>{n.words && <><strong lang="kn">{n.words}</strong> </>}{n.text}</span>
                {n.key && <button class="plain" onClick={() => act('accept', { key: n.key, accepted: !n.accepted })}>{n.accepted ? 'Accepted. Undo' : 'It is right as it is'}</button>}
              </li>
            ))}
          </ul>
        )}
        {corrected && (
          <div class="near">
            <p>You changed <span lang="kn">{corrected.not}</span> to <span lang="kn">{corrected.say}</span>. Should she always say it so?</p>
            <WordForm start={corrected} act={act} done={() => setCorrected(null)} />
            <button class="plain" onClick={() => setCorrected(null)}>No, only here</button>
          </div>
        )}
      </div>
      <ul class="passages">
        {!isOpen && line.sentences.map((id) => {
          const sentence = sentences.get(id);
          return <li key={id}><span class="where">{sentence ? `p. ${sentence.page}` : id}</span> <span lang="kn">{sentence?.kn ?? 'No longer among the sentences of this episode.'}</span></li>;
        })}
      </ul>
      {children && <div class="added">{children}</div>}
    </li>
  );
}

/** The few words that were changed for others, if that is all that was changed. @param {string} before @param {string} after */
function correctionIn(before, after) {
  const words = (/** @type {string} */ kn) => kn.split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}\u200C\u200D]+$/gu, '')).filter(Boolean);
  const [old, now] = [words(before), words(after)];
  while (old.length && now.length && old[0] === now[0]) [old.shift(), now.shift()];
  while (old.length && now.length && old.at(-1) === now.at(-1)) [old.pop(), now.pop()];
  return old.length && now.length && old.length <= 2 && now.length <= 2 ? { not: old.join(' '), say: now.join(' ') } : null;
}

/** Marks what the program found. It ignores joining marks and punctuation between words. @param {string} kn @param {string[]} found */
function marked(kn, found) {
  if (!found.length) return kn;
  const patterns = found.map((words) => words.split(' ').map((word) => [...word].map((c) => `${c}[\\u200B-\\u200D]*`).join('')).join('[^\\p{L}\\p{M}\\p{N}]+'));
  return kn.split(new RegExp(`(${patterns.join('|')})`, 'u')).map((piece, i) => (i % 2 ? <mark key={i}>{piece}</mark> : piece));
}

/** @param {{ part: Part, start: Draft, shared: Shared, button: string, cancel: () => void, save: (line: Draft) => Promise<void> }} props */
function LineForm({ part, start, shared: { data, sentences }, button, cancel, save }) {
  const [draft, setDraft] = useState(/** @type {Draft} */ ({ kn: start.kn, type: start.type, sentences: start.sentences, job: start.job }));
  const [isWide, setWide] = useState(!part.sentences.length);
  const [search, setSearch] = useState('');
  const box = useRef(/** @type {HTMLTextAreaElement | null} */ (null));
  useEffect(() => box.current?.focus(), []);
  const change = (/** @type {Partial<Draft>} */ some) => setDraft({ ...draft, ...some });
  const possible = [...new Set([...part.jobs, ...(draft.job ? [draft.job] : [])])].filter((job) => typeOfJob[job] === draft.type);
  const wanted = search.trim();
  const page = /^p(?:age|\.)?\s*(\d+)$/i.exec(wanted)?.[1];
  const near = new Set([...part.sentences, ...start.sentences]);
  const offered = data.sentences.filter((s) => (isWide ? draft.sentences.includes(s.id) || !wanted || (page ? s.page === Number(page) : s.kn.includes(wanted)) : near.has(s.id) || draft.sentences.includes(s.id)));
  return (
    <form class="line-form" onSubmit={(e) => { e.preventDefault(); save(draft); }}>
      <textarea ref={box} lang="kn" required aria-label="What she says" value={draft.kn} onInput={(e) => change({ kn: e.currentTarget.value })} />
      <fieldset class="types">
        <legend class="hidden">Kind of line</legend>
        {/** @type {Line['type'][]} */ (Object.keys(types)).map((type) => (
          <label key={type} class="check"><input type="radio" name={`type-${part.key}-${start.kn}`} checked={draft.type === type} onChange={() => change({ type, job: draft.job && typeOfJob[draft.job] === type ? draft.job : null })} />{types[type]}</label>
        ))}
        {possible.length > 0 && (
          <label class="check">What it does
            <select value={draft.job ?? ''} onChange={(e) => change({ job: /** @type {Job} */ (e.currentTarget.value) || null })}>
              <option value="">Nothing special</option>
              {possible.map((job) => <option key={job} value={job}>{jobs[job]}</option>)}
            </select>
          </label>
        )}
      </fieldset>
      {draft.type === 'book' && (
        <fieldset class="cited">
          <legend>The sentences that support all of it</legend>
          {isWide && <input type="search" aria-label="Search the episode's sentences" placeholder="Search, or p 45 for a page" value={search} onInput={(e) => setSearch(e.currentTarget.value)} />}
          <div class="offered">
            {offered.map((s) => (
              <label key={s.id} class="check">
                <input type="checkbox" checked={draft.sentences.includes(s.id)} onChange={() => change({ sentences: draft.sentences.includes(s.id) ? draft.sentences.filter((x) => x !== s.id) : [...draft.sentences, s.id] })} />
                <span><span class="where">p. {s.page}</span> <span lang="kn">{sentences.get(s.id)?.kn}</span></span>
              </label>
            ))}
            {!offered.length && <p class="quiet">Nothing matches.</p>}
          </div>
          {part.sentences.length > 0 && <button type="button" class="plain" onClick={() => setWide(!isWide)}>{isWide ? 'Only those of this scene' : 'Look in the whole episode'}</button>}
        </fieldset>
      )}
      <p class="row"><button class="small-button">{button}</button><button type="button" class="plain" onClick={cancel}>Cancel</button></p>
    </form>
  );
}

/** Lines a person must decide on in this act. @param {{ data: ScriptData, number: number }} props */
function Flagged({ data, number }) {
  const { lines, waiting } = actIn(data, number);
  if (!waiting.length) return null;
  return (
    <section>
      <h3>Lines to look at</h3>
      <p class="jumps">
        {waiting.map((line) => (
          <button key={line.id} class="plain" onClick={() => document.getElementById(line.id)?.scrollIntoView({ block: 'center' })}>{lines.indexOf(line) + 1}</button>
        ))}
      </p>
    </section>
  );
}

/** @param {{ data: ScriptData, number: number, seconds: number, isApproved: boolean }} props */
function Numbers({ data: { asides, edits, target }, seconds, isApproved }) {
  const share = edits.lines ? edits.reworded / edits.lines : 0;
  return (
    <section>
      <h3>The whole script</h3>
      <dl class="numbers">
        <dt>Your time</dt><dd>{minutes(seconds)}{isApproved && ', and every act is approved'}</dd>
        <dt>Reworded</dt><dd>{edits.reworded} of {count(edits.lines, 'line')}{edits.reworded > 0 && ` (${percent(share)})`}{edits.added > 0 && `, ${edits.added} added`}{edits.removed > 0 && `, ${edits.removed} taken out`}</dd>
        <dt>Length</dt><dd>{edits.letters.toLocaleString('en-IN')} letters. About {target.letters.toLocaleString('en-IN')} in {target.lines} lines is the target</dd>
        <dt>Asides</dt><dd class={asides.share > asides.most ? 'warning' : ''}>{percent(asides.share)} of the scenes. About {percent(asides.aim)} is the most</dd>
      </dl>
      <p class="quiet">Time counts only while this page is in front and you are using it. It stops two minutes after you last move, scroll or type.</p>
    </section>
  );
}

/** @param {{ data: ScriptData, act: Props['act'] }} props */
function WordList({ data: { words }, act }) {
  const [again, setAgain] = useState(0);
  return (
    <section>
      <details>
        <summary>Word list ({words.length})</summary>
        <p class="quiet">Her everyday words, for every book. Claude is given them each time it writes.</p>
        <ul class="word-list">{words.map((w) => <li key={w.not}><span lang="kn">{w.say}</span> <span class="quiet">not <span lang="kn">{w.not}</span>, {w.en}</span></li>)}</ul>
        <WordForm key={again} start={{ say: '', not: '' }} act={act} done={() => setAgain(again + 1)} />
      </details>
    </section>
  );
}

/** @param {{ start: { say: string, not: string }, act: Props['act'], done: () => void }} props */
function WordForm({ start, act, done }) {
  const [word, setWord] = useState({ ...start, en: '' });
  const field = (/** @type {'say' | 'not' | 'en'} */ name) => ({ required: true, value: word[name], onInput: (/** @type {{ currentTarget: HTMLInputElement }} */ e) => setWord({ ...word, [name]: e.currentTarget.value }) });
  return (
    <form class="word-form" onSubmit={async (e) => { e.preventDefault(); if (await act('word', word)) done(); }}>
      <label>Say<input lang="kn" {...field('say')} /></label>
      <label>Not<input lang="kn" {...field('not')} /></label>
      <label>In English<input {...field('en')} /></label>
      <button class="small-button">Add to the word list</button>
    </form>
  );
}
