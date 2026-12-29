// One clip in Ajji's voice: v4 Pro, or v4 Flash without emotion tags once Sarvam says that Pro itself is
// not to be had, or when the owner chose it.
import { bytesOf, SarvamError } from '../shared/sarvam.js';
import { VOICE } from '../shared/voice.js';
import { Refusal } from './files.js';
import { hasSpeech, samplesOf } from './sound.js';

export const PRO = 'bulbul:v4-pro';
export const FLASH = 'bulbul:v4-flash';
/** @typedef {typeof PRO | typeof FLASH} Model */

/** For one command, which goes on with v4 Flash once Pro is gone. @param {(line: string) => void} print @param {boolean} isFlash */
export function speaking(print, isFlash) {
  let isProGone = isFlash;
  /**
   * @param {import('../shared/sarvam.js').Sarvam} sarvam
   * @param {{ pro: string, flash: string, whose: string }} text What each model is to say, and whose words they are, such as "line 4k…".
   * @returns {Promise<{ bytes: Uint8Array, model: Model, said: string }>}
   */
  return async function speak(sarvam, { pro, flash, whose }) {
    /** @param {Model} model @param {string} said */
    const voice = async (model, said) => {
      const bytes = bytesOf(await sarvam.speak({ model, text: said, ...VOICE }));
      if (!hasSpeech(samplesOf(bytes))) throw new Refusal(`Sarvam sent only silence for ${whose}. What had arrived is saved, so running this again goes on from there.`);
      return { bytes, model, said };
    };
    if (!isProGone) {
      try {
        return await voice(PRO, pro);
      } catch (error) {
        if (error instanceof SarvamError && error.retryable) print('If v4 Pro stays out of reach, --flash voices the rest with v4 Flash, without emotion tags.');
        if (!isUnavailable(error)) throw error;
        if (!isProGone) print(`WARNING: Sarvam says that v4 Pro is not available (${/** @type {Error} */ (error).message}). The rest is voiced with v4 Flash, without emotion tags.`);
        isProGone = true;
      }
    }
    return voice(FLASH, flash);
  };
}

/**
 * Whether Sarvam refuses v4 Pro itself, and not the key, the text or for want of credits. A service that is
 * busy or down is no reason to change her voice in the middle of an episode: then the command stops, and
 * `--flash` is the owner's own decision. Asked for a model that doesn't exist, Sarvam answers 400 with
 * "- model: Input should be …". A text it refuses may name the model too, and must not change her voice.
 * @param {unknown} error
 */
function isUnavailable(error) {
  if (!(error instanceof SarvamError) || error.service !== PRO || error.code === 'invalid_api_key_error') return false;
  if (error.status === 404) return true;
  return (error.kind === 'bad-key' || error.kind === 'refused') && /^\W*model:|(model|v4-pro)\b.*(not found|not available|unavailable|not supported|no longer|deprecated)|access|permission/im.test(`${error.code ?? ''} ${error.detail ?? ''}`);
}
