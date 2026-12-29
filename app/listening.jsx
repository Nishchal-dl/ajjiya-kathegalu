import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { Ajji } from './ajji.jsx';
import { useCaptions } from './captions.js';
import { ContentNote, Helpline } from './content-note.jsx';
import { BackIcon, ForwardIcon, PauseIcon, PlayIcon } from './icons.jsx';
import { LastScreen } from './last-screen.jsx';
import { Lines } from './lines.jsx';
import { loadEpisode, loadOpening, loadRecordings, useLoaded } from './load.js';
import { createLockScreen } from './lock-screen.js';
import { NameScreen } from './name-screen.jsx';
import { ConnectionDropped, KasutiBorder, Waiting } from './parts.jsx';
import { PassageSheet } from './passage.jsx';
import { usePhoneBarColour } from './phone-bar.js';
import { canGoForward, currentLine, isSpeaking, isTheirTurn, openedLine, openEnded, openEpisode, placeOf, progress, reachedPlace, saidNow, shownLines, step } from './playback.js';
import { createPlayer } from './player.js';
import { createQuestions } from './questions.js';
import { createSounds, lastTurns, rememberTurns } from './recordings.js';
import { isNew, loadMe, placeIn, saveName, savePlace } from './remember.js';
import { Link } from './router.jsx';
import { BackToStory, MicButton, Talking } from './talking.jsx';
import { text } from './text.js';

/** @typedef {import('../shared/published.js').EpisodeFile} EpisodeFile */
/** @typedef {import('../shared/live.js').VoicedLine} VoicedLine */
/**
 * @typedef {object} Story
 * @property {import('../shared/published.js').BookForApp} book
 * @property {EpisodeFile} episode
 * @property {import('./playback.js').Recordings | null} recordings
 * @property {import('./playback.js').Place} [saved] Where they were last time.
 * @property {boolean} isNew Whether Ajji should ask what to call them.
 * @property {boolean} mayHaveOpening Whether a personal opening may have been made for it.
 */
/** @typedef {import('./playback.js').State} State */
/** @typedef {import('./playback.js').PlaybackEvent} PlaybackEvent */

/** @param {{ book: string, episode: number }} props */
export function Listening({ book, episode }) {
  const address = `${book}/${episode}`;
  const loaded = useLoaded(async () => {
    const [story, me, recordings] = await Promise.all([loadEpisode(book, episode), loadMe(), loadRecordings()]);
    const saved = placeIn(me, book, episode);
    const mayHaveOpening = !saved && me.places.some((place) => place.book === book && place.finished);
    return story && { ...story, recordings, saved, isNew: isNew(me), mayHaveOpening };
  }, address);
  if (loaded.status !== 'ready') return <Waiting status={loaded.status} />;
  return <Arrival key={address} story={loaded.value} />;
}

/** The episode, after the name screen for somebody new: from there it starts at once, with her greeting. @param {{ story: Story }} props */
function Arrival({ story }) {
  const { episode, recordings } = story;
  const [greeting, setGreeting] = useState(/** @type {VoicedLine[] | null} */ (null));
  if (greeting || !story.isNew || !recordings) return <Episode story={story} greeting={greeting} />;
  return (
    <NameScreen
      episode={episode}
      recordings={recordings}
      onDone={(named) => {
        saveName(named?.name ?? null);
        setGreeting(named?.opening ? [named.opening] : []);
      }}
    />
  );
}

