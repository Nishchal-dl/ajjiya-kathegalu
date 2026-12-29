// What Claude is asked when it drafts an episode's script, or one part of it, and how its answer is read.
import { AJJI } from '../shared/ajji.js';
import { COPIED_RUN } from '../shared/kannada.js';
import { QUESTIONS } from '../shared/published.js';
import { BadLine, inKannada, sentenceIds } from './plain-lines.js';
import { asidesIn, ASIDES, jobs, LONGEST, percent, TARGET, viewOf, withDraft } from './script.js';
import { wordTable } from './word-list.js';

/** @typedef {import('./books.js').Book} Book */
/** @typedef {import('./script.js').OpenScript} OpenScript */
/** @typedef {OpenScript['parts'][number]} Part */
/** @typedef {import('./script.js').Job} Job */
/** @typedef {import('./script.js').Drafted & { part: string }} DraftLine */

const ACTS = [
  { job: 'What she wants', ends: 'a question of yours to the listener' },
  { job: 'It gets harder', ends: 'a hook: something open that makes the listener stay' },
  { job: 'Builds to the moment', ends: 'a question of yours, and then the moment itself' },
  { job: 'What the moment changed', ends: 'whatever shows best how she is now' },
];

/**
 * @param {Book} book @param {number} episode @param {OpenScript} view @param {Part[]} chosen What to write. @param {{ only: string | undefined, replace: boolean | undefined }} asked
 * @returns {import('./claude-work.js').Work<DraftLine>}
 */
export function draftWork(book, episode, view, chosen, { only, replace }) {
  const { settings } = book;
  const isWhole = !only;
  const load = ['load-draft', book.name, episode, only && `--only ${only}`, replace && '--replace'].filter(Boolean).join(' ');
  const byLabel = new Map(chosen.map((p) => [p.label, p]));
  /** @param {string} label */
  const partAt = (label) => {
    const part = byLabel.get(label);
    if (!part) throw new BadLine(`"${label}" is not a part to write. Write one of: ${[...byLabel.keys()].join(', ')}`);
    return part;
  };
  /** @param {string} field */
  const spoken = (field) => {
    if (!field) throw new BadLine('the line is blank');
    return inKannada(field, 'the line');
  };
  /** Both halves of a sentence that runs over a page, if one is cited. @param {Part} part @param {string} field */
  const cited = (part, field) => view.open.story.whole(sentenceIds(field, part.sentences));
  /** @param {Job} job @returns {(label: string, kn: string) => DraftLine} */
  const saying = (job) => (label, kn) => ({ part: partAt(label).key, type: 'aside', kn: spoken(kn), sentences: [], job });

  return {
    name: isWhole ? 'draft' : `draft/${only}`,
    episode,
    title: `${isWhole ? 'Script' : `Part ${only} of the script`} for episode ${episode} of ${settings.title.en}`,
    load,
    instructions: instructions(book, view, chosen),
    input: material(view, chosen),
    kinds: {
      BOOK: (label, ids, kn) => {
        const part = partAt(label);
        return { part: part.key, type: 'book', sentences: cited(part, ids), kn: spoken(kn), job: null };
      },
      ASIDE: (label, kn) => ({ part: partAt(label).key, type: 'aside', kn: spoken(kn), sentences: [], job: null }),
      IMAGINED: (label, kn) => ({ part: partAt(label).key, type: 'dramatised', kn: spoken(kn), sentences: [], job: null }),
      QUESTION: (label, kn) => {
        const part = partAt(label);
        const job = part.jobs.find((j) => QUESTIONS.some((q) => q === j));
        if (!job) throw new BadLine(`${label} has no QUESTION line. Write a question of hers there as an ASIDE`);
        return { part: part.key, type: 'aside', kn: spoken(kn), sentences: [], job };
      },
      MOMENT: (label, ids, kn) => {
        const part = partAt(label);
        return { part: part.key, type: 'book', sentences: cited(part, ids), kn: spoken(kn), job: 'moment' };
      },
      TRANSLATED: (label, kn) => saying('translated')(label, kn),
      HEAVY: (label, kn) => saying('heavy')(label, kn),
      STOPS: (label, kn) => saying('book-stops')(label, kn),
    },
    faults(lines) {
      const missing = chosen.filter((p) => !lines.some((l) => l.part === p.key));
      if (missing.length) return missing.map((p) => `${p.label} has no good line`);
      const drafted = byPart(lines);
      const now = viewOf(book, view.open, withDraft(view, drafted), view.approvals, view.words);
      const own = asidesIn(chosen.filter((p) => p.scene).flatMap((p) => now.parts.find((q) => q.key === p.key)?.lines ?? []));
      return now.notices.flatMap((n) => {
        if (n.level !== 'fault') return [];
        // Other parts may already hold too many asides, which this answer can't help.
        if (n.part === null) return own.share > ASIDES.most ? [n.text] : [];
        const part = chosen.find((p) => p.key === n.part);
        const line = n.line && now.parts.flatMap((p) => p.lines).find((l) => l.id === n.line);
        return part ? [`${part.label}: ${n.text}${line ? ` "${line.kn.length > 60 ? `${line.kn.slice(0, 60)}…` : line.kn}"` : ''}`] : [];
      });
    },
  };
}

