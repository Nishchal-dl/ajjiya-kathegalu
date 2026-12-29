// The second review, once the wording is final: passages against the original of their page, the reading
// pages, captions, and emotion tags. One place says what is left, in the order that saves the most time.
import { useState } from 'preact/hooks';
import { types } from './script.jsx';

/** @typedef {import('../second-review.js').SecondReviewData} Data */
/** @typedef {import('../second-review.js').ShownPassage} Passage */
/** @typedef {import('../second-review.js').ShownPage} ReadingPage */
/** @typedef {import('../second-review.js').ShownLine} Line */
/** @typedef {import('./main.jsx').ScreenProps<Data>} Props */
/** @typedef {Data['steps'][number]['key']} Key */
/** @typedef {{ data: Data, act: Props['act'], path: string, approve: (what: string) => Promise<boolean> }} Shared */

const count = (/** @type {number} */ n, /** @type {string} */ what) => `${n} ${what}${n === 1 ? '' : 's'}`;
/** @type {Record<Key, string>} */
const names = { passages: 'Passages', pages: 'Reading pages', captions: 'Captions', tags: 'Emotion tags' };

/** @param {Props} props */
export function SecondReview({ shown, act }) {
  const { data, approvals, book, episode } = shown;
  const [key, setKey] = useState(/** @type {Key} */ ((data.steps.find((s) => !s.isDone) ?? data.steps[0]).key));
  /** @type {Shared} */
  const shared = { data, act, path: `${book.name}/${episode}`, approve: (what) => act('approve', { what, print: approvals[what].print }) };
  const View = { passages: Passages, pages: Pages, captions: Captions, tags: Tags }[key];
  return (
    <>
      <nav class="acts" aria-label="Parts of the second review">
        {data.steps.map((s) => (
          <button key={s.key} aria-current={key === s.key ? 'true' : undefined} onClick={() => { setKey(s.key); scrollTo(0, 0); }}>
            <span>{names[s.key]}</span> <span class={s.isDone ? 'done small' : 'small'}>{s.isDone ? 'Approved' : s.person ? `${s.person} to approve` : 'Not ready yet'}</span>
          </button>
        ))}
      </nav>
      <main class="choose script second">
        <div class="left"><View key={key} shared={shared} /></div>
        <aside>
          <WhatIsLeft data={data} path={shared.path} open={setKey} />
        </aside>
      </main>
    </>
  );
}

/** @param {{ data: Data, path: string, open: (key: Key) => void }} props */
function WhatIsLeft({ data: { steps, isComplete, firstReview, commands, tags }, path, open }) {
  const isReady = isComplete && firstReview.isComplete;
  return (
    <>
      {!firstReview.isComplete && (
        <section class="approve">
          <h3>Some lines went back to the first review</h3>
          <p>A correction changed what the page says, or a line was changed. Finish here what you can, then run these and approve those lines again:</p>
          <ol class="commands">{firstReview.commands.map((c) => <li key={c}><code>{c}</code></li>)}</ol>
          <p><a href={`#/script/${path}`}>Read the script</a></p>
        </section>
      )}
      <section class={isReady ? 'approve approved' : 'approve'} role="status">
        <h3>{isReady ? 'The second review is complete' : 'What is left, in the best order'}</h3>
        {isReady ? (
          <p>Record the episode with <code>{commands.record}</code></p>
        ) : (
          <ol class="left-to-do">
            {steps.map((s) => (
              <li key={s.key}>
                <button class="plain" onClick={() => open(s.key)}>{names[s.key]}</button>{' '}
                <span class={s.isDone ? 'done' : ''}>{s.isDone ? 'approved' : [s.person ? `${s.person} to approve` : '', s.first ? 'a command to run first' : ''].filter(Boolean).join(', ')}</span>
              </li>
            ))}
          </ol>
        )}
        {tags.tooMany > 0 && <p class="warning">Too many lines have a tag. Take {tags.tooMany} away.</p>}
      </section>
    </>
  );
}

/** What Claude must do first, or has not finished. @param {{ work: Data['commands']['passages'], what: string }} props */
const ForClaude = ({ work, what }) =>
  work && (
    <div class="near">
      <p>{what}</p>
      {!work.isPrepared ? <p>Run <code>{work.prepare}</code></p> : work.isAnswered ? <p>Claude has answered. Run <code>{work.load}</code></p> : <p>Ask Claude Code to write <code>{work.answer}</code>, then run <code>{work.load}</code></p>}
    </div>
  );

