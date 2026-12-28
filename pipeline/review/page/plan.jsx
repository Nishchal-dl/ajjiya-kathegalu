// Shaping an episode's plan: four acts of scenes, each a place, an action and the sentences behind them.
// Every change is saved at once. Only typed words wait for a button.
import { useState } from 'preact/hooks';
import { Approve, onPages } from './parts.jsx';

/** @typedef {import('../plan.js').PlanData} PlanData */
/** @typedef {import('./main.jsx').ScreenProps<PlanData>} Props */
/** @typedef {import('../../plan.js').Scene} Scene */
/** @typedef {import('../../plan.js').Notice} Notice */
/** @typedef {PlanData['events'][number]} Event */
/** @typedef {import('../../life-map.js').BookSentence} Sentence */
/** @typedef {{ id: string, name: string, act: number, scene: Scene }} Slot A scene and where it is, such as "Act 2, scene 3". */
/** @typedef {{ data: PlanData, act: Props['act'], words: Map<string, Sentence>, eventById: Map<string, Event>, slots: Slot[], mark: (form: string) => (unsaved: boolean) => void }} Shared */

const PLAN = 'plan';
const jobs = ['What she wants', 'It gets harder', 'Builds to the moment', 'What the moment changed'];
const target = 4;
const count = (/** @type {number} */ n, /** @type {string} */ what) => `${n} ${what}${n === 1 ? '' : 's'}`;

/** @param {Props} props */
export function Plan({ shown, act }) {
  const { data, approvals, book, episode } = shown;
  const { plan, moment, core, notices, otherMoments } = data;
  /** Forms with words in them that are not saved. */
  const [unsaved, setUnsaved] = useState(/** @type {string[]} */ ([]));
  /** @type {Shared} */
  const shared = {
    data,
    act,
    words: new Map(data.sentences.map((s) => [s.id, s])),
    eventById: new Map(data.events.map((e) => [e.id, e])),
    slots: plan.acts.flatMap((a, i) => a.scenes.map((scene, j) => ({ id: scene.id, name: `Act ${i + 1}, scene ${j + 1}`, act: i + 1, scene }))),
    mark: (form) => (isUnsaved) => setUnsaved((all) => (all.includes(form) === isUnsaved ? all : isUnsaved ? [...all, form] : all.filter((f) => f !== form))),
  };
  // A dropped scene takes its form with it.
  const waiting = unsaved.filter((form) => form === 'titles' || shared.slots.some((s) => s.id === form));

  return (
    <main class="choose plan">
      <div class="left">
        <section class="heart">
          <h2>{core?.question}</h2>
          <dl>
            <dt>Before</dt><dd>{core?.before}</dd>
            <dt>The moment</dt><dd>{core?.what} <span class="where">p. {moment.page}</span><p lang="kn">{moment.kn}</p></dd>
            <dt>After</dt><dd>{core?.after}</dd>
          </dl>
        </section>
        {otherMoments && <TooThin data={data} book={book.name} />}
        <p class="notice">All English here is machine-made and nobody has checked it. The Kannada is the book's own. Changes are saved as you make them.</p>
        {plan.acts.map((a, i) => <Act key={a.id} number={i + 1} shared={shared} />)}
        <LeftOut shared={shared} />
      </div>

      <aside>
        <h2>The plan</h2>
        <Approve
          approval={approvals[PLAN]}
          unsaved={waiting.length > 0}
          title="Approve the plan"
          ready="Nothing is left to decide. Approving covers the scenes, the titles and the reading pages."
          button="Approve the plan"
          done="Plan approved"
          after="Drafting can start. Changing anything here cancels this, and the plan needs approving again."
          approve={() => act('approve', { what: PLAN, print: approvals[PLAN].print })}
        />
        <ToLookAt notices={notices} slots={shared.slots} />
        <Titles key={JSON.stringify([plan.title, plan.acts.map((a) => a.title)])} shared={shared} />
        <Reading shared={shared} />
        <p class="quiet">Another moment, or other words for the before, after and question, are chosen under <a href={`#/choose/${book.name}`}>Choose the moments</a>. Episode {episode} then needs planning again.</p>
      </aside>
    </main>
  );
}

