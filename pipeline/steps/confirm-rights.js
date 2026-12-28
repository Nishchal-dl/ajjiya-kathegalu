// The project owner confirms that the book may be published. Only then do its words enter the repo.
import { Refusal } from '../files.js';
import { saysYes } from '../paid.js';

/** @type {import('../steps.js').Step} */
export default {
  name: 'confirm-rights',
  needs: ['read'],
  summary: 'The owner confirms the book may be published, and its text moves from work/ to books/',
  // No `--yes`: a person has to type it.
  options: {},

  async run({ print, ask }, book) {
    if (book.rights === 'confirmed') return print(`The rights were already confirmed. The text is in ${book.at()}.`);
    const { title, edition } = book.settings;
    print(`${title.kn} (${title.en}), ${edition.name.en}, by ${edition.author.en}`);
    if (edition.translation) print(`Kannada translation by ${edition.translation.translator.en}, from ${edition.translation.from.en}`);
    print('This moves its text to books/, which is PUBLIC once pushed, and lets its text and page photos be published.');
    if (edition.translation) print('A translation needs the rights to the original and to the translation.');
    if (!saysYes(await ask('Type "yes" if this text and photos of its pages may be published: '))) {
      throw new Refusal('Not confirmed. Nothing was moved.');
    }
    await book.confirmRights();
    print(`Confirmed. The text is in ${book.at()}.`);
  },

  status(book) {
    if (book.rights === 'confirmed') return { state: 'done' };
    const note = book.rights === 'none' ? 'say whether the book may be published' : 'the title or edition has changed since the rights were confirmed';
    return { state: 'waiting', note };
  },
};
