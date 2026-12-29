// The plain version: the same story, written by the same model from one simple prompt in one attempt. The
// prompt says nothing of plans, checks or kinds of line, and it is not made bad on purpose: it is what
// somebody would write who has no harness.
//
// The answer is used as it came. The program only leaves out what can't be voiced, and refuses only what
// can't be counted line by line. Then nothing but the line breaks may change.
import { limits } from '../../shared/prices.js';
import { finishWork, readAnswer } from '../claude-work.js';
import { Refusal } from '../files.js';
import { TARGET } from '../script.js';
import { PRO } from '../voice.js';
import { save } from './files.js';

/** @typedef {import('./files.js').Chosen} Chosen */

/** @param {Chosen} open @returns {import('../claude-work.js').Work<any>} */
export function plainWork({ book, episode, choice }) {
  const { title, woman, edition } = book.settings;
  return {
    // Whoever writes it sees this name in the path, so it says nothing of a comparison.
    name: 'story',
    episode,
    title: `A story from ${title.en}`,
    load: `compare ${book.name} ${episode}`,
    instructions: `Write a story that Ajji, a Kannada grandmother, tells aloud to one listener, in spoken Kannada. It is about ${woman.kn} (${woman.en}), and is based on the sentences in the file above. They come from the book "${title.kn}" (${title.en}) by ${edition.author.kn}, where "I" is ${woman.en}.

Make it about 20 minutes long when it is spoken, which is about ${TARGET.lines} sentences.`,
    input: choice.sentences.map((s) => s.kn),
    answerForm: `- UTF-8 text with only the story in it, one spoken sentence on each line.
- Write the words yourself. Don't make them with a script or another model.`,
    kinds: {},
    faults: () => [],
  };
}

/** What could never be said aloud, or would only change how it is said. */
const TAG = /<[^<>]*>\s*/g;
/** Without what Markdown or a list would add. @param {string} line */
const bare = (line) => line.replace(/\*\*/g, '').replace(/^\s*(?:#+\s+|>\s+|[-*•]\s+|\d+[.)]\s+)/, '').replace(TAG, '').trim();
/** @param {string} text */
const words = (text) => text.normalize('NFC').replace(/\s+/g, '');

/** Loads Claude's one attempt. @param {import('../run.js').Context} context @param {Chosen} open */
export async function loadPlain({ print, clock }, open) {
  const { book, episode, first } = open;
  const work = plainWork(open);
  const answer = await readAnswer(book, work);
  const at = new Date(clock.now()).toISOString();
  if (!/\p{Script=Kannada}/u.test(answer)) throw new Refusal('Nothing was loaded. The answer has no Kannada in it, so there is nothing to voice or count. This does not use up the one attempt.');
  if (first && words(first.answer) !== words(answer)) {
    throw new Refusal(`Nothing was loaded. The plain version has one attempt, and its words are no longer those Claude first wrote. They are in ${open.folder}. Put them back, and change only the line breaks.`);
  }

  const read = answer.normalize('NFC').split('\n').map((text, i) => ({ number: i + 1, text: text.trim(), kn: bare(text) })).filter((l) => l.text);
  const kept = read.filter((l) => /\p{Script=Kannada}/u.test(l.kn));
  const most = limits.speakCharacters[PRO];
  const tooLong = kept.filter((l) => [...l.kn].length > most);
  if (tooLong.length) {
    if (!first) await save(book, episode, 'first-answer', { at, answer });
    throw new Refusal(`Nothing was loaded. A line is voiced and counted as one sentence, and can have ${most} characters:
${tooLong.map((l) => `  - line ${l.number} has ${[...l.kn].length} characters`).join('\n')}
Put each sentence on a line of its own, and change no word: this was the one attempt. Then run this again.`);
  }

  const leftOut = read.filter((l) => !kept.includes(l)).map((l) => l.text);
  const tags = kept.flatMap((l) => l.text.match(TAG) ?? []).map((tag) => tag.trim());
  await save(book, episode, 'plain', { at, answer, lines: kept.map(({ kn }) => ({ kn })), leftOut, tags, isRebroken: first !== null });
  await finishWork(book, work);
  print(`Loaded the plain version as Claude wrote it: ${kept.length} line${kept.length === 1 ? '' : 's'}. This was its one attempt.`);
  if (leftOut.length) print(`Left out ${leftOut.length} line${leftOut.length === 1 ? '' : 's'} without a Kannada word, which can't be voiced:\n${leftOut.map((l) => `  ${l}`).join('\n')}`);
  if (tags.length) print(`Took out ${tags.join(', ')}, since the plain version is voiced without tags.`);
}