/** @param {{ data: PlanData, book: string }} props */
function TooThin({ data: { plan, otherMoments, events }, book }) {
  const scenes = plan.acts[3].scenes.length;
  const left = events.filter((e) => e.side === 'after' && e.left.length).length;
  return (
    <section class="fit no-fit" aria-label="Act 4 is too thin">
      <h2>Act 4 is too thin</h2>
      <p>It has {scenes ? count(scenes, 'scene') : 'no scenes'}, and needs at least 2 that show what this moment changed.</p>
      {left > 0 && <p>The book tells {count(left, 'later event')} that the machine left out. If one of them shows the change, add it to act 4 from the list below.</p>}
      {otherMoments?.length ? (
        <>
          <p>If none does, another moment may carry an episode better. These have enough around them:</p>
          <ul class="others">
            {otherMoments.map((m) => <li key={m.sentence}><strong>{m.en}</strong> <span class="where">p. {m.page}</span> <span class="quiet">{m.before} scenes up to it, {m.after} after it</span></li>)}
          </ul>
        </>
      ) : (
        <p>If none does, this episode needs another moment. The machine suggested no other one with enough around it, so look for your own.</p>
      )}
      <p><a href={`#/choose/${book}`}>Choose another moment for this episode</a></p>
    </section>
  );
}

/** @param {{ number: number, shared: Shared }} props */
function Act({ number, shared }) {
  const { scenes, title } = shared.data.plan.acts[number - 1];
  return (
    <section class="act" aria-label={`Act ${number}`}>
      <h2>Act {number}: {jobs[number - 1]} {title && <span lang="kn">{title.kn}</span>}</h2>
      <p class="quiet">
        {scenes.length ? count(scenes.length, 'scene') : 'No scenes'}. About {target} is the target{number === 4 && ', and 2 are enough'}.
        {number === 3 && ' It ends with the moment.'}
        {number === 4 && ' Only what the moment changed, from anywhere later in the book.'}
      </p>
      <ol class="scenes">
        {scenes.map((scene, i) => <SceneCard key={scene.id} scene={scene} number={number} at={i} shared={shared} />)}
      </ol>
    </section>
  );
}

/** @param {{ scene: Scene, number: number, at: number, shared: Shared }} props */
function SceneCard({ scene, number, at, shared }) {
  const { data: { plan, moment, notices, told }, act, words, eventById } = shared;
  const [open, setOpen] = useState(false);
  const here = plan.acts[number - 1].scenes;
  const isMoment = moment.isLast && number === 3 && at === here.length - 1;
  const events = told[scene.id].flatMap((id) => eventById.get(id) ?? []);
  const pages = [...new Set(scene.sentences.flatMap((id) => words.get(id)?.page ?? []))].sort((a, b) => a - b);
  const best = events.filter((e) => e.score !== null).sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
  const about = [onPages(pages), ...new Set(events.flatMap((e) => e.when ?? [])), count(scene.sentences.length, 'sentence')];

  // One step earlier or later, into the next act at its ends. Nothing in act 3 goes past the moment.
  const beforeMoment = plan.acts[2].scenes.length - (moment.isLast ? 1 : 0);
  const earlier = at > 0 ? { act: number, at: at - 1 } : number > 1 ? { act: number - 1, at: number === 4 ? beforeMoment : plan.acts[number - 2].scenes.length } : null;
  const isLast = at === here.length - 1 || (number === 3 && moment.isLast && at === here.length - 2);
  const later = !isLast ? { act: number, at: at + 1 } : number < 4 ? { act: number + 1, at: 0 } : null;
  const move = (/** @type {typeof later} */ to) => act('move', { scene: scene.id, ...to });

  return (
    <li id={scene.id} class={`scene ${isMoment ? 'has-moment' : ''}`} aria-label={`Act ${number}, scene ${at + 1}`}>
      <div class="scene-head">
        <span class="number">{at + 1}</span>
        <div>
          <h3>{scene.action.en || 'No action yet'}</h3>
          <p>{scene.place.en ? <>Where: {scene.place.en}</> : 'No place yet'}</p>
          <p class="quiet">{about.join(' · ')}</p>
          {isMoment ? <p class="chips"><span class="chip strong">Act 3 ends here, with the moment</span></p> : best && <p class="quiet">{best.score} out of 10 for the question: {best.why}</p>}
        </div>
      </div>
      <Notices all={notices.filter((n) => n.scene === scene.id)} act={act} />
      <p class="row">
        <button class="plain" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Read and correct'}</button>
        {!isMoment && (
          <>
            <button class="plain" disabled={!earlier} onClick={() => move(earlier)}>Earlier</button>
            <button class="plain" disabled={!later} onClick={() => move(later)}>Later</button>
            <button class="plain" onClick={() => act('drop', { scene: scene.id })}>Drop</button>
          </>
        )}
      </p>
      {open && <SceneForm scene={scene} number={number} shared={shared} />}
    </li>
  );
}

