// A person chooses each episode's moment on the review page, and approves the list once per book.
import { existsSync } from 'node:fs';
import { listApproval, readChoices } from '../choices.js';
import { bookSentences, LIFE_MAP } from '../life-map.js';
import { openReview } from '../review/server.js';

/** @type {import('../steps.js').Step} */
export default {
  name: 'choose',
  needs: ['map'],
  summary: "Open the review page, where you choose each episode's moment and approve the list",
  options: {},

  run: (context, book) => openReview(context, `choose/${book.name}`),

  async status(book) {
    if (!existsSync(book.at(LIFE_MAP))) return { state: 'to do' };
    const choices = await readChoices(book);
    const { episodes } = choices;
    if (!episodes.length) return { state: 'waiting', note: "choose each episode's moment" };
    const words = new Map((await bookSentences(book)).map((s) => [s.id, s.kn]));
    const approval = await listApproval(book, choices, words);
    if (approval !== 'approved') {
      return { state: 'waiting', note: approval === 'none' ? `approve the list of ${episodes.length} episodes` : 'the episode list has changed since it was approved' };
    }
    // One each, so that a later step refuses an episode that isn't in the list.
    return episodes.map(({ episode, moment, core }) => ({ state: 'done', episode, note: `page ${moment.page}: ${core?.what}` }));
  },
};