/** @param {{ story: Story, greeting: VoicedLine[] | null }} props `greeting`: what she says first, when they have already started the story. */
function Episode({ story, greeting }) {
  const { state, send, trouble } = usePlayback(story, greeting);
  const [captions, toggleCaptions] = useCaptions();
  const [following, setFollowing] = useState(true);
  const ground = groundOf(state);
  const screen = usePhoneBarColour(ground);
  if (trouble) return <ConnectionDropped />;

  /** Whatever makes her speak also brings the screen back to her. @param {PlaybackEvent} event */
  const ask = (event) => {
    if (event.type !== 'pause' && event.type !== 'openPassage') setFollowing(true);
    send(event);
  };
  const open = openedLine(state);
  return (
    <main ref={screen} class={`listening ${ground}`}>
      <KasutiBorder />
      <Top episode={story.episode} state={state} captions={captions} onCaptions={toggleCaptions} />
      <Ajji speaking={isSpeaking(state)} />
      {state.mode === 'ended' ? (
        <LastScreen story={story} helpline={state.helpline} onListenAgain={() => ask({ type: 'play' })} />
      ) : (
        <>
          {state.talk ? (
            <Talking state={state} captions={captions} send={send} />
          ) : (
            <Lines lines={shownLines(state)} captions={captions} following={following} onFollow={setFollowing} send={ask} />
          )}
          {state.helpline && (
            <div class="help">
              <Helpline />
            </div>
          )}
          {state.mode === 'ready' ? <Start note={story.episode.contentNote} send={ask} /> : <Controls state={state} send={ask} />}
        </>
      )}
      {open && (
        <PassageSheet passages={open.passages} edition={story.book.edition} onClose={() => send({ type: 'closePassage' })} />
      )}
    </main>
  );
}

/** The colour behind everything. Maroon always means that it is the listener's turn. @param {State} state */
function groundOf(state) {
  if (isTheirTurn(state)) return 'your-turn';
  if (state.talk) return saidNow(state)?.line.type === 'aside' ? 'ajjis-words' : '';
  return state.mode === 'ended' || currentLine(state).type === 'book' ? '' : 'ajjis-words';
}

/** @param {{ episode: EpisodeFile, state: State, captions: boolean, onCaptions: () => void }} props */
function Top({ episode, state, captions, onCaptions }) {
  const { act, acts, secondsLeft } = progress(state);
  return (
    <header class="top">
      <div class="top-row">
        <Link to="/" class="icon-button" aria-label={text.backToShelf.kn}>
          <BackIcon />
        </Link>
        <div class="where">
          {/* Before and after the four acts, the episode's own name. */}
          <h1>{act === null ? episode.title.kn : episode.acts[act].title.kn}</h1>
          <p class="small">{secondsLeft > 0 && text.minutesLeft(Math.ceil(secondsLeft / 60)).kn}</p>
        </div>
        <button class="icon-button" aria-pressed={captions} aria-label={text.captions.kn} onClick={onCaptions}>
          <span class="captions-mark">EN</span>
        </button>
      </div>
      <div class="acts" role="img" aria-label={act === null ? episode.title.kn : text.act(act + 1).kn}>
        {acts.map((told, i) => (
          <i key={i}>
            <b style={{ width: `${told * 100}%` }} />
          </i>
        ))}
      </div>
    </header>
  );
}

/** The play button, with the warning before a marked episode. There is nothing to agree to. @param {{ note: EpisodeFile['contentNote'], send: (event: PlaybackEvent) => void }} props */
function Start({ note, send }) {
  return (
    <div class={note ? 'controls marked' : 'controls'}>
      <ContentNote note={note} />
      <button class="button" onClick={() => send({ type: 'play' })}>
        <PlayIcon />
        {text.play.kn}
      </button>
      {note && (
        <Link to="/" class="quiet">
          {text.chooseAnother.kn}
        </Link>
      )}
    </div>
  );
}

/** @param {{ state: State, send: (event: PlaybackEvent) => void }} props */
function Controls({ state, send }) {
  if (state.mode === 'waiting') {
    return (
      <div class="controls">
        <div class="moves">
          <button class="icon-button" aria-label={text.previousLine.kn} onClick={() => send({ type: 'previousLine' })}>
            <BackIcon />
          </button>
          <button class="quiet" onClick={() => send({ type: 'carryOn' })}>
            {text.carryOn.kn}
          </button>
          <button class="icon-button" aria-label={text.pause.kn} onClick={() => send({ type: 'pause' })}>
            <PauseIcon />
          </button>
        </div>
        <MicButton state={state} send={send} />
      </div>
    );
  }
  const playing = state.mode !== 'paused';
  return (
    <div class="controls">
      <div class="moves">
        {state.talk ? (
          <BackToStory state={state} send={send} />
        ) : (
          <>
            <button class="icon-button" aria-label={text.previousLine.kn} onClick={() => send({ type: 'previousLine' })}>
              <BackIcon />
            </button>
            <button class="round" aria-label={playing ? text.pause.kn : text.play.kn} onClick={() => send({ type: playing ? 'pause' : 'play' })}>
              {playing ? <PauseIcon /> : <PlayIcon />}
            </button>
            <button class="icon-button" aria-label={text.nextLine.kn} disabled={!canGoForward(state)} onClick={() => send({ type: 'nextLine' })}>
              <ForwardIcon />
            </button>
          </>
        )}
      </div>
      <MicButton state={state} send={send} />
    </div>
  );
}