/** @param {{ all: Notice[], act: Props['act'] }} props */
const Notices = ({ all, act }) =>
  all.length === 0 ? null : (
    <ul class="notices">
      {all.map((n) => (
        <li key={n.key ?? n.text} class={n.accepted ? 'accepted' : n.key ? '' : 'fault'}>
          <span>{!n.key && <strong>Put right: </strong>}{n.text}</span>
          {n.key && <button class="plain" onClick={() => act('accept', { key: n.key, accepted: !n.accepted })}>{n.accepted ? 'Accepted. Undo' : 'Accept'}</button>}
        </li>
      ))}
    </ul>
  );

/** The scene's place and action, and its sentences: which of them show those, and which belong elsewhere. @param {{ scene: Scene, number: number, shared: Shared }} props */
function SceneForm({ scene, number, shared }) {
  const { data: { moment }, act, words, slots, mark } = shared;
  const [place, setPlace] = useState(scene.place.en);
  const [action, setAction] = useState(scene.action.en);
  const [picked, setPicked] = useState(/** @type {string[]} */ ([]));
  const [to, setTo] = useState('');
  const isSaved = place.trim() === scene.place.en && action.trim() === scene.action.en;
  const chosen = picked.filter((id) => scene.sentences.includes(id));

  /** @param {'place' | 'action'} what @param {string} id */
  const toggle = (what, id) => {
    const now = scene[what].sentences;
    const card = { place: scene.place, action: scene.action };
    act('card', { scene: scene.id, ...card, [what]: { ...card[what], sentences: now.includes(id) ? now.filter((s) => s !== id) : [...now, id] } });
  };
  /** @param {string} name @param {object} input */
  const send = async (name, input) => {
    if (await act(name, input)) setPicked([]);
  };

  return (
    <div class="scene-form">
      <form onSubmit={async (e) => { e.preventDefault(); if (await act('card', { scene: scene.id, place: { ...scene.place, en: place }, action: { ...scene.action, en: action } })) mark(scene.id)(false); }}>
        <label>Where it happens<input value={place} onInput={(e) => { setPlace(e.currentTarget.value); mark(scene.id)(e.currentTarget.value.trim() !== scene.place.en || action.trim() !== scene.action.en); }} /></label>
        <label>What she does<input value={action} onInput={(e) => { setAction(e.currentTarget.value); mark(scene.id)(e.currentTarget.value.trim() !== scene.action.en || place.trim() !== scene.place.en); }} /></label>
        {!isSaved && <button class="small-button">Save these words</button>}
      </form>
      <p class="quiet">Mark a sentence that shows the place, and one that shows the action. Tick sentences to move them or leave them out.</p>
      <ul class="sources">
        {scene.sentences.map((id) => (
          <li key={id}>
            <label class="check">
              <input type="checkbox" checked={chosen.includes(id)} onChange={() => setPicked(chosen.includes(id) ? chosen.filter((p) => p !== id) : [...chosen, id])} />
              <span lang="kn">{words.get(id)?.kn ?? `Sentence ${id} is no longer in the book.`}{moment.sentences.includes(id) && <span class="chip strong">The moment</span>}</span>
            </label>
            <span class="shows">
              <button aria-pressed={scene.place.sentences.includes(id)} onClick={() => toggle('place', id)}>Place</button>
              <button aria-pressed={scene.action.sentences.includes(id)} onClick={() => toggle('action', id)}>Action</button>
            </span>
          </li>
        ))}
      </ul>
      {chosen.length > 0 && (
        <div class="picked" role="group" aria-label="Ticked sentences">
          <span>{count(chosen.length, 'sentence')}:</span>
          <select aria-label="Scene to move them to" value={to} onChange={(e) => setTo(e.currentTarget.value)}>
            <option value="">Choose a scene…</option>
            {slots.filter((s) => s.id !== scene.id).map((s) => <option key={s.id} value={s.id}>{s.name}: {s.scene.action.en}</option>)}
          </select>
          <button class="small-button" disabled={!slots.some((s) => s.id === to)} onClick={() => send('sentences', { sentences: chosen, to })}>Move there</button>
          <button class="plain" onClick={() => send('add', { act: number, sentences: chosen })}>Make a scene of them</button>
          <button class="plain" onClick={() => send('sentences', { sentences: chosen, to: null })}>Leave out</button>
        </div>
      )}
    </div>
  );
}

