// The published files of one episode, as the Worker reads them.
import { liveKeys, spokenLines } from '../shared/published.js';

/** @typedef {import('../shared/published.js').AnswerFile} AnswerFile */
/** @typedef {import('../shared/published.js').BookFile} BookFile */
/** @typedef {import('../shared/published.js').EpisodeFile} EpisodeFile */
/** @typedef {{ sentences: AnswerFile['sentences'], lifeMap: import('../shared/published.js').LifeMapEntry[] }} Material What there is to answer from. */

/**
 * Null when there is no such episode.
 * @param {WorkerEnv} env @param {string} book @param {number} number
 * @returns {Promise<{ book: BookFile, episode: EpisodeFile, answers: () => Promise<AnswerFile> } | null>}
 */
export async function findEpisode(env, book, number) {
  /** @param {string} key */
  const read = async (key) => (await env.FILES.get(key))?.json();
  const bookFile = /** @type {BookFile | undefined} */ (await read(liveKeys.book(book)));
  const link = bookFile?.episodes.find((e) => e.episode === number);
  const episode = link && /** @type {EpisodeFile | undefined} */ (await read(link.file));
  if (!bookFile || !episode) return null;
  return {
    book: bookFile,
    episode,
    async answers() {
      const file = await read(link.answerFile);
      if (!file) throw new Error('The answer file is missing');
      return /** @type {AnswerFile} */ (file);
    },
  };
}

/**
 * Parts what the listener may know by a line from what they may not. Only `told` may ever reach
 * whatever writes for them. `elsewhere` is what the book has and neither this episode nor a later one
 * tells, so she can't say that it is coming, or that the book is silent. Null when the episode has no such line.
 *
 * A scene counts once its last line was heard, because a scene can end with the moment. Before that,
 * only the sentences count that a line they heard shows as its passage.
 * @param {EpisodeFile} episode @param {AnswerFile} answers @param {string} line The furthest line heard.
 * @returns {{ told: Material, later: Material, elsewhere: Material } | null}
 */
export function partAt(episode, answers, line) {
  const lines = spokenLines(episode);
  const place = lines.findIndex(({ id }) => id === line);
  if (place < 0) return null;
  const heard = lines.slice(0, place + 1);
  const ids = new Set(heard.map(({ id }) => id));
  const scenes = new Set(episode.acts.flatMap((act) => act.scenes.filter((scene) => scene.lines.every(({ id }) => ids.has(id))).map(({ id }) => id)));
  const shown = new Set(heard.flatMap((one) => (one.type === 'book' ? one.passages.map(({ scan, kn }) => `${scan} ${kn}`) : [])));

  const { people, places, timeline, moments } = answers.lifeMap;
  const map = [...people, ...places, ...timeline, ...moments];
  const sentenceTold = (/** @type {AnswerFile['sentences'][number]} */ s) => scenes.has(s.from) || shown.has(`${s.scan} ${s.kn}`);
  const entryTold = (/** @type {typeof map[number]} */ entry) => entry.from !== null && scenes.has(entry.from);
  const isElsewhere = (/** @type {typeof map[number]} */ entry) => entry.from === null && !entry.isComing;
  return {
    told: { sentences: answers.sentences.filter(sentenceTold), lifeMap: map.filter(entryTold) },
    later: { sentences: answers.sentences.filter((s) => !sentenceTold(s)), lifeMap: map.filter((entry) => !entryTold(entry) && !isElsewhere(entry)) },
    elsewhere: { sentences: [], lifeMap: map.filter(isElsewhere) },
  };
}