/** The original of a page: its image, or the page of the PDF. @param {{ original: Passage['original'], page: number, path: string }} props */
function Original({ original: { hasPicture, isHere, pdfPage, scan }, page, path }) {
  if (!hasPicture) return <p class="near">This book came as text, without pictures of its pages, so there is nothing here to compare with. If you have the printed book, look at page {page}.</p>;
  if (!isHere) return <p class="near warning">The original of page {page} is not on this laptop. Put its file back in the book's source folder.</p>;
  const address = `/files/second-review/${path}/original/${scan}`;
  const label = `The original of page ${page}`;
  // A frame stays on the page it was opened at, so each page has a frame of its own.
  return pdfPage ? <iframe key={scan} class="original" title={label} src={`${address}#page=${pdfPage}&view=FitH`} /> : <a href={address} target="_blank" rel="noreferrer"><img class="original" alt={label} src={address} /></a>;
}

/** A person puts a sentence right. @param {{ id: string, kn: string, start: string, change: 'spelling' | 'meaning' | null, isCited: boolean, shared: Shared, close: () => void }} props */
function Correct({ id, kn, start, change: suggested, isCited, shared, close }) {
  const [now, setNow] = useState(start);
  const [change, setChange] = useState(suggested);
  return (
    <form class="line-form" onSubmit={async (e) => { e.preventDefault(); if (await shared.act('correct', { sentence: id, was: kn, now, change })) close(); }}>
      <label>Exactly as it is printed<textarea lang="kn" required value={now} onInput={(e) => setNow(e.currentTarget.value)} /></label>
      <fieldset>
        <label class="check"><input type="radio" name={`change-${id}`} required checked={change === 'spelling'} onChange={() => setChange('spelling')} /> Only the spelling changes. {isCited && 'Its lines stay approved.'}</label>
        <label class="check"><input type="radio" name={`change-${id}`} required checked={change === 'meaning'} onChange={() => setChange('meaning')} /> It now says something else. {isCited && 'Its lines go back to be checked.'}</label>
      </fieldset>
      <p class="row"><button class="small-button">Correct the page</button><button type="button" class="plain" onClick={close}>Cancel</button></p>
    </form>
  );
}

/** @param {{ shared: Shared }} props */
function Passages({ shared }) {
  const { data, approve, path } = shared;
  const [isAll, setAll] = useState(false);
  const doubtful = data.passages.filter((p) => !p.isApproved && p.isDoubtful);
  const others = data.passages.filter((p) => !doubtful.includes(p));
  const withoutPicture = data.passages.filter((p) => !p.original.hasPicture).length;
  return (
    <>
      <section aria-label="Passages">
        <h2>Is this what the page says?</h2>
        <p class="quiet">Listeners who tap a line see these sentences of the book.</p>
        <ForClaude work={data.commands.passages} what={`Claude has still to compare ${count(data.passages.filter((p) => p.isUncompared && !p.isApproved).length, 'sentence')} with the page.`} />
        {doubtful.map((p) => <Difference key={p.id} passage={p} shared={shared} />)}
      </section>
      <section aria-label="Passages without a difference">
        {data.matching > 0 && (
          <div class="approve">
            <h3>{withoutPicture ? `${count(data.matching, 'sentence')} to confirm` : `${count(data.matching, 'sentence')} the same as the page`}</h3>
            <p>{withoutPicture ? 'This book came as text, without pictures of its pages, so nothing was compared. Confirm that the text can be trusted, from the printed book if you have it.' : 'Claude compared them letter by letter and found no difference. Look at a few yourself, then approve them together.'}</p>
            <button class="button" onClick={() => approve('passages')}>Approve {data.matching === 1 ? 'it' : `all ${data.matching}`}</button>
          </div>
        )}
        <button class="plain" onClick={() => setAll(!isAll)}>{isAll ? 'Hide' : 'Show'} {count(others.length, 'sentence')} without an open difference</button>
        {isAll && <ul class="compared">{others.map((p) => <Same key={p.id} passage={p} shared={shared} path={path} />)}</ul>}
      </section>
    </>
  );
}

