// The one word list for all books: `books/word-list.json`, the everyday words Ajji uses in place of
// bookish ones. Claude is given it whenever it writes, and so are the live answers.
import { join } from 'node:path';
import * as v from 'valibot';
import { readJson, Refusal } from './files.js';

const word = v.pipe(v.string(), v.trim(), v.minLength(1, 'must not be blank'));
const WordList = v.strictObject({
  words: v.array(v.strictObject({ say: word, not: word, en: word })),
});

/** Empty when there is no list yet. @param {string} root @returns {Promise<v.InferOutput<typeof WordList>['words']>} */
export async function readWordList(root) {
  const path = join(root, 'books', 'word-list.json');
  const file = await readJson(path);
  if (!file) return [];
  const checked = v.safeParse(WordList, file);
  if (checked.success) return checked.output.words;
  throw new Refusal(`${path} needs correcting:\n${checked.issues.map((issue) => `  ${v.getDotPath(issue)}: ${issue.message}`).join('\n')}`);
}