/** @param {DraftLine[]} lines @returns {Map<string, import('./script.js').Drafted[]>} */
export function byPart(lines) {
  const parts = new Map();
  for (const { part, ...line } of lines) parts.set(part, [...(parts.get(part) ?? []), line]);
  return parts;
}

/** @param {string[]} items */
const bullets = (items) => items.map((item) => `- ${item}`).join('\n');

/** @param {Book} book @param {OpenScript} view @param {Part[]} chosen */
function instructions({ settings: { title, woman, edition } }, { open, parts, words }, chosen) {
  const { chosen: { content }, choices } = open;
  const scenes = chosen.filter((p) => p.scene);
  /** @param {Job} job */
  const has = (job) => chosen.some((p) => p.jobs.includes(job));
  const { translation, shortened, author } = edition;
  const note = content?.note ?? null;
  const letters = Math.round((TARGET.letters / TARGET.lines) * 11);
  const isEnding = chosen.some((p) => p.key === 'ending');

  /** Lines with a kind of their own, each only when it is wanted. @type {[Job, string][]} */
  const special = [
    ['translated', `TRANSLATED | opening | One line that says aloud that this book is a translation: ${translation?.translator.kn} (${translation?.translator.en}) put it into Kannada from ${translation?.from.kn} (${translation?.from.en})${shortened ? ', and shortened it' : ''}`],
    ['heavy', 'HEAVY | opening | One line that says this part of the story is heavy, in general words. Don\'t say what happens, or to whom'],
    ['act-1', `QUESTION | ${parts.find((p) => p.jobs.includes('act-1'))?.label} | Your question to the listener, as the last line of act 1`],
    ['before-moment', `QUESTION | ${parts.find((p) => p.jobs.includes('moment'))?.label} | Your question just before the moment: what will she do?`],
    ['moment', `MOMENT | ${parts.find((p) => p.jobs.includes('moment'))?.label} | IDs | The moment, as the very last line of act 3`],
    ['closing', 'QUESTION | closing | Your closing question, as the last line of the closing'],
    ['book-stops', 'STOPS | ending | One line that says the book stops here, and so do you'],
  ];

  return `## Your task

Write what Ajji says aloud, in spoken Kannada, for these parts of the episode: ${chosen.map((p) => p.label).join(', ')}. ${chosen.length > 1 ? 'Write them in that order, as one story told in one sitting.' : 'It joins on to what is already written before and after it.'}

The book is "${title.kn}" (${title.en}), by ${author.kn}. It tells the life of ${woman.kn} (${woman.en}), and "I" in it is normally her. Ajji tells one listener about her. She never speaks as her.

Work straight from the book's numbered sentences. A person will read every line, and reword whatever sounds like a book.

## Who is speaking

${AJJI.name.kn} (${AJJI.name.en}), whom everyone calls ${AJJI.calledBy.kn} (${AJJI.calledBy.en}). She is a character: these are all the facts there are about her.

${bullets(AJJI.facts)}

How she speaks:

${bullets(AJJI.speech)}

What she is like:

${bullets(AJJI.character)}

She never:

${bullets(AJJI.never)}

Every line should sound like these:

${AJJI.lines.map((l) => `- ${l.kn} (${l.use}: "${l.en}")`).join('\n')}
${choices.excuse ? `\n${arc(choices, choices.excuse, open.chosen.episode)}\n` : ''}
## How it should sound

This is a rhythm to follow, from a story that has nothing to do with this book. Never use its content.

> ಅವಳಿಗೆ ಗಾಳಿಪಟ ಅಂದ್ರೆ ಪ್ರಾಣ.
> ಆದ್ರೆ ಹುಡುಗೀರು ಮಾಳಿಗೆ ಹತ್ತೋ ಹಾಗಿಲ್ಲ.
> ಯಾಕಂತೆ? ಗಾಳಿಗೆ ಗೊತ್ತಾಗುತ್ತಾ, ದಾರ ಹಿಡ್ಕೊಂಡಿರೋದು ಯಾರು ಅಂತ!
> ಅದಕ್ಕೇ ಒಂದು ಮಧ್ಯಾಹ್ನ, ಎಲ್ಲಾರೂ ಮಲಗಿರೋವಾಗ, ಅವಳು ಮೆಟ್ಟಿಲು ಹತ್ತುತ್ತಾಳೆ.

| The book writes | She says |
| --- | --- |
| ಅವಳು ಪತ್ರವನ್ನು ಓದುತ್ತಿದ್ದಾಳೆ ಎಂದು ತಾಯಿ ಹೇಳಿದರು. | ಅವಳು ಕಾಗದ ಓದ್ತಿದಾಳೆ ಅಂತ ಅಮ್ಮ ಹೇಳ್ತಾರೆ. |
| ಬಾಗಿಲು ಮುಚ್ಚಲ್ಪಟ್ಟಿತ್ತು ಮತ್ತು ಯಾರೂ ಉತ್ತರಿಸಲಿಲ್ಲ. | ಬಾಗಿಲು ಹಾಕಿದೆ, ಯಾರೂ ಮಾತಾಡ್ತಿಲ್ಲ. |

- Short sentences, most of 4 to 14 words, with one fact in each. Vary their length.
- Never lift the book's phrases. ${COPIED_RUN} of its words in a row, outside a quote, is flagged as copying. Say the same thing the way someone at home would.
- Say who does what. Use a name whenever "she" or "he" could mean two people.
- Say everything once. Kannada letters only, and numbers as words. An English word that people really use at home is fine, in Kannada letters.

## Kinds of line

Each line is one spoken sentence, of exactly one kind. Never mix two in a sentence: split it.

- **BOOK:** anything about the woman, the people around her, her life or her times. The whole sentence must be supported by the sentences whose IDs you give: every person, place, number, time, reason and feeling in it. If you aren't sure what kind a line is, it is this one.
- **ASIDE:** Ajji's own reaction, opinion, joke, touch of her life or talk to the listener. It adds no fact of the book, and claims nothing about how people lived. It must be plain that it is hers. All asides in the scenes together may fill about ${percent(ASIDES.aim)} of them, by length, and an episode needs none.
- **IMAGINED:** one small invented detail of sense or setting that suits the time and place, such as the light, a smell or the weather. She says aloud that she is imagining it, in varied words, such as "ನನಗನ್ಸುತ್ತೆ" or "ಊಹೆ ಮಾಡ್ಕೋ". Never an event, a person, a date, a cause, speech, a thought or a feeling. At most one in each act, none outside the scenes, and none at all where the material says so.

**Quotes.** She may quote the woman, or anyone else whose words the book records: a short, faithful version in her own voice, in quotation marks, introduced in the same line ("ಅವಳು ಬರೀತಾಳೆ, “…”"). It is a BOOK line. Never make up a quote.

Leaving things out is fine. Adding is not: no feelings, reasons, objects, people, words or times that the sentences don't give, and nothing you know from elsewhere, however well known. Leave out the author's own praise.

## Telling the story

- **Scenes** are told in the present tense, about "her", as if it were happening now: where she is, and what she does. Each has about ${TARGET.scene.join(' to ')} lines${scenes.length ? `, around ${letters} letters` : ''}. That is a target and not a quota: a scene with little in it is shorter.
- **Joins:** each scene follows from the one before with a "but" or a "so" (ಆದ್ರೆ, ಅದಕ್ಕೇ, ಹಾಗಾಗಿ), never with "and then".
- **Order:** tell things in the order of the material. Where it says that the book doesn't make clear when something happened, use no word that claims an order, such as "after that", "by then" or "the next day".
- **The big question** stays open until the moment. Make it felt in the first few lines, and don't hint at how it turns out. One or two times in an episode, make the listener wait: tell her plan early, or slow down before the moment. Her worries need a passage like anything else.
- **Never a moral**, and no summing up of what the story teaches.
${chosen.map(partNotes).filter(Boolean).join('\n')}
${isEnding ? `- **ending:** ${has('book-stops') ? 'this is the book\'s last episode, so this is a farewell of 3 to 5 lines. She stops where the book stops, and adds nothing about what came later, however well known.' : 'a teaser of 2 to 4 lines for the next episode. **It never reveals or hints at that episode\'s moment**, which the material names only so that you can avoid it. Raise its question. State no fact about it: you have no sentences for one.'}\n` : ''}${note ? `
## This episode is marked for adult content

It is marked for: ${note.subjects.join(', ')}. The material says which scenes hold it.

- Say plainly that it happened, how it affected her and what she did next. **Never a physical detail, and never the method of a suicide.** If a sentence of the book holds one, leave it out.
- No IMAGINED line and no joke in those scenes.
- **Your questions never ask about suffering:** don't ask the listener to guess at it, or whether anything like it happened to them. Ask about her choice or her courage.
- Everywhere else, the teaser or farewell included, stay general.
` : ''}${words.length ? `\n${wordTable(words)}` : ''}
## The form of each line

One line for each spoken sentence, in the order they are spoken:

\`\`\`
BOOK | part | IDs of the sentences behind it | Kannada
ASIDE | part | Kannada
IMAGINED | part | Kannada
${special.filter(([job]) => has(job)).map(([, form]) => form).join('\n')}
\`\`\`

- \`part\` is one of: ${chosen.map((p) => p.label).join(', ')}.
- IDs are written like \`12.3\` or \`12.3, 12.5\` or \`12.3-12.5\`. ${scenes.length ? 'A scene cites only its own sentences.' : ''} Give the fewest that support the whole line.
- A line has at most ${LONGEST} characters.`;
}