/** @param {{ passage: Passage, shared: Shared, path: string }} props */
function Same({ passage: p, shared, path }) {
  const [isOpen, setOpen] = useState(false);
  const [isCorrecting, setCorrecting] = useState(false);
  const [isNoting, setNoting] = useState(false);
  const said = p.comparison?.verdict === 'corrected' ? 'Corrected by you' : p.comparison?.verdict === 'same' ? 'Claude: the same' : p.original.hasPicture ? 'Not compared yet' : 'Nothing to compare with';
  return (
    <li aria-label={`Sentence ${p.id}`}>
      <p><span class="where">p. {p.page}</span> <span lang="kn">{p.kn}</span></p>
      <p class="about">
        <span class="quiet">{said}</span>{p.isApproved && <span class="done">Approved</span>}
        {p.original.hasPicture && <button class="plain" onClick={() => setOpen(!isOpen)}>{isOpen ? 'Hide the page' : 'See the page'}</button>}
        <button class="plain" onClick={() => setCorrecting(!isCorrecting)}>Correct it</button>
        <button class="plain" onClick={() => setNoting(!isNoting)}>{p.editionNote ? 'Change the edition note' : 'Add an edition note'}</button>
        {!p.isApproved && p.isUncompared && <button class="plain" onClick={() => shared.approve(`passage:${p.id}`)}>I have compared it myself</button>}
      </p>
      {isCorrecting && <Correct id={p.id} kn={p.kn} start={p.kn} change={null} isCited shared={shared} close={() => setCorrecting(false)} />}
      {isNoting ? <EditionNote passage={p} shared={shared} close={() => setNoting(false)} /> : p.editionNote && <p class="quiet">Edition note: <span lang="kn">{p.editionNote.kn}</span> {p.editionNote.en}</p>}
      {isOpen && <Original original={p.original} page={p.page} path={path} />}
    </li>
  );
}

/** @param {{ passage: Passage, shared: Shared, close: () => void }} props */
function EditionNote({ passage: { id, editionNote }, shared, close }) {
  const [note, setNote] = useState(editionNote ?? { kn: '', en: '' });
  const save = async (/** @type {{ kn: string, en: string }} */ words) => { if (await shared.act('edition-note', { sentence: id, ...words })) close(); };
  return (
    <form class="line-form" onSubmit={(e) => { e.preventDefault(); void save(note); }}>
      <p class="quiet">How this edition is known to differ from the original here. Listeners see it with the sentence, in every episode that shows it.</p>
      <label>In Kannada<textarea lang="kn" required value={note.kn} onInput={(e) => setNote({ ...note, kn: e.currentTarget.value })} /></label>
      <label>In English<textarea required value={note.en} onInput={(e) => setNote({ ...note, en: e.currentTarget.value })} /></label>
      <p class="row">
        <button class="small-button">Save the note</button>
        {editionNote && <button type="button" class="small-button other" onClick={() => save({ kn: '', en: '' })}>Take it away</button>}
        <button type="button" class="plain" onClick={close}>Cancel</button>
      </p>
    </form>
  );
}

/** @param {{ passage: Passage, shared: Shared }} props */
function Difference({ passage: p, shared }) {
  const [isCorrecting, setCorrecting] = useState(false);
  const { verdict, kn: printed, why } = /** @type {NonNullable<Passage['comparison']>} */ (p.comparison);
  return (
    <article class="difference" aria-label={`Sentence ${p.id}`}>
      <div>
        <h3>Page {p.page}: {{ spelling: 'a difference in spelling', meaning: 'it may say something else', unsure: 'Claude is not sure' }[/** @type {'spelling' | 'meaning' | 'unsure'} */ (verdict)]}</h3>
        <p class="claude"><strong>Claude:</strong> {why}</p>
        <dl class="versions">
          <dt>Our text</dt><dd lang="kn">{p.kn}</dd>
          {printed && <><dt>Claude reads</dt><dd lang="kn">{printed}</dd></>}
        </dl>
        <p class="quiet">Behind {count(p.lines.length, 'line')}: <span lang="kn">{p.lines.join(' ')}</span></p>
        {isCorrecting ? (
          <Correct id={p.id} kn={p.kn} start={printed ?? p.kn} change={verdict === 'unsure' ? null : /** @type {'spelling' | 'meaning'} */ (verdict)} isCited shared={shared} close={() => setCorrecting(false)} />
        ) : (
          <p class="row">
            <button class="small-button" onClick={() => setCorrecting(true)}>Correct our text</button>
            <button class="small-button other" onClick={() => shared.approve(`passage:${p.id}`)}>Our text is right</button>
          </p>
        )}
      </div>
      <Original original={p.original} page={p.page} path={shared.path} />
    </article>
  );
}

