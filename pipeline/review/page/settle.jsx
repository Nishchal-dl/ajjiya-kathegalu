// Deciding on the lines that Prism doubts, and on every dramatised line, one scene at a time: each beside
// its passages, with the doubtful word marked, among the lines around it.
import { useState } from 'preact/hooks';
import { marked } from './parts.jsx';
import { LineForm, types, useReviewTime } from './script.jsx';

/** @typedef {import('../settle.js').SettleData} SettleData */
/** @typedef {import('../settle.js').SettleScene} Scene */
/** @typedef {import('../settle.js').SettleLine} Line */
/** @typedef {import('./main.jsx').ScreenProps<SettleData>} Props */
/** @typedef {{ data: SettleData, act: Props['act'], path: string, sentences: Map<string, SettleData['sentences'][number]> }} Shared */

const count = (/** @type {number} */ n, /** @type {string} */ what) => `${n} ${what}${n === 1 ? '' : 's'}`;
/** Lines a person has to see here, whether or not they have decided. @param {Line} line */
const isOurs = (line) => line.state === 'waiting' || line.state === 'settled';
const waitingIn = (/** @type {Scene[]} */ scenes) => scenes.flatMap((s) => s.lines).filter((l) => l.state === 'waiting').length;

/** Reasons that are often right, so that they need no typing. */
const reasons = {
  book: ['The page says the same in other words', 'It follows from what the page says', 'The doubtful word is right'],
  aside: ['Only her own opinion or talk', 'It says nothing about the book'],
  dramatised: ['Only sense or setting, and she says she imagines it'],
};

/** @param {Props} props */
export function Settle({ shown, act, tell }) {
  const { data, book, episode } = shown;
  const inAct = (/** @type {number} */ n) => data.scenes.filter((s) => s.act === n);
  const [number, setNumber] = useState(() => data.acts.findIndex((_, i) => waitingIn(inAct(i + 1))) + 1 || 1);
  useReviewTime(data.acts[number - 1].id, data.waiting > 0, data.time.total, tell);
  /** @type {Shared} */
  const shared = { data, act, path: `${book.name}/${episode}`, sentences: new Map(data.sentences.map((s) => [s.id, s])) };

  return (
    <>
      <nav class="acts" aria-label="Acts">
        {data.acts.map((a, i) => {
          const waiting = waitingIn(inAct(i + 1));
          return (
            <button key={a.id} aria-current={number === i + 1 ? 'true' : undefined} onClick={() => { setNumber(i + 1); scrollTo(0, 0); }}>
              <span>Act {i + 1}</span> <span class={waiting ? 'small' : 'done small'}>{waiting ? `${waiting} to decide` : 'Nothing waiting'}</span>
            </button>
          );
        })}
      </nav>
      <main class="choose script settle">
        <div class="left">
          {data.acts.map((a, i) => (
            <section key={a.id} class="act" aria-label={`Act ${i + 1}`} hidden={number !== i + 1}>
              <h2>Act {i + 1} {a.title && <span lang="kn">{a.title.kn}</span>}</h2>
              {inAct(i + 1).map((s) => <SceneView key={s.key} scene={s} shared={shared} />)}
            </section>
          ))}
        </div>
        <aside>
          <Left shared={shared} />
          <section>
            <h3>What to look for</h3>
            <p class="quiet">The checks doubt many true lines, only because she says a thing the way people say it at home. Read the passage. If the line is true, pass it as it is. If it isn't, rewrite or cut it.</p>
          </section>
          <Counts counts={data.counts} />
        </aside>
      </main>
    </>
  );
}

