// What Claude is asked about the lines Prism flagged, and how its answer is read. Prism doubts many true
// lines, only because they are in homely words. So Claude first asks whether a line is wrong at all, and
// changes only those that are.
import { AJJI } from '../shared/ajji.js';
import { COPIED_RUN } from '../shared/kannada.js';
import { BadLine, inEnglish, inKannada, sentenceIds } from './plain-lines.js';
import { LONGEST, viewOf } from './script.js';
import { wordTable } from './word-list.js';

/** @typedef {import('./books.js').Book} Book */
/** @typedef {import('./script.js').OpenScript} OpenScript */
/** @typedef {import('./script.js').Script} Script */
/** @typedef {import('./checks.js').CheckedLine} CheckedLine */
/** @typedef {import('./checks.js').Said} Said */
/** @typedef {{ flagged: CheckedLine, verdict: import('./checks.js').Verdict['verdict'], why: string, now: Said | null }} Judged */

const kinds = { book: 'BOOK', aside: 'ASIDE', dramatised: 'IMAGINED' };

/** @param {Book} book @param {number} episode @param {OpenScript} view @param {CheckedLine[]} flagged @returns {import('./claude-work.js').Work<Judged>} */
export function recheckWork(book, episode, view, flagged) {
  const { story } = view.open;
  const byLabel = new Map(flagged.map((l, i) => [`L${i + 1}`, l]));
  /** What a line may cite: the sentences of its scene. Outside the scenes, those on the pages it cites. @param {CheckedLine} l */
  const mayCite = ({ line, part }) => {
    if (part.scene) return part.sentences;
    const pages = new Set(line.sentences.map((id) => story.sentences.get(id)?.page));
    return part.sentences.filter((id) => pages.has(story.sentences.get(id)?.page) || line.sentences.includes(id));
  };
  /** @param {string} label */
  const lineAt = (label) => {
    const found = byLabel.get(label);
    if (!found) throw new BadLine(`"${label}" is not a flagged line`);
    return found;
  };
  /** @param {string} why */
  const reason = (why) => inEnglish(why, 'the reason');

  return {
    name: 'recheck',
    episode,
    title: `Flagged lines of episode ${episode} of ${book.settings.title.en}`,
    load: `load-recheck ${book.name} ${episode}`,
    instructions: instructions(book, view, flagged),
    input: material(view, byLabel, mayCite),
    kinds: {
      KEEP: (label, why) => ({ flagged: lineAt(label), verdict: 'keep', why: reason(why), now: null }),
      UNSURE: (label, why) => ({ flagged: lineAt(label), verdict: 'unsure', why: reason(why), now: null }),
      FIX: (label, ids, kn, why) => {
        const found = lineAt(label);
        const { type, kn: old, sentences } = found.line;
        if (!kn) throw new BadLine('the line is blank');
        const isBook = !/^[-–—]?$/.test(ids);
        if (!isBook && type === 'book') throw new BadLine('a BOOK line needs the IDs of the sentences behind it');
        /** @type {Said} */
        const now = { type: isBook ? 'book' : type, kn: inKannada(kn, 'the line'), sentences: isBook ? story.whole(sentenceIds(ids, mayCite(found))) : [] };
        if (now.kn === old && now.type === type && now.sentences.join() === sentences.join()) throw new BadLine('it changes nothing. If the line is right, write KEEP');
        return { flagged: found, verdict: 'fix', why: reason(why), now };
      },
    },
    faults(judged) {
      const labels = [...byLabel].map(([label, l]) => ({ label, count: judged.filter((j) => j.flagged === l).length }));
      const faults = labels.flatMap(({ label, count }) => (count === 1 ? [] : [count ? `${label} has ${count} answers, and needs one` : `${label} has no good answer`]));
      if (faults.length) return faults;
      // What the program would refuse in a draft, it refuses here, unless it was there before.
      const before = new Set(view.notices.map((n) => `${n.line} ${n.text}`));
      const { notices } = viewOf(book, view.open, withFixes(view.script, judged), view.approvals, view.words);
      return notices.flatMap((n) => {
        if (n.level !== 'fault' || before.has(`${n.line} ${n.text}`)) return [];
        const label = [...byLabel].find(([, l]) => l.line.id === n.line)?.[0];
        return [label ? `${label}: ${n.text}` : n.text];
      });
    },
  };
}

/** The script with Claude's fixes in it. @param {Script} script @param {Judged[]} judged @returns {Script} */
export function withFixes(script, judged) {
  const now = structuredClone(script);
  const fixes = new Map(judged.flatMap((j) => (j.now ? [[j.flagged.line.id, j.now]] : [])));
  for (const { lines } of Object.values(now.parts)) for (const line of lines) if (fixes.has(line.id)) Object.assign(line, fixes.get(line.id), { drafted: fixes.get(line.id)?.kn });
  return now;
}

