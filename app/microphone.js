// Records the listener. The microphone is opened only when they asked for it, and is closed after every
// recording, so the phone never shows it in use while she tells the story.
import { recordingTypes } from '../shared/live.js';

/** Speech needs no more, and a small recording is sent quickly. A phone may ignore it. */
const BITS_PER_SECOND = 32_000;

/** @typedef {{ sound: Blob, seconds: number }} Recorded */

/** Why there is no recording: the listener or the phone refused, or there is nothing to record with. */
export class NoMicrophone extends Error {
  /** @param {import('./playback.js').NoMicrophone} why */
  constructor(why) {
    super(why);
    this.why = why;
  }
}

/**
 * Opens the microphone and starts recording. The phone may ask the listener first.
 * @param {{ onBroken: () => void, signal: AbortSignal }} options `onBroken`: the phone took the
 *   microphone away, such as for a call. Aborting closes it and throws the recording away.
 * @returns {Promise<{ finish(): Promise<Recorded> }>}
 */
export async function record({ onBroken, signal }) {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new NoMicrophone('missing');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }).catch((error) => {
    throw new NoMicrophone(['NotAllowedError', 'SecurityError'].includes(error?.name) ? 'refused' : 'missing');
  });
  const close = () => stream.getTracks().forEach((track) => track.stop());
  // They changed their mind while the phone was asking.
  if (signal.aborted) {
    close();
    throw signal.reason;
  }
  signal.addEventListener('abort', close, { once: true });

  try {
    const wanted = recordingTypes.find(({ ask }) => MediaRecorder.isTypeSupported(ask));
    const recorder = new MediaRecorder(stream, { mimeType: wanted?.ask, audioBitsPerSecond: BITS_PER_SECOND });
    /** @type {Blob[]} */
    const parts = [];
    recorder.addEventListener('dataavailable', ({ data }) => void (data.size > 0 && parts.push(data)));
    const stopped = new Promise((resolve) => recorder.addEventListener('stop', resolve, { once: true }));
    recorder.start();
    const started = performance.now();
    let finishing = false;
    const broken = () => void (finishing || signal.aborted || onBroken());
    stream.getAudioTracks()[0].addEventListener('ended', broken);
    recorder.addEventListener('error', broken);

    return {
      async finish() {
        finishing = true;
        const seconds = (performance.now() - started) / 1000;
        if (recorder.state !== 'inactive') recorder.stop();
        // At once: while it is open, an iPhone plays her voice quietly, as in a call.
        close();
        await stopped;
        // What the phone really recorded, which may not be what was asked for.
        return { sound: new Blob(parts, { type: parts[0]?.type || recorder.mimeType }), seconds };
      },
    };
  } catch {
    // It says that it can record, but can't.
    close();
    throw new NoMicrophone('missing');
  }
}
