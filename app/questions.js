// Carries out what the playback module asks when the listener talks with her: records them, sends it to
// the Worker and reports back what she answers. Nothing they say is stored here.
import { LONGEST_PREVIOUS, recordingTypes } from '../shared/live.js';
import { NoMicrophone, record } from './microphone.js';

/** @typedef {import('./playback.js').PlaybackEvent} PlaybackEvent */
/** @typedef {import('./playback.js').News} News */
/** @typedef {Extract<import('./playback.js').Action, { type: 'listen' | 'send' | 'drop' }>} TalkAction */

/** @param {{ book: string, episode: number, send: (event: PlaybackEvent) => void }} options */
export function createQuestions({ book, episode, send }) {
  /** Ends whatever goes on for the current question. */
  let current = new AbortController();
  /** @type {Awaited<ReturnType<typeof record>> | null} */
  let recording = null;

  const drop = () => {
    current.abort();
    current = new AbortController();
    recording = null;
  };

  /** @param {number} question */
  async function listen(question) {
    drop();
    const { signal } = current;
    try {
      const opened = await record({ signal, onBroken: () => send({ type: 'pause' }) });
      if (signal.aborted) return;
      recording = opened;
      send({ type: 'hearing', question });
      // Locked while the phone was opening the microphone.
      if (document.hidden) send({ type: 'hidden' });
    } catch (error) {
      if (!signal.aborted) send({ type: 'noMicrophone', question, why: error instanceof NoMicrophone ? error.why : 'missing' });
    }
  }

  /** @param {Extract<TalkAction, { type: 'send' }>} action */
  async function ask({ question, line, replyTo, previous }) {
    const { signal } = current;
    /** @type {News | null} */
    let news;
    try {
      const { sound, seconds } = await /** @type {NonNullable<typeof recording>} */ (recording).finish();
      if (signal.aborted) return;
      const form = new FormData();
      form.append('book', book);
      form.append('episode', String(episode));
      form.append('line', line);
      if (replyTo) form.append('replyTo', replyTo);
      if (previous) {
        form.append('previousQuestion', previous.question.slice(0, LONGEST_PREVIOUS.question));
        form.append('previousAnswer', previous.answer.slice(0, LONGEST_PREVIOUS.answer));
      }
      form.append('seconds', seconds.toFixed(2));
      form.append('recording', sound, `speech.${recordingTypes.find(({ type }) => sound.type.startsWith(type))?.extension ?? 'bin'}`);
      news = await newsIn(await fetch(replyTo ? '/api/reply' : '/api/question', { method: 'POST', body: form, signal }), question);
    } catch {
      news = { type: 'failed', question };
    }
    if (news && !signal.aborted) send(news);
  }

  return {
    /** @param {TalkAction} action */
    do(action) {
      if (action.type === 'listen') void listen(action.question);
      else if (action.type === 'send') void ask(action);
      else drop();
    },
    close: drop,
  };
}

/** @param {Response} response @param {number} question @returns {Promise<News | null>} */
async function newsIn(response, question) {
  if (response.status === 402) return { type: 'noCredits', question };
  // The Worker ran out of time. So does she, a moment later, and then she apologises.
  if (response.status === 504) return null;
  if (!response.ok) return { type: 'failed', question };
  return { type: 'answered', question, answer: await response.json() };
}