/** @param {string[]} items */
const bullets = (items) => items.map((item) => `- ${item}`).join('\n');

/** @param {Book} book @param {OpenScript} view @param {CheckedLine[]} flagged */
function instructions({ settings: { title, woman } }, { words }, flagged) {
  /** @param {import('./script.js').ScriptLine['type']} type */
  const has = (type) => flagged.some((l) => l.line.type === type);
  return `## Your task

A program doubted ${flagged.length} line${flagged.length === 1 ? '' : 's'} of a script that ${AJJI.calledBy.en}, a storytelling grandmother, tells one listener in spoken Kannada. The book is "${title.kn}" (${title.en}), the life of ${woman.kn} (${woman.en}), and "I" in it is normally her. Compare each doubted line with the book's sentences, and say whether it is wrong.

**The program is often mistaken.** It doubts many true lines only because they say a thing the way people say it at home and the book is in literary Kannada. A true line must stay exactly as it is: never reword one to sound more like the book, to be safer, or to please the program.

For each line, one of:

- **KEEP:** everything it says is in the sentences, or follows directly from them. Other words for the same thing, a name in place of "I" or "she", and leaving things out are all fine.
- **FIX:** it is really wrong. It adds or changes a person, thing, place, time, number, reason, feeling, speech or action, or it cites the wrong sentences. Change as little as you can, and keep her way of talking. If only the citation is wrong, give the right IDs and the same words.
- **UNSURE:** you can't tell, or it can't be put right by itself. A person will decide.
${has('aside') || has('dramatised') ? `
Some doubted lines are not BOOK lines:
${has('aside') ? '\n- **ASIDE:** Ajji\'s own reaction, opinion, joke or talk to the listener. It is wrong if it says something about the woman, the people around her, her life or how people lived then. If the book supports that, FIX can make it a BOOK line by giving IDs.' : ''}${has('dramatised') ? '\n- **IMAGINED:** one small detail of sense or setting, such as light, weather or a smell, that she says aloud she is imagining. It is wrong if she tells it as if it were known, or if it holds an event, a person, a cause, speech, a thought or a feeling.' : ''}
` : ''}
The lines just before and after are there so that you can tell whom "she" means. Don't answer about them.

## If you change a line

How she speaks:

${bullets(AJJI.speech)}

- One spoken sentence of one kind, in Kannada letters only, of at most ${LONGEST} characters.
- ${COPIED_RUN} of the book's words in a row, outside a quote, is flagged as copying.
- Cite the fewest sentences that support the whole line.
${words.length ? `\n${wordTable(words)}` : ''}
## The form of each line

One for every doubted line, ${flagged.length} in all:

\`\`\`
KEEP | L1 | in English, where the book says it
FIX | L2 | IDs of the sentences behind it | the whole new line in Kannada | in English, what was wrong
UNSURE | L3 | in English, what a person should look at
\`\`\`

- IDs are written like \`12.3\` or \`12.3, 12.5\` or \`12.3-12.5\`, and come from the sentences given with the line. For an ASIDE or IMAGINED line that stays one, write \`-\` instead.
- Keep each reason to one short sentence. The project owner reads it beside the line.`;
}

/** @param {OpenScript} view @param {Map<string, CheckedLine>} byLabel @param {(l: CheckedLine) => string[]} mayCite */
function material({ open: { story }, parts }, byLabel, mayCite) {
  const spoken = parts.flatMap((p) => p.lines);
  return parts.flatMap((part) => {
    const mine = [...byLabel].filter(([, l]) => l.part === part);
    if (!mine.length) return [];
    const ids = story.inBookOrder([...new Set(mine.flatMap(([, l]) => mayCite(l)))]);
    return [
      `=== ${part.scene ? `SCENE ${part.label}. Where: ${part.scene.place.en}. What she does: ${part.scene.action.en}` : part.label.toUpperCase()}`,
      ...(ids.length ? ["THE BOOK'S SENTENCES", ...ids.map((id) => `${id} | ${story.sentences.get(id)?.kn}`)] : []),
      ...mine.flatMap(([label, { line, before, fails, doubtful }]) => [
        '',
        ...before.map((kn) => `just before: ${kn}`),
        `${label} | ${kinds[line.type]} | ${line.sentences.join(', ') || '-'} | ${line.kn}`,
        ...spoken.slice(spoken.indexOf(line) + 1).slice(0, 1).map((l) => `just after: ${l.kn}`),
        `Doubted because: ${fails.includes('own') ? 'it may say something as a fact' : fails.includes('word') ? `the sentences may not say ${doubtful.map((w) => `"${w}"`).join(' or ')}` : 'the sentences may not support all of it'}`,
      ]),
      '',
    ];
  });
}
