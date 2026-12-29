// Listening to an episode's whole recording once, with the spoken line marked. A line that isn't good is
// marked to be recorded again, and the others are never paid for twice.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Approve } from './parts.jsx';

/** @typedef {import('../listen.js').ListenData} Data */
/** @typedef {import('../listen.js').HeardLine} Line */
/** @typedef {import('./main.jsx').ScreenProps<Data>} Props */

const halves = { main: 'The story', ending: 'The ending' };
const inTime = (/** @type {number} */ s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const count = (/** @type {number} */ n, /** @type {string} */ what) => `${n} ${what}${n === 1 ? '' : 's'}`;

/** @param {Props} props */
export function Listen({ shown, act }) {
  const { data, approvals, book, episode } = shown;
  const [half, setHalf] = useState(/** @type {Line['half']} */ ('main'));
  const [spoken, setSpoken] = useState(/** @type {string | null} */ (null));
  const [heard, setHeard] = useState(/** @type {string[]} */ ([]));
  const audio = useRef(/** @type {HTMLAudioElement | null} */ (null));
  /** Where to go on once the other recording has loaded. */
  const start = useRef(/** @type {number | null} */ (null));
  const file = data.halves.find((h) => h.half === half);
  const parts = [...new Set(data.lines.map((l) => l.part))];

  // A new recording has other times.
  useEffect(() => { setSpoken(null); setHeard([]); }, [data.run]);
  useEffect(() => {
    if (spoken) document.getElementById(spoken)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [spoken]);

  function follow() {
    const now = audio.current?.currentTime ?? 0;
    // Between two lines, the one just said stays marked.
    const line = data.lines.findLast((l) => l.half === half && l.time && l.time.start <= now + 0.02);
    setSpoken(line?.id ?? null);
  }
  /** @param {Line['half']} to @param {number} seconds */
  function playFrom(to, seconds) {
    if (!audio.current) return;
    if (to === half) {
      audio.current.currentTime = seconds;
      audio.current.play();
    } else {
      start.current = seconds;
      setHalf(to);
    }
  }
  function loaded() {
    if (start.current === null || !audio.current) return;
    audio.current.currentTime = start.current;
    start.current = null;
    audio.current.play();
  }
  function ended() {
    setHeard((all) => [...new Set([...all, half])]);
    if (half === 'main') playFrom('ending', 0);
  }

  const isOld = data.marked > 0 || data.changed > 0;
  return (
    <main class="choose script listen">
      <div class="left">
        <section class="player">
          <h2>{halves[half]}, recording {data.run}</h2>
          <audio ref={audio} controls preload="metadata" src={`/files/listen/${book.name}/${episode}/${file?.name}`} onTimeUpdate={follow} onSeeked={follow} onLoadedMetadata={loaded} onEnded={ended} />
          <p class="row">{data.halves.map((h) => <button key={h.half} class="plain" aria-current={h.half === half ? 'true' : undefined} onClick={() => playFrom(h.half, 0)}>{halves[h.half]}, {inTime(h.seconds)}</button>)}</p>
        </section>
        {parts.map((part) => (
          <section key={part} class="script-part" aria-label={part}>
            <h3>{part[0].toUpperCase()}{part.slice(1)}</h3>
            <ol class="lines">{data.lines.filter((l) => l.part === part).map((line) => <Heard key={line.id} line={line} isSpoken={spoken === line.id} act={act} play={() => line.time && playFrom(line.half, line.time.start)} />)}</ol>
          </section>
        ))}
      </div>
      <aside>
        {isOld && (
          <section class="approve">
            <h3>{[data.marked && `${count(data.marked, 'line')} to record again`, data.changed && `${count(data.changed, 'line')} changed`].filter(Boolean).join(', ')}</h3>
            <p>When you have listened to the end, run <code>{data.command}</code>. Only these lines are paid for. Then reload this page.</p>
          </section>
        )}
        {!isOld && !data.isJoined && (
          <section class="approve">
            <h3>The pauses have changed</h3>
            <p>Join the clips again to hear them. It costs nothing.</p>
            <button class="button" onClick={() => act('join', {})}>Join them again</button>
          </section>
        )}
        <Approve
          approval={approvals.recording}
          unsaved={false}
          title="Approve this recording"
          ready={heard.length === 2 ? 'You have heard it to the end.' : 'Listen to it once, to the end. Approving covers exactly these two files.'}
          button="Approve the recording"
          done="Recording approved"
          after="A line recorded again, or another pause, needs a new approval."
          approve={() => act('approve', { what: 'recording', print: approvals.recording.print })}
        />
        <section>
          <h3>What to listen for</h3>
          <p class="quiet">A word said wrongly, a wrong feeling, a tag read aloud, a click, or a pause that is too short or too long. The recording goes on while you mark a line.</p>
        </section>
      </aside>
    </main>
  );
}

/** @param {{ line: Line, isSpoken: boolean, act: Props['act'], play: () => void }} props */
function Heard({ line, isSpoken, act, play }) {
  const { id, kn, en, time, tag, isFlash, why, isMissing, pause, usual, isQuestion } = line;
  const isMarked = why !== null;
  return (
    <li id={id} class={`line ${isSpoken ? 'spoken' : ''} ${isMarked ? 'to-decide' : ''}`} aria-current={isSpoken ? 'true' : undefined}>
      <button class="plain time" disabled={!time} aria-label={time ? `Play from ${inTime(time.start)}` : 'Not in this recording'} onClick={play}>{time ? inTime(time.start) : '–'}</button>
      <div class="said">
        <p lang="kn">{kn}</p>
        {en && <p class="quiet">{en}</p>}
        <p class="about">
          {tag && <span class="chip">{tag}</span>}
          {isFlash && <span class="chip warn">Voiced with v4 Flash</span>}
          {isMarked ? <span class="warning">To record again{why && `: ${why}`}</span> : isMissing && <span class="warning">Changed since this recording</span>}
          <code class="quiet">{id}</code>
        </p>
      </div>
      <div class="line-tools">
        {isMarked ? <button class="plain" onClick={() => act('unmark', { line: id })}>It is good after all</button> : !isMissing && <button class="small-button other" onClick={() => act('mark', { line: id, why: '' })}>Record it again</button>}
        <label class="pause">Pause after it, in seconds
          <input key={pause} type="number" step="0.1" min={isQuestion ? usual : 0} max={isQuestion ? 30 : 10} value={pause} onChange={(e) => act('pause', { line: id, seconds: e.currentTarget.value === '' ? null : e.currentTarget.valueAsNumber })} />
        </label>
        {pause !== usual && <button class="plain" onClick={() => act('pause', { line: id, seconds: null })}>Back to {usual}</button>}
      </div>
    </li>
  );
}
