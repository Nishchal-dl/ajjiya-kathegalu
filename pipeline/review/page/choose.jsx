// Choosing each episode's moment. Whatever the machine suggests is shown as a suggestion, and nothing
// is saved until a person presses the button for it.
import { useMemo, useState } from 'preact/hooks';
import { contentSubjects } from '../../../shared/published.js';
import { movedEvents } from '../../timeline.js';
import { Approve, BothForm, onPages } from './parts.jsx';

/** @typedef {import('../choose.js').ChooseData} ChooseData */
/** @typedef {import('./main.jsx').ScreenProps<ChooseData>} Props */
/** @typedef {import('../../life-map.js').Event} Event */
/** @typedef {import('../../life-map.js').BookSentence} Sentence */
/** @typedef {import('../../choices.js').ChosenEpisode} ChosenEpisode */
/** @typedef {import('../../../shared/published.js').ContentSubject} Subject */
/** @typedef {{ pick: (sentence: string) => void, target: number | null, chosen: Map<string, number>, suggested: Set<string> }} Picking */

const LIST = 'episode-list';

/** Only a start for the person's own words. @type {Record<Subject, { kn: string, en: string }>} */
const subjectNames = {
  'sexual-content': { kn: 'ಲೈಂಗಿಕ ವಿಷಯ', en: 'Sexual content' },
  'sexual-violence': { kn: 'ಲೈಂಗಿಕ ದೌರ್ಜನ್ಯ', en: 'Sexual violence' },
  'domestic-violence': { kn: 'ಕೌಟುಂಬಿಕ ಹಿಂಸೆ', en: 'Domestic violence' },
  'self-harm': { kn: 'ಆತ್ಮಹತ್ಯೆ', en: 'Suicide or self-harm' },
  'graphic-violence': { kn: 'ಭೀಕರ ಹಿಂಸೆ ಅಥವಾ ಸಾವು', en: 'Graphic violence or death' },
};

/** @type {Record<import('../../fit.js').Verdict, string>} */
const verdicts = {
  counts: 'Counts',
  'few-before': 'Too few scenes before it',
  'few-after': 'Too few scenes after it',
  shared: 'Its scenes are taken by an earlier moment',
};

/** @param {Props} props */
export function Choose({ shown, act }) {
  const { data, approvals } = shown;
  const { lifeMap, choices, fit, sentences } = data;
  /** The episode that is getting another moment. */
  const [target, setTarget] = useState(/** @type {number | null} */ (null));
  /** Forms with words in them that are not saved. */
  const [unsaved, setUnsaved] = useState(/** @type {string[]} */ ([]));
  const mark = (/** @type {string} */ form) => (/** @type {boolean} */ isUnsaved) =>
    setUnsaved((all) => (all.includes(form) === isUnsaved ? all : isUnsaved ? [...all, form] : all.filter((f) => f !== form)));
  const words = new Map(sentences.map((s) => [s.id, s]));

  /** @type {Picking} */
  const picking = {
    target,
    chosen: new Map(choices.episodes.map((e) => [e.moment.sentence, e.episode])),
    suggested: new Set(lifeMap.moments.map((m) => m.sentence)),
    pick: (sentence) => void act('moment', { sentence, episode: target }).then((ok) => ok && setTarget(null)),
  };

  return (
    <main class="choose">
      <div class="left">
        <Fit fit={fit} sentences={words} />
        <p class="notice">All English here is machine-made and nobody has checked it. The Kannada is the book's own.</p>
        {target !== null && (
          <p class="targeting" role="status">
            Choose a new moment for episode {target}: a suggestion, or any sentence below.
            <button class="plain" onClick={() => setTarget(null)}>Keep the old one</button>
          </p>
        )}
        <section>
          <h2>Suggested moments</h2>
          {!lifeMap.moments.length && <p class="quiet">The machine suggested none. Choose sentences below.</p>}
          <ul class="suggestions">
            {lifeMap.moments.map((m) => (
              <li key={m.id}>
                <p class="where">p. {m.page}</p>
                <p class="english">{m.en}</p>
                <p lang="kn">{words.get(m.sentence)?.kn}</p>
                <dl>
                  <dt>Before</dt><dd>{m.before}</dd>
                  <dt>After</dt><dd>{m.after}</dd>
                  <dt>Big question</dt><dd>{m.question}</dd>
                </dl>
                <PickButton sentence={m.sentence} picking={picking} />
              </li>
            ))}
          </ul>
        </section>
        <Story data={data} words={words} picking={picking} />
      </div>

      <aside>
        <h2>Episodes</h2>
        <Approve
          approval={approvals[LIST]}
          unsaved={unsaved.length > 0}
          title="Approve the episode list"
          ready="Everything is decided. No episode can be planned until you approve."
          button="Approve the list"
          done="Episode list approved"
          after={<>Planning can start, with <code>node pipeline plan {shown.book.name} 1</code>. Changing any choice here cancels this.</>}
          approve={() => act('approve', { what: LIST, print: approvals[LIST].print })}
        />
        {!choices.episodes.length && <p class="quiet">None yet. Make a sentence the moment of an episode.</p>}
        {choices.episodes.map((e) => (
          <Episode key={`${e.episode} ${e.moment.sentence}`} episode={e} data={data} act={act} mark={mark} changing={target === e.episode} change={() => setTarget(e.episode)} />
        ))}
        {choices.episodes.length > 0 && <Shelf data={data} act={act} mark={mark} />}
        <Excuse excuse={choices.excuse} act={act} mark={mark('excuse')} />
      </aside>
    </main>
  );
}