/** @param {{ shared: Shared }} props */
function Pages({ shared }) {
  const { data, approve, path } = shared;
  const [at, setAt] = useState(() => Math.max(0, data.pages.findIndex((p) => !p.isApproved)));
  const [correcting, setCorrecting] = useState(/** @type {string | null} */ (null));
  const page = data.pages[at];
  if (!page) return <p>This episode has no reading pages.</p>;
  /** @type {ReadingPage['sentences'][]} */
  const paragraphs = [];
  for (const s of page.sentences) s.starts || !paragraphs.length ? paragraphs.push([s]) : /** @type {ReadingPage['sentences']} */ (paragraphs.at(-1)).push(s);
  const cited = new Set(data.passages.map((p) => p.id));
  const go = (/** @type {number} */ to) => { setAt(to); setCorrecting(null); };
  return (
    <section aria-label={`Reading page ${page.page}`}>
      <div class="part-head">
        <h2>Page {page.page}</h2>
        <p class="jumps">{data.pages.map((p, i) => <button key={p.scan} class="plain" aria-current={i === at ? 'true' : undefined} onClick={() => go(i)}>{p.page}{p.isApproved && ' ✓'}</button>)}</p>
      </div>
      <p class="quiet">Read the text against the original. Click a sentence to correct it.</p>
      <div class="side-by-side">
        <div>
          {paragraphs.map((sentences) => (
            <div key={sentences[0].id} class={`paragraph ${sentences[0].kind}`}>
              <p lang="kn">{sentences.map((s) => <>{s.isLeftOut ? <span key={s.id} class="left-out" title="Not shown to listeners">{s.kn}</span> : <button key={s.id} class="sentence" onClick={() => setCorrecting(s.id)}>{s.kn}</button>} </>)}</p>
              {sentences.filter((s) => s.id === correcting).map((s) => <Correct key={s.id} id={s.id} kn={s.kn} start={s.kn} change={null} isCited={cited.has(s.id)} shared={shared} close={() => setCorrecting(null)} />)}
            </div>
          ))}
          {page.sentences.some((s) => s.isLeftOut) && <p class="quiet">Grey words are on the page, but outside what listeners will read.</p>}
          {page.isApproved ? (
            <p class="done">Page {page.page} approved</p>
          ) : (
            <button class="button" disabled={correcting !== null} onClick={async () => { if (await approve(`page:${page.scan}`)) { const next = data.pages.findIndex((p, i) => i > at && !p.isApproved); if (next >= 0) go(next); } }}>Page {page.page} is right</button>
          )}
        </div>
        <Original original={page.original} page={page.page} path={path} />
      </div>
    </section>
  );
}

const doubts = {
  speaker: 'It says "I" or "we", as if Ajji were the woman herself',
  added: 'It may say more than the line',
  wrong: 'It may say something else than the line, or leave something out',
  alone: 'It says "only" where the line probably means "alone"',
  unchecked: 'Not checked yet',
};
const score = (/** @type {number | null | undefined} */ n) => (n === null || n === undefined ? '' : ` (${n.toFixed(2)})`);

/** @param {{ shared: Shared }} props */
function Captions({ shared }) {
  const { data, approve } = shared;
  return (
    <>
      <section>
        <h2>Does each caption say what the line says?</h2>
        <p class="quiet">Nothing more and nothing less. A caption you rewrite is approved as you save it.</p>
        {data.commands.caption && <p class="near">Some captions are still to be written or checked. Run <code>{data.commands.caption}</code></p>}
      </section>
      {data.acts.map((a, i) => (
        <section key={a.id} aria-label={`Act ${i + 1}`}>
          <h2>Act {i + 1}</h2>
          {data.parts.filter((p) => p.act === i + 1).map((part) => (
            <PartOf key={part.key} part={part}>{part.lines.map((line, n) => <CaptionLine key={line.id} line={line} number={n + 1} shared={shared} />)}</PartOf>
          ))}
          {data.easy[a.id] > 0 && (
            <div class="approve">
              <p>Once you have read them, approve the {count(data.easy[a.id], 'caption')} of act {i + 1} that nothing speaks against. Decide on the marked ones one by one.</p>
              <button class="button" onClick={() => approve(`captions:${a.id}`)}>Approve {count(data.easy[a.id], 'caption')} of act {i + 1}</button>
            </div>
          )}
        </section>
      ))}
    </>
  );
}