/** Joins the playback module to the player, the lock screen and the screen. @param {Story} story @param {VoicedLine[] | null} greeting */
function usePlayback(story, greeting) {
  const { book, episode, recordings, saved } = story;
  // Coming back from the reading pages, or from the next episode, leads to the last screen again.
  const [state, setState] = useState(() => {
    const shared = { recordings, turns: lastTurns() };
    return history.state?.ended ? openEnded(episode, shared) : openEpisode(episode, saved, shared);
  });
  const [trouble, setTrouble] = useState(false);
  const latest = useRef(state);
  /** Whether she was started on this screen. Only looking at it moves no saved place. */
  const started = useRef(false);
  const player = useRef(/** @type {ReturnType<typeof createPlayer> | null} */ (null));
  const questions = useRef(/** @type {ReturnType<typeof createQuestions> | null} */ (null));
  const sounds = useRef(/** @type {ReturnType<typeof createSounds> | null} */ (null));
  const lockScreen = useRef(/** @type {ReturnType<typeof createLockScreen> | null} */ (null));

  const send = useCallback((/** @type {PlaybackEvent} */ event) => {
    const next = step(latest.current, event);
    if (reachedPlace(latest.current, next.state)) {
      started.current = true;
      savePlace(book.book, episode.episode, placeOf(next.state));
    }
    // Not left to the next drawing of the screen, which may not come while the phone is locked.
    if (next.state !== latest.current) lockScreen.current?.show(next.state);
    if (next.state.turns !== latest.current.turns) rememberTurns(next.state.turns);
    latest.current = next.state;
    setState(next.state);
    for (const action of next.actions) {
      if (action.type === 'listen' || action.type === 'send' || action.type === 'drop') questions.current?.do(action);
      else player.current?.do(action);
      // Once she tells the story, a question may come.
      if (action.type === 'playFrom') sounds.current?.preload();
    }
  }, []);

  useEffect(() => {
    const talkSounds = createSounds(recordings);
    const created = createPlayer(episode.audio, { send, onTrouble: () => setTrouble(true), addressOf: talkSounds.addressOf });
    const asked = createQuestions({
      book: book.book,
      episode: episode.episode,
      sceneOf: (line) => episode.acts.flatMap((act) => act.scenes).find((scene) => scene.lines.some(({ id }) => id === line))?.id ?? null,
      send,
    });
    const lock = createLockScreen(story, send);
    sounds.current = talkSounds;
    player.current = created;
    questions.current = asked;
    lockScreen.current = lock;
    const unwanted = new AbortController();
    if (greeting) {
      send({ type: 'opening', lines: greeting });
      send({ type: 'play' });
    } else if (story.mayHaveOpening) {
      void loadOpening(book.book, episode.episode, unwanted.signal).then((lines) => unwanted.signal.aborted || send({ type: 'opening', lines }));
    }
    return () => {
      unwanted.abort();
      asked.close();
      created.close();
      talkSounds.close();
      lock.close();
    };
  }, []);

  // Some phones report only one of the two when the page is closed.
  useEffect(() => {
    const leaving = () => {
      if (started.current) savePlace(book.book, episode.episode, placeOf(latest.current), { leaving: true });
    };
    const hidden = () => {
      if (!document.hidden) return;
      send({ type: 'hidden' });
      leaving();
    };
    document.addEventListener('visibilitychange', hidden);
    addEventListener('pagehide', leaving);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      removeEventListener('pagehide', leaving);
    };
  }, []);

  const ended = state.mode === 'ended';
  useEffect(() => history.replaceState({ ...history.state, ended }, ''), [ended]);

  return { state, send, trouble };
}