/** @param {{ fit: ChooseData['fit'], sentences: Map<string, Sentence> }} props */
function Fit({ fit, sentences }) {
  const { needs } = fit;
  return (
    <section class={`fit ${fit.fits ? 'fits' : 'no-fit'}`}>
      <h2>{fit.fits ? 'This book fits' : 'This book does not fit'}</h2>
      <p>
        <strong>{fit.count}</strong> {fit.count === 1 ? 'moment has' : 'moments have'} enough scenes around {fit.count === 1 ? 'it' : 'them'} for an episode. At least <strong>{needs.moments}</strong> are needed.
        {!fit.fits && ' Choose another book, or look below for moments the machine missed: the ones you choose count too.'}
      </p>
      <details open={!fit.fits}>
        <summary>How this was counted</summary>
        <p>
          The book's events hold {fit.scenes} scenes. A scene is one event, or a few in a row, told in at least {needs.sentences} sentences. A moment needs {needs.before} scenes up to and including its own, which is four for each of acts 1 to 3, and {needs.after} after it for act 4. Scenes that lead up to one counted moment aren't counted again for the next.
        </p>
        {fit.moments.length > 0 && (
          <table>
            <thead><tr><th>Moment</th><th>Scenes up to it (needs {needs.before})</th><th>After it (needs {needs.after})</th><th>Result</th></tr></thead>
            <tbody>
              {fit.moments.map((m) => (
                <tr key={m.sentence} class={m.verdict === 'counts' ? '' : 'fails'}>
                  <td>p. {sentences.get(m.sentence)?.page}</td><td>{m.before}</td><td>{m.after}</td><td>{verdicts[m.verdict]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </details>
    </section>
  );
}

/** @param {{ sentence: string, picking: Picking }} props */
function PickButton({ sentence, picking }) {
  const episode = picking.chosen.get(sentence);
  if (episode !== undefined) return <p class="chosen">Moment of episode {episode}</p>;
  return (
    <button class="small-button" onClick={() => picking.pick(sentence)}>
      {picking.target === null ? 'Make this a moment' : `Use for episode ${picking.target}`}
    </button>
  );
}

/** The whole book, as events or page by page. @param {{ data: ChooseData, words: Map<string, Sentence>, picking: Picking }} props */
function Story({ data: { lifeMap, sentences }, words, picking }) {
  const [view, setView] = useState('events');
  const [search, setSearch] = useState('');
  const moved = useMemo(() => movedEvents(lifeMap.timeline), [lifeMap]);
  const wanted = search.trim().toLowerCase();
  const page = /^p(?:age|\.)?\s*(\d+)$/.exec(wanted)?.[1];
  const has = (/** @type {string | null | undefined} */ text) => Boolean(text?.toLowerCase().includes(wanted));

  const events = lifeMap.timeline.filter((e) =>
    !wanted ? true : page ? e.pages.includes(Number(page)) : has(e.en) || has(e.when) || has(e.place) || e.sentences.some((id) => has(words.get(id)?.kn)),
  );
  const lines = sentences.filter((s) => (!wanted ? true : page ? s.page === Number(page) : has(s.kn)));
  /** @type {Map<number, Sentence[]>} */
  const pages = new Map();
  if (view === 'pages') for (const s of lines) pages.set(s.page, [...(pages.get(s.page) ?? []), s]);

  return (
    <section>
      <h2>{view === 'events' ? 'Events, in the order they happened' : 'Every sentence, page by page'}</h2>
      <div class="tools">
        <div class="views">
          <button aria-pressed={view === 'events'} onClick={() => setView('events')}>Events</button>
          <button aria-pressed={view === 'pages'} onClick={() => setView('pages')}>Every sentence</button>
        </div>
        <input type="search" aria-label="Search" placeholder={view === 'events' ? 'Search, or p 45 for a page' : 'Search in Kannada, or p 45 for a page'} value={search} onInput={(e) => setSearch(e.currentTarget.value)} />
      </div>
      {view === 'events' ? (
        <>
          <p class="quiet">{events.length} of {lifeMap.timeline.length} events. Open one to see the book's words and choose a sentence.</p>
          <ol class="events">{events.map((e) => <EventRow key={e.id} event={e} isMoved={moved.has(e.id)} data={lifeMap} words={words} picking={picking} />)}</ol>
        </>
      ) : (
        [...pages].map(([number, all]) => (
          <div key={number} class="book-page">
            <h3>p. {number}</h3>
            <Sentences all={all} picking={picking} />
          </div>
        ))
      )}
      {(view === 'events' ? events : lines).length === 0 && <p class="quiet">Nothing matches.</p>}
    </section>
  );
}

/** @param {{ event: Event, isMoved: boolean, data: ChooseData['lifeMap'], words: Map<string, Sentence>, picking: Picking }} props */
function EventRow({ event, isMoved, data, words, picking }) {
  const [open, setOpen] = useState(false);
  const episodes = event.sentences.flatMap((id) => picking.chosen.get(id) ?? []);
  const suggested = event.sentences.some((id) => picking.suggested.has(id));
  const notes = data.content.filter((c) => c.sentences.some((id) => event.sentences.includes(id)));
  return (
    <li class={episodes.length ? 'has-moment' : ''}>
      <button class="event" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span class="where">{onPages(event.pages)}</span>
        <span>
          <span class="english">{event.en}</span>
          <span class="quiet">{[event.when, event.place].filter(Boolean).join(' · ')}</span>
          <span class="chips">
            {episodes.map((n) => <span key={n} class="chip strong">Moment of episode {n}</span>)}
            {suggested && !episodes.length && <span class="chip">Suggested moment</span>}
            {event.orderUnclear && <span class="chip warn">Order unclear</span>}
            {isMoved && <span class="chip">The book tells this as event {event.bookOrder} of {data.timeline.length}</span>}
            {notes.map((c, i) => <span key={i} class="chip warn">{subjectNames[c.subject].en}?</span>)}
          </span>
        </span>
      </button>
      {open && (
        <div class="opened">
          {notes.map((c, i) => <p key={i} class="quiet">May need a content note: {c.en}</p>)}
          <Sentences all={event.sentences.flatMap((id) => words.get(id) ?? [])} picking={picking} />
        </div>
      )}
    </li>
  );
}

/** @param {{ all: Sentence[], picking: Picking }} props */
const Sentences = ({ all, picking }) => (
  <ul class="sentences">
    {all.map((s) => (
      <li key={s.id}>
        <p lang="kn">{s.kn}</p>
        <PickButton sentence={s.id} picking={picking} />
      </li>
    ))}
  </ul>
);

/**
 * @param {{ episode: ChosenEpisode, data: ChooseData, act: Props['act'], mark: (form: string) => (unsaved: boolean) => void, changing: boolean, change: () => void }} props
 */
function Episode({ episode: { episode, moment, core, content }, data, act, mark, changing, change }) {
  const fit = data.chosenFit.moments.find((m) => m.sentence === moment.sentence);
  return (
    <section class={`episode ${changing ? 'changing' : ''}`} aria-label={`Episode ${episode}`}>
      <h3>Episode {episode} <span class="where">p. {moment.page}</span></h3>
      <p lang="kn">{moment.kn}</p>
      {fit && fit.verdict !== 'counts' && (
        <p class="warning">{verdicts[fit.verdict]}. It has {fit.before} up to it (needs {data.fit.needs.before}) and {fit.after} after it (needs {data.fit.needs.after}).</p>
      )}
      <p class="row">
        <button class="plain" onClick={change}>Choose another sentence</button>
        <button class="plain" onClick={() => { mark(`core ${episode}`)(false); mark(`content ${episode}`)(false); act('remove', { episode }); }}>Remove this episode</button>
      </p>
      <CoreForm core={core} suggestion={data.lifeMap.moments.find((m) => m.sentence === moment.sentence)} mark={mark(`core ${episode}`)} save={(core) => act('core', { episode, core })} />
      <ContentForm content={content} near={contentNear(data, moment.sentence)} mark={mark(`content ${episode}`)} save={(note) => act('content', { episode, note })} />
    </section>
  );
}

/** Suggestions from the events that may fill this episode: 24 before the moment to 8 after. @param {ChooseData} data @param {string} sentence */
function contentNear({ lifeMap: { timeline, content } }, sentence) {
  const at = timeline.findIndex((e) => e.sentences.includes(sentence));
  const near = new Set(at < 0 ? [sentence] : timeline.slice(Math.max(0, at - 24), at + 9).flatMap((e) => e.sentences));
  return content.filter((c) => c.sentences.some((id) => near.has(id)));
}

/** @typedef {NonNullable<ChosenEpisode['core']>} Core */
const questions = /** @type {[keyof Core, string][]} */ ([
  ['what', 'What happens'],
  ['before', 'How she is before'],
  ['after', 'How she is after, the opposite'],
  ['question', 'The big question'],
]);

/** @param {{ core: Core | null, suggestion?: ChooseData['lifeMap']['moments'][number], mark: (unsaved: boolean) => void, save: (core: Core) => Promise<boolean> }} props */
function CoreForm({ core, suggestion, mark, save }) {
  const [draft, setDraft] = useState(core ?? { what: suggestion?.en ?? '', before: suggestion?.before ?? '', after: suggestion?.after ?? '', question: suggestion?.question ?? '' });
  const isSaved = core !== null && questions.every(([name]) => core[name] === draft[name].trim());
  return (
    <form onSubmit={async (e) => { e.preventDefault(); if (await save(draft)) mark(false); }}>
      <p class="state">{isSaved ? <span class="done">Before, after and question confirmed</span> : core ? 'Changed, not saved yet' : suggestion ? "The machine's suggestion. Correct it, then confirm" : 'Write these in English, then confirm'}</p>
      {questions.map(([name, label]) => (
        <label key={name}>
          {label}
          <textarea required rows={2} value={draft[name]} onInput={(e) => { const next = { ...draft, [name]: e.currentTarget.value }; setDraft(next); mark(!core || questions.some(([n]) => core[n] !== next[n].trim())); }} />
        </label>
      ))}
      {!isSaved && <button class="small-button">Confirm these</button>}
    </form>
  );
}

/** @typedef {NonNullable<ChosenEpisode['content']>['note']} Note */

/** @param {{ content: ChosenEpisode['content'], near: ChooseData['lifeMap']['content'], mark: (unsaved: boolean) => void, save: (note: Note) => Promise<boolean> }} props */
function ContentForm({ content, near, mark, save }) {
  const [needed, setNeeded] = useState(content ? content.note !== null : null);
  const [subjects, setSubjects] = useState(/** @type {Subject[]} */ (content?.note?.subjects ?? []));
  const [text, setText] = useState(content?.note?.text ?? { kn: '', en: '' });
  const [isSaved, setSaved] = useState(content !== null);
  const changed = () => {
    setSaved(false);
    mark(true);
  };
  /** @param {Subject} subject */
  const toggle = (subject) => {
    const next = contentSubjects.filter((s) => (s === subject) !== subjects.includes(s));
    setSubjects(next);
    setText({ kn: next.map((s) => subjectNames[s].kn).join(', '), en: next.map((s) => subjectNames[s].en).join(', ') });
    changed();
  };
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!(await save(needed ? { text, subjects } : null))) return;
        setSaved(true);
        mark(false);
      }}
    >
      <p class="state">{isSaved ? <span class="done">Content note decided</span> : 'Does this episode need a content note? You decide'}</p>
      {near.length > 0 && (
        <div class="near">
          <p>The machine noticed, near this moment:</p>
          <ul>{near.map((c, i) => <li key={i}>{subjectNames[c.subject].en}, {onPages(c.pages)}: {c.en}</li>)}</ul>
        </div>
      )}
      <fieldset>
        <legend class="hidden">Content note</legend>
        <label class="check"><input type="radio" checked={needed === false} onChange={() => { setNeeded(false); changed(); }} /> No content note</label>
        <label class="check"><input type="radio" checked={needed === true} onChange={() => { setNeeded(true); changed(); }} /> It needs one, for:</label>
        {needed && (
          <div class="subjects">
            {contentSubjects.map((s) => (
              <label key={s} class="check"><input type="checkbox" checked={subjects.includes(s)} onChange={() => toggle(s)} /> {subjectNames[s].en}</label>
            ))}
            <label>What listeners read, in Kannada<input lang="kn" required value={text.kn} onInput={(e) => { setText({ ...text, kn: e.currentTarget.value }); changed(); }} /></label>
            <label>The same in English<input required value={text.en} onInput={(e) => { setText({ ...text, en: e.currentTarget.value }); changed(); }} /></label>
            <p class="quiet">Name the subject only. Never give the moment away.</p>
          </div>
        )}
      </fieldset>
      {!isSaved && needed !== null && <button class="small-button" disabled={needed && !subjects.length}>Save the decision</button>}
    </form>
  );
}

/** The words listeners see on the shelf, before any episode. @param {{ data: ChooseData, act: Props['act'], mark: (form: string) => (unsaved: boolean) => void }} props */
function Shelf({ data: { choices, lifeMap, marked }, act, mark }) {
  const [used, setUsed] = useState(/** @type {{ kn: string, en: string } | null} */ (null));
  const secrets = choices.episodes.map((e) => e.core?.what ?? e.moment.kn);
  /** @param {'kn' | 'en'} language */
  const names = (language) => marked.map((s) => (lifeMap.notes.find((n) => n.subject === s) ?? subjectNames[s])[language]).join(', ');
  const isNoteCurrent = choices.contentNote?.subjects.join() === marked.join();
  return (
    <section aria-label="On the shelf">
      <h3>On the shelf <span class="quiet">for the whole book</span></h3>
      <div class="near">
        <p>Listeners read these before any episode. Never give away or hint at a moment:</p>
        <ul>{secrets.map((s, i) => <li key={i}>{s}</li>)}</ul>
      </div>
      <h4>One line about the book</h4>
      {lifeMap.hooks.length > 0 && (
        <ul class="hooks">
          {lifeMap.hooks.map((h, i) => (
            <li key={i}><p lang="kn">{h.kn}</p><p class="quiet">{h.en}</p><button class="plain" onClick={() => setUsed({ ...h })}>Start from this one</button></li>
          ))}
        </ul>
      )}
      <BothForm key={used ? `${used.kn}` : 'own'} name="line" saved={choices.hook} start={used} mark={mark('hook')} save={(hook) => act('hook', { hook })} />
      <h4>Content note for the book</h4>
      {marked.length ? (
        <>
          <p class="quiet">It names every subject of the marked episodes: {marked.map((s) => subjectNames[s].en.toLowerCase()).join(', ')}.</p>
          <BothForm key={marked.join()} name="note" saved={isNoteCurrent ? (choices.contentNote?.text ?? null) : null} start={isNoteCurrent ? null : { kn: names('kn'), en: names('en') }} mark={mark('note')} save={(text) => act('content-note', { text })} />
        </>
      ) : (
        <p class="quiet">None: no episode has a content note.</p>
      )}
    </section>
  );
}

/** @param {{ excuse: ChooseData['choices']['excuse'], act: Props['act'], mark: (unsaved: boolean) => void }} props */
function Excuse({ excuse, act, mark }) {
  const [draft, setDraft] = useState(excuse ?? { kn: '', en: '' });
  const isSaved = draft.kn === (excuse?.kn ?? '') && draft.en === (excuse?.en ?? '');
  /** @param {Partial<typeof draft>} change */
  const edit = (change) => {
    const next = { ...draft, ...change };
    setDraft(next);
    mark(next.kn !== (excuse?.kn ?? '') || next.en !== (excuse?.en ?? ''));
  };
  return (
    <section>
      <h3>Ajji's excuse <span class="quiet">optional, for the whole book</span></h3>
      <p class="quiet">Ajji says her own life isn't worth writing down. If this book weakens one of her excuses, write it as she would say it. If none suits, leave this empty.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const isEmpty = !draft.kn.trim() && !draft.en.trim();
          if (await act('excuse', { excuse: isEmpty ? null : draft })) mark(false);
        }}
      >
        <label>In Kannada<input lang="kn" value={draft.kn} onInput={(e) => edit({ kn: e.currentTarget.value })} /></label>
        <label>In English<input value={draft.en} onInput={(e) => edit({ en: e.currentTarget.value })} /></label>
        {!isSaved && <button class="small-button">Save</button>}
      </form>
    </section>
  );
}
