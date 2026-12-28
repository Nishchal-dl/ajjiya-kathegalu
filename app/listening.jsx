import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Ajji } from './ajji.jsx';
import { useCaptions } from './captions.js';
import { ContentNote } from './content-note.jsx';
import { BackIcon, ForwardIcon, PauseIcon, PlayIcon } from './icons.jsx';
import { LastScreen } from './last-screen.jsx';
import { Lines } from './lines.jsx';
import { loadEpisode, useLoaded } from './load.js';
import { createLockScreen } from './lock-screen.js';
import { ConnectionDropped, KasutiBorder, Waiting } from './parts.jsx';
import { PassageSheet } from './passage.jsx';
import { canGoForward, currentLine, openEpisode, progress, shownLines, step } from './playback.js';
import { createPlayer } from './player.js';
import { Link } from './router.jsx';
import { text } from './text.js';

/** @typedef {import('../shared/published.js').EpisodeFile} EpisodeFile */
/** @typedef {{ book: import('../shared/published.js').BookForApp, episode: EpisodeFile }} Story */
/** @typedef {import('./playback.js').State} State */
/** @typedef {import('./playback.js').PlaybackEvent} PlaybackEvent */

/** @param {{ book: string, episode: number }} props */
export function Listening({ book, episode }) {
  const address = `${book}/${episode}`;
  const loaded = useLoaded(() => loadEpisode(book, episode), address);
  if (loaded.status !== 'ready') return <Waiting status={loaded.status} />;
  return <Episode key={address} story={loaded.value} />;
}

/** @param {{ story: Story }} props */
function Episode({ story }) {
  const { state, send, trouble } = usePlayback(story);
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
  const open = state.passage && state.cues[state.passage.place].line;
  return (
    <main ref={screen} class={`listening ${ground}`}>
      <KasutiBorder />
      <Top episode={story.episode} state={state} captions={captions} onCaptions={toggleCaptions} />
      <Ajji speaking={state.mode === 'playing'} />
      {state.mode === 'ended' ? (
        <LastScreen story={story} onListenAgain={() => ask({ type: 'play' })} />
      ) : (
        <>
          <Lines lines={shownLines(state)} captions={captions} following={following} onFollow={setFollowing} send={ask} />
          {state.mode === 'ready' ? <Start note={story.episode.contentNote} send={ask} /> : <Controls state={state} send={ask} />}
        </>
      )}
      {open?.type === 'book' && (
        <PassageSheet line={open} edition={story.book.edition} onClose={() => send({ type: 'closePassage' })} />
      )}
    </main>
  );
}

/** The colour behind everything. Maroon always means that it is the listener's turn. @param {State} state */
function groundOf(state) {
  if (state.mode === 'waiting') return 'your-turn';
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
  // The listener's turn: the mic for a reply belongs here, before "carry on".
  if (state.mode === 'waiting') {
    return (
      <div class="controls">
        <button class="icon-button" aria-label={text.previousLine.kn} onClick={() => send({ type: 'previousLine' })}>
          <BackIcon />
        </button>
        <button class="button" onClick={() => send({ type: 'carryOn' })}>
          {text.carryOn.kn}
        </button>
        <button class="icon-button" aria-label={text.pause.kn} onClick={() => send({ type: 'pause' })}>
          <PauseIcon />
        </button>
      </div>
    );
  }
  const playing = state.mode === 'playing';
  return (
    <div class="controls">
      <button class="icon-button" aria-label={text.previousLine.kn} onClick={() => send({ type: 'previousLine' })}>
        <BackIcon />
      </button>
      <button class="round" aria-label={playing ? text.pause.kn : text.play.kn} onClick={() => send({ type: playing ? 'pause' : 'play' })}>
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <button class="icon-button" aria-label={text.nextLine.kn} disabled={!canGoForward(state)} onClick={() => send({ type: 'nextLine' })}>
        <ForwardIcon />
      </button>
    </div>
  );
}

/** Joins the playback module to the player, the lock screen and the screen. @param {Story} story */
function usePlayback(story) {
  const [state, setState] = useState(() => openEpisode(story.episode));
  const [trouble, setTrouble] = useState(false);
  const latest = useRef(state);
  const player = useRef(/** @type {ReturnType<typeof createPlayer> | null} */ (null));
  const lockScreen = useRef(/** @type {ReturnType<typeof createLockScreen> | null} */ (null));

  const send = useCallback((/** @type {PlaybackEvent} */ event) => {
    const next = step(latest.current, event);
    // Not left to the next drawing of the screen, which may not come while the phone is locked.
    if (next.state !== latest.current) lockScreen.current?.show(next.state);
    latest.current = next.state;
    setState(next.state);
    for (const action of next.actions) player.current?.do(action);
  }, []);

  useEffect(() => {
    const created = createPlayer(story.episode.audio, { send, onTrouble: () => setTrouble(true) });
    const lock = createLockScreen(story, send);
    player.current = created;
    lockScreen.current = lock;
    return () => {
      created.close();
      lock.close();
    };
  }, []);

  return { state, send, trouble };
}

/** Gives the phone's own bar the colour of the screen. @param {string} look Changes when the colour may. */
function usePhoneBarColour(look) {
  const screen = useRef(/** @type {HTMLElement | null} */ (null));
  useLayoutEffect(() => {
    const bar = document.querySelector('meta[name="theme-color"]');
    if (!bar || !screen.current) return;
    const before = bar.getAttribute('content') ?? '';
    bar.setAttribute('content', getComputedStyle(screen.current).backgroundColor);
    return () => bar.setAttribute('content', before);
  }, [look]);
  return screen;
}