/** Scenes that still need a decision. @param {{ notices: Notice[], slots: Slot[] }} props */
function ToLookAt({ notices, slots }) {
  const open = slots.flatMap((slot) => {
    const all = notices.filter((n) => n.scene === slot.id && !n.accepted);
    return all.length ? [{ ...slot, faults: all.filter((n) => !n.key).length, warnings: all.filter((n) => n.key).length }] : [];
  });
  if (!open.length) return null;
  return (
    <section>
      <h3>Scenes to look at</h3>
      <ul class="to-look-at">
        {open.map((s) => (
          <li key={s.id}>
            <button class="plain" onClick={() => document.getElementById(s.id)?.scrollIntoView({ block: 'center' })}>{s.name}</button>
            <span class="quiet">{[s.faults && `${s.faults} to put right`, s.warnings && count(s.warnings, 'warning')].filter(Boolean).join(', ')}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** @param {{ shared: Shared }} props */
function Titles({ shared: { data: { plan, titles, core }, act, mark } }) {
  const saved = [plan.title, ...plan.acts.map((a) => a.title)];
  const isConfirmed = saved.every(Boolean);
  const [draft, setDraft] = useState(saved.map((s, i) => s ?? (i ? titles?.acts[i - 1] : titles?.title) ?? { kn: '', en: '' }));
  const [isChanged, setChanged] = useState(false);
  /** @param {number} at @param {Partial<{ kn: string, en: string }>} change */
  const edit = (at, change) => {
    setDraft(draft.map((d, i) => (i === at ? { ...d, ...change } : d)));
    setChanged(true);
    mark('titles')(true);
  };
  return (
    <section aria-label="Titles">
      <h3>Titles</h3>
      <div class="near"><p>Listeners see all of these before the story. None may give away or hint at the moment: {core?.what}</p></div>
      <form onSubmit={async (e) => { e.preventDefault(); if (await act('titles', { title: draft[0], acts: draft.slice(1) })) { setChanged(false); mark('titles')(false); } }}>
        <p class="state">{isConfirmed && !isChanged ? <span class="done">Titles confirmed</span> : isConfirmed ? 'Changed, not confirmed yet' : titles ? "The machine's suggestions. Correct them, then confirm" : 'Write them, then confirm'}</p>
        {draft.map((words, i) => (
          <fieldset key={i} class="title">
            <legend>{i ? `Act ${i}` : 'Episode'}</legend>
            <input lang="kn" required aria-label="In Kannada" value={words.kn} onInput={(e) => edit(i, { kn: e.currentTarget.value })} />
            <input required aria-label="In English" value={words.en} onInput={(e) => edit(i, { en: e.currentTarget.value })} />
          </fieldset>
        ))}
        {(!isConfirmed || isChanged) && <button class="small-button">Confirm the titles</button>}
      </form>
    </section>
  );
}

/** @param {{ shared: Shared }} props */
function Reading({ shared: { data: { reading, moment }, act, words } }) {
  const { options, limits, chosen } = reading;
  /** @param {typeof options[number]} option */
  const text = (option) => option.pages.map((page) => ({ page, all: option.sentences.flatMap((id) => (words.get(id)?.page === page ? [/** @type {Sentence} */ (words.get(id))] : [])) }));
  return (
    <section aria-label="Reading pages">
      <h3>Reading pages</h3>
      <p class="quiet">The listener reads these after the episode, in the book's own words. The moment is on page {moment.page}. Move them to avoid the most graphic part.</p>
      <fieldset>
        <legend class="hidden">Which pages</legend>
        {options.map((o, i) => (
          <label key={o.scans.join()} class="check">
            <input type="radio" name="reading" checked={o.scans.join() === chosen?.scans.join()} onChange={() => act('reading-pages', { scans: o.scans })} />
            <span>Pages {o.pages[0]} to {o.pages.at(-1)}{i === 0 && <span class="quiet"> suggested</span>}</span>
          </label>
        ))}
      </fieldset>
      {chosen && (chosen.notes.length ? <ul class="quiet">{chosen.notes.map((n) => <li key={n}>{n}</li>)}</ul> : <p class="quiet">They begin and end on full sentences, with nothing left out.</p>)}
      {limits.map((l) => <p key={l} class={options.length ? 'quiet' : 'warning'}>{l}</p>)}
      {chosen && (
        <details>
          <summary>Read them</summary>
          {text(chosen).map(({ page, all }) => (
            <div key={page} class="reading-page">
              <p class="where">p. {page}</p>
              <p lang="kn">{all.map((s) => (moment.sentences.includes(s.id) ? <mark key={s.id}>{s.kn} </mark> : `${s.kn} `))}</p>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}

/** Events that no scene uses, or not wholly. @param {{ shared: Shared }} props */
function LeftOut({ shared }) {
  const { data: { events } } = shared;
  const [order, setOrder] = useState('score');
  const [search, setSearch] = useState('');
  const [most, setMost] = useState(30);
  const wanted = search.trim().toLowerCase();
  const page = /^p(?:age|\.)?\s*(\d+)$/.exec(wanted)?.[1];
  const left = events.filter((e) => e.left.length && (!wanted || (page ? e.pages.includes(Number(page)) : [e.en, e.when, e.place, e.why, ...e.sentences.map((id) => shared.words.get(id)?.kn)].some((t) => t?.toLowerCase().includes(wanted)))));
  if (order === 'score') left.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  return (
    <section>
      <h2>Left out of this episode</h2>
      <p class="quiet">A low score doesn't mean an event is useless. One that sets up a later scene often scores low, so look here for what a listener would need to know first.</p>
      <div class="tools">
        <div class="views">
          <button aria-pressed={order === 'score'} onClick={() => setOrder('score')}>Highest score first</button>
          <button aria-pressed={order === 'story'} onClick={() => setOrder('story')}>As they happened</button>
        </div>
        <input type="search" aria-label="Search" placeholder="Search, or p 45 for a page" value={search} onInput={(e) => setSearch(e.currentTarget.value)} />
      </div>
      <ol class="events">{left.slice(0, most).map((e) => <LeftEvent key={e.id} event={e} shared={shared} />)}</ol>
      {!left.length && <p class="quiet">Nothing matches.</p>}
      {left.length > most && <p><button class="plain" onClick={() => setMost(most + 100)}>Show more of the {left.length} events</button></p>}
    </section>
  );
}

/** @param {{ event: Event, shared: Shared }} props */
function LeftEvent({ event, shared: { act, slots, words } }) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState('');
  const isPart = event.left.length < event.sentences.length;
  /** Where it would go by itself. */
  const acts = event.side === 'after' ? [4] : event.side === 'before' ? [1, 2, 3] : [3, 4];
  return (
    <li>
      <button class="event" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span class="score">{event.score === null ? 'No score' : `${event.score} of 10`}</span>
        <span>
          <span class="english">{event.en}</span>
          <span class="quiet">{[onPages(event.pages), event.when, event.place, count(event.left.length, 'sentence'), event.why].filter(Boolean).join(' · ')}</span>
          <span class="chips">
            <span class="chip">{{ before: 'Before the moment', moment: 'Told with the moment', after: 'After the moment' }[event.side]}</span>
            {isPart && <span class="chip">Partly used</span>}
            {event.orderUnclear && <span class="chip warn">Order unclear</span>}
          </span>
        </span>
      </button>
      {open && (
        <div class="opened">
          <p lang="kn">{event.left.map((id) => words.get(id)?.kn).join(' ')}</p>
          <div class="picked">
            {acts.map((n) => <button key={n} class="small-button" onClick={() => act('add', { act: n, sentences: event.left })}>Add to act {n}</button>)}
            <select aria-label="Scene to put it in" value={to} onChange={(e) => setTo(e.currentTarget.value)}>
              <option value="">Or into a scene…</option>
              {slots.map((s) => <option key={s.id} value={s.id}>{s.name}: {s.scene.action.en}</option>)}
            </select>
            {to && <button class="plain" onClick={() => act('sentences', { sentences: event.left, to })}>Put it there</button>}
          </div>
        </div>
      )}
    </li>
  );
}
