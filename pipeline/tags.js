// Emotion tags: how a line is to be said. Claude suggests them for a script whose wording is final, and a
// person approves each. Only Bulbul v4 Pro takes them, in front of the text.
import { AJJI } from '../shared/ajji.js';
import { BadLine, inEnglish, oneOf } from './plain-lines.js';

/** @typedef {import('./books.js').Book} Book */
/** @typedef {import('./script.js').OpenScript} OpenScript */
/** @typedef {import('./script.js').ScriptLine} ScriptLine */
/** @typedef {keyof typeof TAGS} Tag */
/** @typedef {{ line: ScriptLine, tag: Tag, why: string }} Suggested */

/**
 * The tags that may be used. Sarvam publishes no list for v4 Pro. `isSeen` when a request with it is known
 * to have worked: that was `<happy>`, on 28 December 2026. The others were only listened to when Ajji's
 * voice was chosen (issue 6), so the review page asks for a careful ear.
 */
export const TAGS = {
  happy: { isSeen: true, for: 'delight, a joke, pride in somebody' },
  sad: { isSeen: false, for: 'grief or loss, said quietly' },
  whisper: { isSeen: false, for: 'a secret, or what is told close to the ear' },
  angry: { isSeen: false, for: 'indignation at an injustice, and her stubborn arguing' },
};
const names = /** @type {Tag[]} */ (Object.keys(TAGS));

/** At most one line in five has a tag. */
const ONE_IN = 5;
/** @param {number} lines */
export const mostTags = (lines) => Math.floor(lines / ONE_IN);

/** What Pro is given to say. @param {string} kn @param {Tag | null} tag */
export const withTag = (kn, tag) => (tag ? `<${tag}> ${kn}` : kn);

/**
 * @param {Book} book @param {number} episode @param {OpenScript} view
 * @param {{ line: ScriptLine, made: import('./second-review.js').TagMade | null }[]} tags Every line. Those with nothing made yet are asked about.
 * @returns {import('./claude-work.js').Work<Suggested | { count: number }>}
 */
export function tagsWork(book, episode, view, tags) {
  const wanted = new Map(tags.filter((t) => !t.made).map((t, i) => [`L${i + 1}`, t.line]));
  const labels = new Map([...wanted].map(([label, line]) => [line.id, label]));
  const made = new Map(tags.map((t) => [t.line.id, t.made?.tag ?? null]));
  const room = Math.max(0, mostTags(tags.length) - [...made.values()].filter(Boolean).length);
  return {
    name: 'tags',
    episode,
    title: `Emotion tags for episode ${episode} of ${book.settings.title.en}`,
    load: `load-tags ${book.name} ${episode}`,
    instructions: `## Your task

${AJJI.calledBy.en}, a storytelling grandmother of 72, tells the true life of ${book.settings.woman.en} to one listener. A voice model will speak her script, one line at a time. It speaks every line warmly and calmly by itself. An emotion tag changes how one whole line sounds. Choose the few lines where that would help.

Of the ${wanted.size} lines marked L, **tag at most ${room}**. Fewer is better: a tag works because the lines around it have none. The project owner listens to each and approves it.

## The tags

| Tag | For |
| --- | --- |
${names.map((tag) => `| ${tag} | ${TAGS[tag].for} |`).join('\n')}

There are no others.

## Rules

1. Tag a line only when a grandmother telling it aloud would really change her voice there. If the words already carry the feeling, leave it.
2. The feeling is **hers**, as she tells it. She is not acting the people of the story.
3. When something painful is told, she is plain and quiet. Never use happy or angry to make pain more dramatic, and never make a joke of it.
4. Not two lines in a row with the same tag, unless both need it.
5. Look at the moment and the lines around it with special care. No tag at all is often strongest there.

## The form of each line

\`\`\`
TAG | L12 | happy | in English, why
DONE | how many TAG lines there are
\`\`\`

The last line is always DONE, also when there is no tag: \`DONE | 0\`.`,
    input: view.parts.flatMap((part) => [
      `=== ${part.scene ? `SCENE ${part.label}. Where: ${part.scene.place.en}. What she does: ${part.scene.action.en}` : part.label.toUpperCase()}${part.isAdult ? ' (painful: adult content)' : ''}`,
      ...part.lines.map((l) => `${labels.get(l.id) ?? '-'} | ${{ book: 'BOOK', aside: 'ASIDE', dramatised: 'IMAGINED' }[l.type]}${l.job === 'moment' ? ', THE MOMENT' : ''}${made.get(l.id) ? `, already ${made.get(l.id)}` : ''} | ${l.kn}`),
      '',
    ]),
    kinds: {
      TAG: (label, tag, why) => {
        const line = wanted.get(label);
        if (!line) throw new BadLine(`"${label}" is not a line to tag`);
        return { line, tag: oneOf(tag.replace(/^<|>$/g, ''), names), why: inEnglish(why, 'the reason') };
      },
      DONE: (count) => {
        if (!/^\d+$/.test(count)) throw new BadLine('DONE needs the number of tags');
        return { count: Number(count) };
      },
    },
    faults(lines) {
      const suggested = lines.filter((l) => 'tag' in l);
      const ends = lines.filter((l) => 'count' in l);
      const twice = [...wanted].filter(([, line]) => suggested.filter((s) => s.line === line).length > 1).map(([label]) => label);
      return [
        ...twice.map((label) => `${label} has more than one tag`),
        ...(ends.length !== 1 ? ['There must be one DONE line, at the end'] : ends[0].count !== suggested.length ? [`DONE says ${ends[0].count}, but there are ${suggested.length} good TAG lines`] : []),
        ...(suggested.length > room ? [`${suggested.length} lines are tagged, and at most ${room} may be: one line in ${ONE_IN} of the whole script`] : []),
      ];
    },
  };
}
