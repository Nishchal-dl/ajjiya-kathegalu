// The one word list for all books: `books/word-list.json`, the everyday words Ajji uses in place of
// bookish ones. Claude is given it whenever it writes, and so are the live answers.
import { join } from 'node:path';
import * as v from 'valibot';
import { readJson, Refusal, writeJson } from './files.js';

const word = v.pipe(v.string(), v.trim(), v.minLength(1, 'must not be blank'));
const kannada = v.pipe(word, v.regex(/\p{Script=Kannada}/u, 'must be in Kannada'));
export const Word = v.strictObject({ say: kannada, not: kannada, en: word });
const WordList = v.strictObject({ words: v.array(Word) });
/** @typedef {v.InferOutput<typeof Word>} Word */

/** @param {string} root */
const fileOf = (root) => join(root, 'books', 'word-list.json');

/** Empty when there is no list yet. @param {string} root @returns {Promise<Word[]>} */
export async function readWordList(root) {
  const path = fileOf(root);
  const file = await readJson(path);
  if (!file) return [];
  const checked = v.safeParse(WordList, file);
  if (checked.success) return checked.output.words;
  throw new Refusal(`${path} needs correcting:\n${checked.issues.map((issue) => `  ${v.getDotPath(issue)}: ${issue.message}`).join('\n')}`);
}

/** Adds a correction, or changes what to say in place of a word that is already there. @param {string} root @param {Word} added */
export async function addWord(root, added) {
  if (added.say === added.not) throw new Refusal('Both words are the same.');
  const words = await readWordList(root);
  if (words.some((w) => w.not === added.say)) throw new Refusal(`The list already says not to use ${added.say}.`);
  const at = words.findIndex((w) => w.not === added.not);
  await writeJson(fileOf(root), { words: at < 0 ? [...words, added] : words.with(at, added) });
}

/** For Claude's instructions. Empty when there is no word yet. @param {Word[]} words */
export const wordTable = (words) =>
  words.length ? `## Word list\n\nAlways use the word on the left.\n\n| Say | Not | Meaning |\n| --- | --- | --- |\n${words.map((w) => `| ${w.say} | ${w.not} | ${w.en} |`).join('\n')}\n` : '';