/** @param {Part} part */
function partNotes({ key, jobs: needed }) {
  if (key === 'opening') return `- **opening:** 5 to 8 lines before act 1. She welcomes the listener, makes the big question felt, and shows how the woman is before the moment, which is the opposite of how the episode ends. It must make sense to someone who heard no other episode. It may hint at what is ahead, but never at the moment.${needed.length ? ' It also holds the lines with a form of their own, below.' : ''}`;
  if (key === 'closing') return '- **closing:** 1 to 3 lines after the last scene, ending with her closing question. It is about the listener\'s own life or view, and is not a test of the story.';
  return '';
}

/** @param {import('./choices.js').Choices} choices @param {{ kn: string, en: string }} excuse @param {number} episode */
function arc({ episodes }, excuse, episode) {
  const at = episodes.map((e) => e.episode).sort((a, b) => a - b).indexOf(episode) + 1;
  const { about, early, middle, late } = AJJI.arc;
  return `Her own thread, which may be left out: ${about} In this book it is: ${excuse.kn} (${excuse.en}). It goes through these stages with the position in the book, and stages can share an episode or be skipped. This is episode ${at} of ${episodes.length}.

- Early: ${early}
- Middle: ${middle}
- Late: ${late}`;
}

/** @param {OpenScript} view @param {Part[]} chosen */
function material({ open, parts }, chosen) {
  const { chosen: { core, moment, episode }, choices, story } = open;
  const isChosen = new Set(chosen.map((p) => p.key));
  const next = parts.at(-1)?.jobs.includes('book-stops') ? null : choices.episodes.filter((e) => e.episode > episode).sort((a, b) => a.episode - b.episode)[0];
  // An opening, closing or ending may cite any scene.
  const showAll = chosen.some((p) => !p.scene);

  /** @param {Part} part */
  const about = (part) => {
    const { scene, act } = part;
    if (!scene) return [];
    const events = story.eventsOf(scene.sentences);
    const last = parts.filter((p) => p.act === act && p.scene).at(-1);
    const times = [...new Set(events.flatMap((e) => e.when ?? []))];
    return [
      `Act ${act}, ${ACTS[act - 1].job}. Where: ${scene.place.en}. What she does: ${scene.action.en}`,
      ...(times.length ? [`When, as the book says it: ${times.join('; ')}`] : []),
      ...events.filter((e) => e.orderUnclear).map((e) => `ORDER UNCLEAR: the book doesn't make clear when this happened: "${e.en}". Don't say that it came before or after anything.`),
      ...(part.isAdult ? ['ADULT CONTENT: no IMAGINED line, no joke, no physical detail.'] : []),
      ...(part === last ? [`This scene ends act ${act}, with ${ACTS[act - 1].ends}.`] : []),
    ];
  };
  /** The lines already written on both sides of a part. @param {Part} part */
  const around = (part) => {
    const at = parts.indexOf(part);
    const before = parts[at - 1];
    const after = parts[at + 1];
    return [
      ...(before && !isChosen.has(before.key) ? before.lines.slice(-3).map((l) => `ALREADY WRITTEN, just before: ${l.kn}`) : []),
      ...(after && !isChosen.has(after.key) ? after.lines.slice(0, 2).map((l) => `ALREADY WRITTEN, just after: ${l.kn}`) : []),
      ...(part.scene && parts.some((p) => p.act === part.act && !isChosen.has(p.key) && p.lines.some((l) => l.type === 'dramatised')) ? [`Act ${part.act} already has its IMAGINED line: write none.`] : []),
    ];
  };

  return [
    'THE EPISODE',
    `The big question: ${core?.question}`,
    `How she is before the moment: ${core?.before}`,
    `The moment: ${core?.what} (${story.whole([moment.sentence]).join(', ')})`,
    `How she is after it: ${core?.after}`,
    ...(isChosen.has('ending') && next ? ['', 'THE NEXT EPISODE, for the teaser', `Its big question: ${next.core?.question}`, `Its moment, NEVER to be revealed or hinted at: ${next.core?.what}`, ...(next.content?.note ? ['It is marked for adult content, so stay general.'] : [])] : []),
    ...parts.flatMap((part) => {
      const isWanted = isChosen.has(part.key);
      if (!isWanted && !(showAll && part.scene)) return [];
      return [
        '',
        isWanted ? `=== PART ${part.label}` : `=== SCENE ${part.label}, already written or not wanted now: for reference`,
        ...about(part),
        ...(isWanted ? around(part) : []),
        ...(part.scene ? part.sentences.map((id) => `${id} | ${story.sentences.get(id)?.kn}`) : isWanted ? ['It may cite the sentences of any scene.'] : []),
      ];
    }),
  ];
}
