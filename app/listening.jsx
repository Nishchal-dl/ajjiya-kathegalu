import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { loadEpisode, useLoaded } from './load.js';
import { ConnectionDropped, Waiting } from './parts.jsx';
import { currentLine, openEpisode, step } from './playback.js';
import { createPlayer } from './player.js';
import { Link } from './router.jsx';
import { text } from './text.js';

/** @typedef {import('../shared/published.js').EpisodeFile} EpisodeFile */
/** @typedef {import('./playback.js').PlaybackEvent} PlaybackEvent */

/** @param {{ book: string, episode: number }} props */
export function Listening({ book, episode }) {
  const address = `${book}/${episode}`;
  const loaded = useLoaded(() => loadEpisode(book, episode), address);
  if (loaded.status !== 'ready') return <Waiting status={loaded.status} />;
  return <Episode key={address} episode={loaded.value.episode} />;
}

/** @param {{ episode: EpisodeFile }} props */
function Episode({ episode }) {
  const { state, send, trouble } = usePlayback(episode);
  if (trouble) return <ConnectionDropped />;

  const line = currentLine(state);
  const playing = state.mode === 'playing';
  const label = { book: null, aside: text.ajjisWords.kn, dramatised: text.ajjiImagines.kn }[line.type];
  const button = playing ? text.pause : state.mode === 'ended' ? text.listenAgain : text.play;
  return (
    <main class={`listening ${line.type}`}>
      <header>
        <Link to="/" class="back">
          {text.backToShelf.kn}
        </Link>
        <h1>{episode.title.kn}</h1>
      </header>
      <section class="line" data-testid="line">
        {label && <p class="small">{label}</p>}
        <p class="kannada">{line.kn}</p>
        <p class="caption" lang="en">
          {line.en}
        </p>
      </section>
      <button class="button" onClick={() => send({ type: playing ? 'pause' : 'play' })}>
        {button.kn}
      </button>
    </main>
  );
}

/** Joins the playback module to a player and the screen. @param {EpisodeFile} episode */
function usePlayback(episode) {
  const [state, setState] = useState(() => openEpisode(episode));
  const [trouble, setTrouble] = useState(false);
  const latest = useRef(state);
  const player = useRef(/** @type {ReturnType<typeof createPlayer> | null} */ (null));

  const send = useCallback((/** @type {PlaybackEvent} */ event) => {
    const next = step(latest.current, event);
    latest.current = next.state;
    setState(next.state);
    for (const action of next.actions) player.current?.do(action);
  }, []);

  useEffect(() => {
    const created = createPlayer(episode.audio, { send, onTrouble: () => setTrouble(true) });
    player.current = created;
    return () => created.close();
  }, []);

  return { state, send, trouble };
}
