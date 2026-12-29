// The screen while the listener talks with Ajji: what she says takes the place of the story's lines.
// Below it, the microphone button and the way back to the story keep their places in every state.
import { MicIcon, PlayIcon } from './icons.jsx';
import { canAsk, saidNow } from './playback.js';
import { text } from './text.js';

/** @typedef {import('./playback.js').State} State */
/** @typedef {(event: import('./playback.js').PlaybackEvent) => void} Send */
/** @typedef {import('../shared/published.js').Both} Words */

/** @param {{ state: State, captions: boolean, send: Send }} props */
export function Talking({ state, captions, send }) {
  const said = saidNow(state)?.line;
  if (said) {
    const pages = said.type === 'book' ? [...new Set(said.passages.map((p) => p.page))] : [];
    return (
      <section class="stage talking">
        <div class={said.type === 'book' ? 'line' : 'line ajjis-words'} aria-current="true" data-testid="said">
          {said.type === 'aside' && <p class="small">{text.ajjisWords.kn}</p>}
          <p class="kannada">{said.kn}</p>
          {captions && said.en && (
            <p class="caption" lang="en">
              {said.en}
            </p>
          )}
          {said.type === 'book' && (
            <button class="page-tag" onClick={() => send({ type: 'openSaidPassage' })}>
              <span>{text.seeInBook(pages).kn}</span>
            </button>
          )}
        </div>
      </section>
    );
  }
  const [words, more] = whatToDo(state);
  return (
    <section class="stage talking">
      {/* Only here: while she speaks, a screen reader would talk over her. */}
      <div class="line" aria-current="true" role="status">
        <p class="kannada">{words.kn}</p>
        <p class="more">{more.kn}</p>
        {captions && (
          <p class="caption" lang="en">
            {words.en} {more.en}
          </p>
        )}
      </div>
    </section>
  );
}

/** @param {State} state @returns {[Words, Words]} */
function whatToDo({ mode, talk }) {
  if (mode !== 'refused') {
    if (!talk?.hearing) return [text.openingMicrophone, text.allowIfAsked];
    return talk.replyTo ? [text.listeningToReply, text.tapWhenSaid] : [text.listening, text.tapWhenDone];
  }
  return talk?.noMicrophone === 'missing' ? [text.noMicrophone, text.storyStillPlays] : [text.microphoneRefused, text.howToAllow];
}

/** The way back to the story, in place of the buttons for its lines. @param {{ state: State, send: Send }} props */
export const BackToStory = ({ state, send }) =>
  state.mode === 'refused' ? null : (
    <button class="quiet" onClick={() => send({ type: 'carryOn' })}>
      {state.talk?.then === 'start' ? text.startStory.kn : state.mode === 'listening' || state.mode === 'thinking' ? text.noCarryOn.kn : text.carryOnStory.kn}
    </button>
  );

/** The one large button: what it does depends on where the talk is. @param {{ state: State, send: Send }} props */
export function MicButton({ state, send }) {
  const { mode, recordings, noCredits, talk } = state;
  if (mode === 'refused') {
    return (
      <button class="button" onClick={() => send({ type: 'carryOn' })}>
        {text.carryOnStory.kn}
      </button>
    );
  }
  if (mode === 'paused' && talk) {
    return (
      <button class="button" onClick={() => send({ type: 'play' })}>
        <PlayIcon />
        {text.carryOn.kn}
      </button>
    );
  }
  if (!recordings) return null;
  // Nothing to tap, but the way back to the story must not move under a finger.
  if (mode === 'thinking') return <div class="no-button" />;
  if (noCredits) {
    return (
      <button class="button no-credits" disabled>
        <MicIcon />
        {text.noCredits.kn}
      </button>
    );
  }
  // After a reply they have asked nothing yet.
  const next = talk?.then === 'retry' ? text.sayAgain : talk?.replied ? text.askAjji : text.anotherQuestion;
  const label = { waiting: text.tellAjji, listening: text.doneAsking, answering: next }[/** @type {'listening'} */ (mode)] ?? text.askAjji;
  return (
    <button class={mode === 'finishing' ? 'button finishing' : 'button'} disabled={!canAsk(state)} onClick={() => send({ type: 'mic' })}>
      <MicIcon />
      {mode === 'finishing' ? (
        <span>
          {text.finishingLine.kn} <span class="small">{text.tapToCancel.kn}</span>
        </span>
      ) : (
        label.kn
      )}
    </button>
  );
}
