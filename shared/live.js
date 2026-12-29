// What the app and the Worker agree on when a listener speaks to Ajji.

/** @typedef {import('./published.js').RecordingKind} RecordingKind */
/** @typedef {import('./published.js').Passage & { unchecked: boolean }} AnswerPassage `unchecked`: used only in answers, so nobody has checked its translation. */
/**
 * A line written for this listener, with its voice. `line` is as in an episode file, without an ID.
 * @typedef {object} VoicedLine
 * @property {{ type: 'book', kn: string, en: string | null, passages: AnswerPassage[] } | { type: 'aside', kn: string, en: string | null }} line
 *   Without its caption when that couldn't be made in time.
 * @property {string} mp3 Its voice, in base64.
 * @property {number} seconds About how long it is.
 */
/**
 * What Ajji says back: any version of a shared recording, or lines of her own, said in order.
 * `not-heard` is the one that asks the listener to say it again.
 * `asked` is what the listener was heard to ask. The phone sends it back with the next question, because
 * the Worker keeps nothing.
 * `replied` says that it is a reaction: what the listener said was taken for a reply to Ajji's question.
 * `helpline` says that they told her they want to die, so the phone shows where help is.
 * @typedef {({ recording: RecordingKind } | { lines: VoicedLine[] }) & { asked?: string, replied?: true, helpline?: true }} Answered
 */

/**
 * What came of saying a name: the name in Kannada letters, her saying it back, and her greeting with it,
 * which the phone keeps until the listener says that the name is right. Without a name nothing could be
 * made out, or nothing that she would call anybody. `opening` is null when it couldn't be voiced in time.
 * @typedef {{ name: string, said: VoicedLine, opening: VoicedLine | null } | { name: null }} NameHeard
 */

/** Listening stops by itself after this many seconds. Sarvam takes 30 at most. */
export const LONGEST_SPEECH = 25;

/** From sending the recording. Then she apologises and goes on. */
export const GIVE_UP_AFTER = 10;

/** The most characters of the previous question and answer that are sent with the next one. */
export const LONGEST_PREVIOUS = { question: 500, answer: 1000 };

/** The largest recording taken, in bytes: 25 seconds from a phone that ignores the bit rate asked for. */
export const LARGEST_RECORDING = 1_000_000;

/**
 * What phones record, the best first: the type to ask for, the type to send, and its file extension.
 * Android gives WebM and an iPhone MP4.
 */
export const recordingTypes = [
  { ask: 'audio/webm;codecs=opus', type: 'audio/webm', extension: 'webm' },
  { ask: 'audio/mp4', type: 'audio/mp4', extension: 'mp4' },
  { ask: 'audio/ogg;codecs=opus', type: 'audio/ogg', extension: 'ogg' },
];