/** @param {{ part: Data['parts'][number], children: import('preact').ComponentChildren }} props */
const PartOf = ({ part, children }) => (
  <section class="script-part" aria-label={part.label}>
    <h3>{part.label[0].toUpperCase()}{part.label.slice(1)}{part.action && <span class="quiet"> {part.action}</span>}</h3>
    <ol class="lines">{children}</ol>
  </section>
);

/** @param {{ line: Line, number: number, shared: Shared }} props */
function CaptionLine({ line: { id, kn, type, caption, isApproved, doubt }, number, shared }) {
  const [draft, setDraft] = useState(/** @type {string | null} */ (null));
  const isDoubtful = doubt !== null && !isApproved;
  return (
    <li class={`line ${type} ${isDoubtful ? 'to-decide' : ''}`} aria-label={`Line ${number}`}>
      <span class="number">{number}</span>
      <div class="said"><p lang="kn">{kn}</p><p class="about"><span class={`kind ${type}`}>{types[type]}</span></p></div>
      <div class="caption">
        {draft === null ? (
          <>
            <p>{caption?.en ?? <span class="quiet">No caption yet.</span>}</p>
            {isDoubtful && caption && <p class="doubt">{doubts[doubt]}{doubt === 'added' ? score(caption.added) : doubt === 'wrong' ? score(caption.wrong) : ''}</p>}
            <p class="about">
              {isApproved && <span class="approved-line">Approved{caption?.by === 'person' && ', in your words'}</span>}
              {isDoubtful && <button class="plain" onClick={() => shared.approve(`caption:${id}`)}>It is right</button>}
              <button class="plain" onClick={() => setDraft(caption?.en ?? '')}>{caption ? 'Rewrite' : 'Write it'}</button>
            </p>
          </>
        ) : (
          <form onSubmit={async (e) => { e.preventDefault(); if (await shared.act('caption', { line: id, en: draft })) setDraft(null); }}>
            <textarea required aria-label="Caption" value={draft} onInput={(e) => setDraft(e.currentTarget.value)} />
            <p class="row"><button class="small-button">Save the caption</button><button type="button" class="plain" onClick={() => setDraft(null)}>Cancel</button></p>
          </form>
        )}
      </div>
    </li>
  );
}

/** @param {{ shared: Shared }} props */
function Tags({ shared }) {
  const { data, act, approve } = shared;
  const [isAll, setAll] = useState(false);
  const all = data.parts.flatMap((p) => p.lines);
  const tagged = all.filter((l) => l.tag?.tag).length;
  return (
    <>
      <section>
        <h2>How should she say it?</h2>
        <p class="quiet">{count(tagged, 'line')} of {all.length} have a tag, and at most {data.tags.most} may. Every other line she says in her usual warm voice.</p>
        <ForClaude work={data.commands.tags} what="Claude has not suggested tags for every line yet." />
        <dl class="tag-names">{data.tags.names.map((t) => <><dt>{t.name}</dt><dd>{t.use}</dd></>)}</dl>
        <button class="plain" onClick={() => setAll(!isAll)}>{isAll ? 'Show only lines with a tag' : 'Show every line, to add a tag'}</button>
      </section>
      {data.parts.map((part) => {
        const lines = part.lines.map((line, n) => ({ line, number: n + 1 })).filter(({ line }) => isAll || line.tag?.tag);
        return lines.length > 0 && (
          <PartOf key={part.key} part={part}>
            {lines.map(({ line, number }) => (
              <li key={line.id} class={`line ${line.type} ${line.tag?.tag && !line.isTagApproved ? 'to-decide' : ''}`} aria-label={`Line ${number}`}>
                <span class="number">{number}</span>
                <div class="said"><p lang="kn">{line.kn}</p></div>
                <div class="caption">
                  {line.tag?.why && <p class="claude"><strong>Claude:</strong> {line.tag.why}</p>}
                  <p class="row">
                    <select aria-label="Emotion tag" value={line.tag?.tag ?? ''} onChange={(e) => act('tag', { line: line.id, tag: e.currentTarget.value || null })}>
                      <option value="">No tag</option>
                      {data.tags.names.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
                    </select>
                    {line.tag?.tag && (line.isTagApproved ? <span class="approved-line">Approved</span> : <button class="small-button" onClick={() => approve(`tag:${line.id}`)}>Approve</button>)}
                  </p>
                </div>
              </li>
            ))}
          </PartOf>
        );
      })}
    </>
  );
}
