// Ajji introduces herself to a new listener and asks what to call them. This is where the phone first
// asks for the microphone, on their tap. The way past it, to the story, is always there.
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { Ajji } from './ajji.jsx';
import { allowSound } from './audio.js';
import { useCaptions } from './captions.js';
import { ContentNote } from './content-note.jsx';
import { BackIcon, MicIcon, PlayIcon } from './icons.jsx';
import { introduce, stepNaming } from './naming.js';
import { Both, KasutiBorder } from './parts.jsx';
import { usePhoneBarColour } from './phone-bar.js';
import { createPlayer } from './player.js';
import { createTalk } from './questions.js';
import { createSounds, lastTurns, rememberTurns } from './recordings.js';
import { Link } from './router.jsx';
import { text } from './text.js';

/** @typedef {import('./naming.js').Naming} Naming */
/** @typedef {import('./naming.js').NamingEvent} NamingEvent */
/** @typedef {import('../shared/published.js').Both} Words */

/**
 * @param {{
 *   episode: import('../shared/published.js').EpisodeFile,
 *   recordings: import('./playback.js').Recordings,
 *   onDone: (named: import('./naming.js').Named | null) => void,
 * }} props `onDone` is called once, with the name they confirmed or null.
 */
export function NameScreen({ episode, recordings, onDone }) {
  const { state, send } = useNaming(recordings, onDone);
  const [captions, toggleCaptions] = useCaptions();
  const ground = groundOf(state);
  const screen = usePhoneBarColour(ground);
  const note = episode.contentNote;
  /** @param {NamingEvent} event */
  const tap = (event) => {
    allowSound();
    send(event);
  };
  return (
    <main ref={screen} class={`listening ${ground}`}>
      <KasutiBorder />
      <header class="top">
        <div class="top-row">
          <Link to="/" class="icon-button" aria-label={text.backToShelf.kn}>
            <BackIcon />
          </Link>
          <div class="where">
            <h1>{episode.title.kn}</h1>
          </div>
          <button class="icon-button" aria-pressed={captions} aria-label={text.captions.kn} onClick={toggleCaptions}>
            <span class="captions-mark">EN</span>
          </button>
        </div>
        {/* Keeps her in the place she has during the story. */}
        <div class="acts" />
      </header>
      <Ajji speaking={state.speaking} />
      <section class="stage talking naming">
        {/* Above her words, so that it is in sight on the smallest phone too. */}
        {state.mode === 'asking' && note && (
          <div class="warning">
            <ContentNote note={note} />
            <Link to="/" class="quiet">
              {text.chooseAnother.kn}
            </Link>
          </div>
        )}
        <Words state={state} captions={captions} onHear={() => tap({ type: 'hear' })} />
      </section>
      <div class="controls naming">
        <Buttons state={state} send={tap} />
      </div>
    </main>
  );
}

/** Maroon while it is the listener's turn, as in an episode. @param {Naming} state */
function groundOf({ mode }) {
  if (mode === 'asking' || mode === 'listening' || mode === 'confirming') return 'your-turn';
  return mode === 'refused' ? '' : 'ajjis-words';
}

/** @param {{ state: Naming, captions: boolean, onHear: () => void }} props */
function Words({ state, captions, onHear }) {
  const told = whatToDo(state);
  if (told) {
    const [words, more] = told;
    return (
      <div class="line" aria-current="true" role="status">
        <p class="kannada">{words.kn}</p>
        {more && <p class="more">{more.kn}</p>}
        {captions && (
          <p class="caption" lang="en">
            {words.en} {more?.en}
          </p>
        )}
      </div>
    );
  }
  const { line } = state.said;
  return (
    <div class="line ajjis-words" aria-current="true" data-testid="said">
      <p class="kannada">{line.kn}</p>
      {captions && line.en && (
        <p class="caption" lang="en">
          {line.en}
        </p>
      )}
      {state.silent && (
        <button class="quiet" onClick={onHear}>
          <PlayIcon />
          {text.hearAjji.kn}
        </button>
      )}
      {state.mode === 'asking' && <Both words={text.aboutAjji} class="about-ajji" />}
    </div>
  );
}

/** What stands in place of her words. @param {Naming} state @returns {[Words, Words?] | null} */
function whatToDo({ mode, hearing, noMicrophone }) {
  if (mode === 'listening') return hearing ? [text.listeningToReply, text.tapWhenSaid] : [text.openingMicrophone, text.allowIfAsked];
  if (mode === 'thinking') return [text.understandingName];
  if (mode !== 'refused') return null;
  return noMicrophone === 'missing' ? [text.noMicrophone, text.storyStillPlays] : [text.microphoneRefused, text.howToAllow];
}

/** @param {{ state: Naming, send: (event: NamingEvent) => void }} props */
function Buttons({ state, send }) {
  const { mode } = state;
  const skip = () => send({ type: 'skip' });
  if (mode === 'refused' || mode === 'settled') {
    return (
      <button class="button" onClick={skip}>
        {text.startStory.kn}
      </button>
    );
  }
  return (
    <>
      {mode === 'confirming' ? (
        <>
          <button class="button" onClick={() => send({ type: 'yes' })}>
            {text.yesStartStory.kn}
          </button>
          <button class="quiet" onClick={() => send({ type: 'no' })}>
            {text.wrongName.kn}
          </button>
        </>
      ) : mode === 'thinking' ? (
        <div class="no-button" />
      ) : (
        <button class="button" disabled={mode === 'listening' && !state.hearing} onClick={() => send({ type: 'mic' })}>
          <MicIcon />
          {mode === 'listening' ? text.doneAsking.kn : text.sayName.kn}
        </button>
      )}
      <button class="quiet" onClick={skip}>
        {text.noName.kn}
      </button>
    </>
  );
}

/** Joins the naming module to the sound, the microphone and the Worker. @param {import('./playback.js').Recordings} recordings @param {(named: import('./naming.js').Named | null) => void} onDone */
function useNaming(recordings, onDone) {
  const [first] = useState(() => introduce(recordings, lastTurns()));
  const [state, setState] = useState(first.state);
  const latest = useRef(first.state);
  const carryOut = useRef(/** @type {((action: import('./naming.js').NamingAction) => void) | null} */ (null));

  const send = useCallback((/** @type {NamingEvent} */ event) => {
    const before = latest.current;
    const next = stepNaming(before, event);
    if (next.state.turns !== before.turns) rememberTurns(next.state.turns);
    latest.current = next.state;
    setState(next.state);
    for (const action of next.actions) carryOut.current?.(action);
    if (next.state.mode === 'done' && before.mode !== 'done') onDone(next.state.named);
  }, []);

  useEffect(() => {
    const sounds = createSounds(recordings);
    // What the player says about an episode's recording means nothing here, and is passed over.
    const player = createPlayer(null, { send: (event) => send(/** @type {NamingEvent} */ (event)), onTrouble: () => {}, addressOf: sounds.addressOf });
    const talk = createTalk({ send: (event) => send(/** @type {NamingEvent} */ (event)), requestOf: () => ({ address: '/api/name', fields: {} }) });
    carryOut.current = (action) => {
      if (action.type === 'listen' || action.type === 'send' || action.type === 'drop') talk.do(action);
      else player.do(action);
      if (action.type === 'listen') sounds.preload(['not-heard', 'settling-on-child']);
    };
    rememberTurns(first.state.turns);
    for (const action of first.actions) carryOut.current(action);
    const hidden = () => void (document.hidden && send({ type: 'hidden' }));
    document.addEventListener('visibilitychange', hidden);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      talk.close();
      player.close();
      sounds.close();
    };
  }, []);

  return { state, send };
}