/** @param {{ shared: Shared }} props */
function Left({ shared: { data, path } }) {
  const { waiting, isChecked, unchecked, forClaude, hasContrast, commands } = data;
  return (
    <section class={waiting || !isChecked ? 'approve' : 'approve approved'} role="status">
      <h3>{waiting ? `${count(waiting, 'line')} to decide` : isChecked ? 'Every line is decided' : 'Nothing to decide until the next check'}</h3>
      {!isChecked && <p>{unchecked ? `${count(unchecked, 'line')} changed, or came just after a change` : 'Some scenes have changed'}. When you have finished here, run <code>{commands.score}</code></p>}
      {forClaude > 0 && <p>Claude has not compared {forClaude === waiting ? 'these' : count(forClaude, 'of these line')} with the page yet, and may save you work. Run <code>{commands.recheck}</code></p>}
      {hasContrast === false && <p class="warning">The opening may not contrast with the ending. Read both, and draft the opening again if they are too alike.</p>}
      {!waiting && isChecked && <p>Now read the script and approve its acts. What you settled here won't be asked again there.</p>}
      <p><a href={`#/script/${path}`}>Read the script</a></p>
    </section>
  );
}

/** @param {{ counts: SettleData['counts'] }} props */
const Counts = ({ counts: { checked, flagged, fixedByClaude, changedByPerson, passedByPerson } }) => (
  <section>
    <h3>So far</h3>
    <dl class="numbers">
      <dt>Flagged at first</dt><dd>{flagged} of {count(checked, 'line')}</dd>
      <dt>Fixed by Claude</dt><dd>{fixedByClaude}</dd>
      <dt>Rewritten or cut by you</dt><dd>{changedByPerson}</dd>
      <dt>Passed by you</dt><dd>{passedByPerson}</dd>
    </dl>
    <p class="quiet">Of the flagged lines. One can be in more than one of these.</p>
  </section>
);

/** @param {{ scene: Scene, shared: Shared }} props */
function SceneView({ scene, shared }) {
  const { key, label, place, action, lacks, failing, isTooMany, redraft, lines } = scene;
  const [isWhole, setWhole] = useState(false);
  const isScene = action !== null;
  const name = isScene ? `Scene ${label.split('.')[1]}` : `${label[0].toUpperCase()}${label.slice(1)}`;
  /** Open while there is anything to see to, so that a line just rewritten doesn't disappear. */
  const isBusy = lines.some((l) => l.state !== 'clear');
  const isOpen = isWhole || isBusy;
  return (
    <section class="script-part" aria-label={name}>
      <div class="part-head">
        <h3>{name}{isScene && <span class="quiet"> {action}{place && `. Where: ${place}`}</span>}</h3>
        {!isBusy && <button class="plain" onClick={() => setWhole(!isWhole)}>{isWhole ? 'Hide its lines' : `Show its ${count(lines.length, 'line')}`}</button>}
      </div>
      {isTooMany && (
        <div class="near warning">
          <p>{failing} of its {count(lines.length, 'line')} failed. That is a lot for one scene, so settling them one by one may not be worth it.</p>
          <p>Draft the scene again with <code>{redraft}</code>, or <a href={`#/plan/${shared.path}`}>change the plan</a>.</p>
        </div>
      )}
      {lacks.length > 0 && <p class="near warning">This scene may have no {lacks.join(' and no ')} that a listener could name. Read it, and rewrite it if so.</p>}
      {!isOpen && <p class="quiet">Nothing to decide.</p>}
      {isOpen && <ol class="lines">{lines.map((line, i) => (isOurs(line) ? <Decision key={line.id} line={line} number={i + 1} scene={scene} shared={shared} /> : <Quiet key={line.id} line={line} number={i + 1} />))}</ol>}
    </section>
  );
}

/** A line that needs nothing, there to be read with the others. @param {{ line: Line, number: number }} props */
const Quiet = ({ line, number }) => (
  <li id={line.id} class="line passing" aria-label={`Line ${number}`}>
    <span class="number">{number}</span>
    <p lang="kn">{line.kn}</p>
    {line.state === 'unchecked' && <p class="quiet">{line.by === 'person' ? 'Changed by you. To be checked again' : line.claude?.verdict === 'fix' ? 'Fixed by Claude. To be checked again' : 'To be checked again'}</p>}
  </li>
);

/** What the checks said, in words. @param {Line} line */
function doubtOf({ type, fails, doubtful, whole, weakest, own }) {
  const of = (/** @type {number | null} */ score) => `(${(score ?? 0).toFixed(2)})`;
  const words = doubtful.map((word, i) => <>{i > 0 && ', '}<strong lang="kn">{word}</strong></>);
  if (fails.includes('own')) return type === 'aside' ? `This may say something about the book or about history, not only what she thinks ${of(own)}.` : `This may hold more than an imagined detail of sense or setting ${of(own)}.`;
  if (fails.includes('word')) return <>{words} may not agree with the page {of(weakest)}.{fails.includes('whole') && ` Nor may the line as a whole ${of(whole)}.`}</>;
  if (fails.includes('whole')) return <>The page may not say all of this {of(whole)}. The weakest word is {words}.</>;
  return 'The check found nothing wrong. A person decides on every dramatised line.';
}

/** @param {{ line: Line, number: number, scene: Scene, shared: Shared }} props */
function Decision({ line, number, scene, shared }) {
  const { act, sentences } = shared;
  const [doing, setDoing] = useState(/** @type {'rewrite' | 'pass' | null} */ (null));
  const [reason, setReason] = useState('');
  const { id, kn, type, state, claude, pass, doubtful, print } = line;
  return (
    <li id={id} class={`line ${type} ${state === 'waiting' ? 'to-decide' : ''}`} aria-label={`Line ${number}`}>
      <span class="number">{number}</span>
      <div class="said">
        {doing === 'rewrite' ? (
          <LineForm part={scene} start={line} shared={shared} button="Save the new line" cancel={() => setDoing(null)} save={async (now) => { if (await act('edit', { line: id, ...now })) setDoing(null); }} />
        ) : (
          <>
            <p lang="kn">{marked(kn, doubtful)}</p>
            <p class="about"><span class={`kind ${type}`}>{types[type]}</span>{line.job === 'moment' && <span class="chip strong">The moment</span>}</p>
          </>
        )}
        <p class={state === 'waiting' ? 'doubt' : 'doubt soft'}>{doubtOf(line)}</p>
        {claude && (
          <p class="claude">
            <strong>{{ keep: 'Claude: it is right.', fix: 'Claude changed it.', unsure: 'Claude is not sure.' }[claude.verdict]}</strong> {claude.why}
            {claude.was && <> It was: <span lang="kn">{claude.was}</span></>}
          </p>
        )}
        {state === 'settled' && (
          <p class="about">{pass ? <><span class="done">Passed: {pass.reason}</span><button class="plain" onClick={() => act('unpass', { line: id })}>Take it back</button></> : <span class="done">In your own words</span>}</p>
        )}
        {state === 'waiting' && doing === null && (
          <p class="row">
            <button class="small-button" onClick={() => setDoing('pass')}>It is right</button>
            <button class="small-button other" onClick={() => setDoing('rewrite')}>Rewrite</button>
            <button class="small-button other" onClick={() => confirm(`Cut this line?\n\n${kn}`) && act('cut', { line: id })}>Cut</button>
          </p>
        )}
        {state === 'waiting' && doing === 'pass' && (
          <form class="pass" onSubmit={async (e) => { e.preventDefault(); if (await act('pass', { line: id, print, reason })) setDoing(null); }}>
            <p class="quiet">Why is it right? This is kept with the line.</p>
            <p class="chips">{reasons[type].map((r) => <button key={r} type="button" class="chip" aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>)}</p>
            <input required aria-label="Why it is right" value={reason} onInput={(e) => setReason(e.currentTarget.value)} />
            <p class="row"><button class="small-button">Pass the line</button><button type="button" class="plain" onClick={() => setDoing(null)}>Cancel</button></p>
          </form>
        )}
      </div>
      <ul class="passages">
        {doing !== 'rewrite' && line.sentences.map((s) => <li key={s}><span class="where">{sentences.has(s) ? `p. ${sentences.get(s)?.page}` : s}</span> <span lang="kn">{sentences.get(s)?.kn ?? 'No longer among the sentences of this episode.'}</span></li>)}
      </ul>
    </li>
  );
}
