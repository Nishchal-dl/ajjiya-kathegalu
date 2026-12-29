// The results document, `doc/harness-results.md`. The program owns only what is between its markers, and
// everything else belongs to people. Each opening marker carries a fingerprint of what follows it. So when a
// marker was moved or deleted, or somebody wrote between two of them, the program sees it, refuses, and
// touches nothing.
//
// Where the two versions are compared, the same words are used whichever did better.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PASS } from '../../shared/checks.js';
import { fingerprint, Refusal, writeWhole } from '../files.js';
import { FLASH } from '../voice.js';
import { countsOf, isChecked, itemsOf, VERSIONS } from './claims.js';
import { allComparisons, save } from './files.js';
import { clipOf, uploaded } from './sound.js';

/** @typedef {import('./files.js').Chosen} Chosen */
/** @typedef {import('./files.js').Version} Version */
/** @typedef {import('./claims.js').Count} Count */

const FILE = 'doc/harness-results.md';
const ABOUT = 'about';
const NEXT = '<!-- compare:next -->';
/** @param {string} name @param {string} content */
const block = (name, content) => `<!-- compare:begin ${name} ${fingerprint(content)} -->\n${content}<!-- compare:end ${name} -->`;

/** The program's own parts of the text. @param {string} text @param {(why: string) => Refusal} spoilt */
function blocksIn(text, spoilt) {
  const markers = [...text.matchAll(/<!-- compare:(?:(begin) (\S+) ([0-9a-f]{16})|(end) (\S+)|(next)) -->/g)];
  if (markers.length !== text.split('<!-- compare:').length - 1) throw spoilt('One of its markers has been changed.');
  /** @type {Map<string, { start: number, end: number }>} */
  const blocks = new Map();
  let next = 0;
  /** @type {{ name: string, start: number, from: number, print: string } | null} */
  let open = null;
  for (const m of markers) {
    if (m[6]) {
      next++;
      if (open) throw spoilt(`The marker ${NEXT} is inside the part "${open.name}".`);
    } else if (m[1]) {
      if (open) throw spoilt(`The end marker of the part "${open.name}" is missing or was moved.`);
      if (blocks.has(m[2])) throw spoilt(`The part "${m[2]}" is there twice.`);
      open = { name: m[2], start: m.index, from: m.index + m[0].length, print: m[3] };
    } else {
      if (open?.name !== m[5]) throw spoilt(`The opening marker of the part "${m[5]}" is missing or was moved.`);
      if (fingerprint(text.slice(open.from, m.index).replaceAll('\r\n', '\n').replace(/^\n/, '')) !== open.print) throw spoilt(`Something in the part "${open.name}" was changed by hand. Only what is outside the markers is yours.`);
      blocks.set(open.name, { start: open.start, end: m.index + m[0].length });
      open = null;
    }
  }
  if (open) throw spoilt(`The end marker of the part "${open.name}" is missing.`);
  if (next !== 1) throw spoilt(next ? `The marker ${NEXT} is there ${next} times.` : `The marker ${NEXT} is missing.`);
  return blocks;
}

/** The document and all comparisons, only when the one fits the other. @param {string} root */
async function read(root) {
  const path = join(root, FILE);
  const copy = join(root, 'work', 'harness-results-last.md');
  const all = await allComparisons(root);
  const told = all.filter((c) => c.document);
  if (!existsSync(path)) {
    if (told.length) throw new Refusal(`${path} is gone, and it told of ${told.map((c) => c.name).join(', ')}. Nothing was done. Put it back from Git, or from ${copy}, which is how this command last left it.`);
    return { path, copy, all, text: null, blocks: null };
  }
  const text = await readFile(path, 'utf8');
  /** @param {string} why */
  const spoilt = (why) => new Refusal(`${path} was left as it is, and nothing was done. ${why} Put the markers and what is between them back as they were: ${copy} is how this command last left it. Then run this again.`);
  const blocks = blocksIn(text, spoilt);
  if (!blocks.has(ABOUT)) throw spoilt(`The part "${ABOUT}" is missing.`);
  for (const { name } of told) if (!blocks.has(name)) throw spoilt(`The part "${name}" is missing. A comparison that was chosen stays in the document.`);
  for (const name of blocks.keys()) {
    if (name === ABOUT || all.some((c) => c.name === name)) continue;
    const [book, episode] = name.split('/');
    throw new Refusal(`${path} tells of ${name}, but ${join(root, 'books', book, 'episodes', episode ?? '', 'comparison', 'choice.json')} is gone. An episode that was chosen can't be chosen afresh. Put its files back from Git.`);
  }
  return { path, copy, all, text, blocks };
}

/** Refuses unless the document can be brought up to date. @param {string} root */
export const checkDocument = async (root) => void (await read(root));

/** Brings the program's parts up to date, and adds those that are new. @param {import('../run.js').Context} context */
export async function writeDocument({ root, clock }) {
  const { path, copy, all, text, blocks } = await read(root);
  let now = text ?? skeleton(block(ABOUT, about(all)));
  /** @param {string} name @param {string} content */
  const put = (name, content) => {
    const place = blocksIn(now, (why) => new Refusal(why)).get(name);
    if (!place) return false;
    const isWindows = now.slice(place.start, place.end).includes('\r\n');
    const fresh = block(name, content);
    now = now.slice(0, place.start) + (isWindows ? fresh.replaceAll('\n', '\r\n') : fresh) + now.slice(place.end);
    return true;
  };
  if (blocks) put(ABOUT, about(all));
  const added = [];
  for (const open of all) {
    const content = aboutOne(open);
    if (put(open.name, content)) continue;
    const at = now.indexOf(NEXT);
    now = `${now.slice(0, at)}${block(open.name, content)}\n\n${blanks(open)}\n\n${now.slice(at)}`;
    added.push(open);
  }
  if (now !== text) await writeWhole(path, now);
  await writeWhole(copy, now);
  const at = new Date(clock.now()).toISOString();
  for (const open of all) if (added.includes(open) || !open.document) await save(open.book, open.episode, 'document', { at });
  return path;
}

/** Text from a book or a script, which must not become Markdown or a marker. @param {string} words */
const plainText = (words) => words.replace(/\s+/g, ' ').trim().replace(/[\\`*_[\]<>|]/g, '\\$&');
/** @param {string} at */
const when = (at) => `${new Date(at).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })} at ${at.slice(11, 16)} UTC`;
/** @param {number} seconds */
const inTime = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
/** @param {number} n @param {string} what */
const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;

const BLANK = '_(write here)_';

/** The document before anybody has written in it. @param {string} aboutAll */
const skeleton = (aboutAll) => `# What the harness changed

${aboutAll}

## In my own words

${BLANK}

${NEXT}

## Trying the app

Three people other than the owner open the preview on their own phone, listen to one episode and ask one question. This says something about the app and nothing about the comparison. No names here.

People who took part: ${BLANK}

| Person | Phone and browser | Finished the episode? | Needed help? | Did the question get an answer? | Where did they get stuck? |
| --- | --- | --- | --- | --- | --- |
| First | | | | | |
| Second | | | | | |
| Third | | | | | |
`;

const QUESTIONS = ['At what times did your attention drift?', 'Which moment stayed with you?', 'Which lines sounded translated or unnatural?', 'Did anything sound untrue to the book?', 'Would you play the next episode?'];

/** What the owner fills in about one comparison. @param {Chosen} open */
const blanks = ({ choice, name }) => `### What I heard: ${plainText(choice.title.en)} (${name})

Listen to each full recording once, the plain version first.

${['The plain version', 'The harness version'].map((version) => `**${version}**\n\n${QUESTIONS.map((q, i) => `${i + 1}. ${q} ${BLANK}`).join('\n')}`).join('\n\n')}

**Which version do you prefer, and why?** This is an opinion, and no evidence. The owner approved and edited the harness version, and knew which was which.

${BLANK}`;

/** @param {Chosen[]} all */
const about = (all) => `This page compares an episode of the app with a plain version of the same story. The **harness version** is the episode as it was approved, after planning, checks and a person's edits. The **plain version** was written by Claude from the same sentences of the book, with one simple prompt in one attempt. It was made only for this page and is not in the app.

The program writes the parts between the markers. Everything else is written by people.

This page has ${count(all.length, 'comparison')}, in the order the episodes were chosen. None is ever taken out or replaced:

${all.map(({ choice, name }, i) => `${i + 1}. ${plainText(choice.title.en)} (${name}), chosen on ${when(choice.at)}`).join('\n')}

**What this can't show**

- Each comparison is one example, and no proof.
- This is not a blind listening test. Whoever listens knows which version is which.
- No next-day recall check and no fact check was run. The checks ask whether the book supports a line, and not whether the book is right.
- The harness version was checked in much the same way while it was made, and lines that failed were changed. So it had a head start on this count.
- The person who checked the failed claims was not told which version each came from, but may have known lines they had read or edited before.

**How the claims are counted**

1. Prism, a model of Sarvam's that gives a likelihood, looks at every line of both versions. A line that says something about the woman, her life or her times is a claim, whatever kind of line it is.
2. Prism checks each claim against all of the source sentences. From ${PASS.whole * 100} out of 100 up, the book supports it.
3. A person looks at every claim that failed, from both versions in one mixed list.

Both versions go through the same steps, the same questions and the same pass mark.
`;

/** @param {Count} count */
const shareIn = ({ claims, supported }) => `${supported} of ${claims}`;
/** Below zero when the plain version has the larger share, and null when one of them claims nothing. @param {Count} harness @param {Count} plain */
const compareShares = (harness, plain) => (harness.claims && plain.claims ? harness.supported * plain.claims - plain.supported * harness.claims : null);
/** @param {number | null} difference */
const better = (difference) => (difference === null ? "can't be compared" : difference > 0 ? 'harness version' : difference < 0 ? 'plain version' : 'both the same');

/** @param {string} judged @param {Record<Version, Count>} counts */
function inWords(judged, counts) {
  const difference = compareShares(counts.harness, counts.plain);
  if (difference === null) return `${judged}, the two can't be compared, because ${VERSIONS.filter((v) => !counts[v].claims).map((v) => `the ${v} version`).join(' and ')} claims nothing.`;
  /** @param {Version} first @param {Version} second */
  const say = (first, second) => `the book supports ${counts[first].supported} of its ${counts[first].claims} claims, and ${counts[second].supported} of ${counts[second].claims} of the ${second} version's.`;
  if (difference === 0) return `${judged}, both did equally well: the book supports ${shareIn(counts.harness)} claims of the harness version, and ${shareIn(counts.plain)} of the plain version's.`;
  return difference > 0 ? `${judged}, the harness version did better: ${say('harness', 'plain')}` : `${judged}, the plain version did better: ${say('plain', 'harness')}`;
}

/** @param {Chosen} open */
function results(open) {
  if (!isChecked(open)) return `The counts come here once a person has checked the claims that failed, without knowing which version each came from.\n`;
  const { harness, plain } = { harness: countsOf(open, 'harness'), plain: countsOf(open, 'plain') };
  const [prism, person] = [{ harness: harness.byPrism, plain: plain.byPrism }, { harness: harness.afterPerson, plain: plain.afterPerson }];
  const wrong = { harness: person.harness.claims - person.harness.supported, plain: person.plain.claims - person.plain.supported };
  const row = (/** @type {(string | number)[]} */ ...cells) => `| ${cells.join(' | ')} |`;
  const parts = open.claims?.parts ?? 1;
  return `${[
    row('', 'Harness version', 'Plain version', 'Did better'),
    row('---', '---', '---', '---'),
    row('Lines', harness.lines, plain.lines, '–'),
    row('Claims, found by Prism', prism.harness.claims, prism.plain.claims, '–'),
    row('Supported, judged by Prism', shareIn(prism.harness), shareIn(prism.plain), better(compareShares(prism.harness, prism.plain))),
    row('Claims, after a person checked', person.harness.claims, person.plain.claims, '–'),
    row('Supported, after a person checked', shareIn(person.harness), shareIn(person.plain), better(compareShares(person.harness, person.plain))),
    row('Not supported, after a person checked', wrong.harness, wrong.plain, better(wrong.plain - wrong.harness)),
  ].join('\n')}

- ${inWords('Judged by Prism', prism)}
- ${inWords('After a person checked', person)}

The last row counts lines, so a longer version has more chances to get one wrong. A person looked at ${count(itemsOf(open).length, 'claim')} that Prism had failed, and took a line out of the claims if it says nothing about her, her life or her times. Nobody looked again at what Prism had passed.
${parts > 1 ? `\nThe source sentences are too long for one question, so they were split into ${parts} parts that overlap, at the same places for both versions. A claim counts as supported if one part supports it, so one that needs two distant parts together may fail.\n` : ''}`;
}

const DOUBTS = { whole: 'the sentences may not support all of it', word: 'one of its words may not agree with them', own: 'it may say something as a fact' };

/** @param {Chosen} open */
function firstDraft({ choice: { firstDraft: d } }) {
  const more = [
    d.writtenAgain && `${count(d.writtenAgain, 'flagged line')} went when Claude wrote ${d.writtenAgain === 1 ? 'its' : 'their'} part again.`,
    d.refused && `The program itself refused ${count(d.refused, 'answer')} of Claude's before anything was checked, for faults such as a citation the plan doesn't have.`,
  ].filter(Boolean);
  return `Prism flagged ${d.flagged} of the ${d.lines} lines that it checked as Claude had drafted them. Claude changed ${d.fixedByClaude} of the flagged lines after comparing them with the page, a person rewrote or cut ${d.changedByPerson}, and a person passed ${d.passedByPerson} as right. A line can be in more than one of these.${more.length ? ` ${more.join(' ')}` : ''}

${d.examples.length ? `These are the first ${d.examples.length === 1 ? 'line' : `${d.examples.length} lines`} that Claude changed, in the order it went through them. They were not picked for how they look.` : 'Claude changed the words of no flagged line, so there is nothing to show before and after.'}
${d.examples.map((e, i) => `
#### Line ${i + 1}

**Before:** ${plainText(e.was)}

**What was wrong:** ${plainText(e.why)}. Prism had flagged it because ${e.fails.map((f) => DOUBTS[/** @type {keyof typeof DOUBTS} */ (f)]).join(', and ')}.

**After Claude's fix:** ${plainText(e.now)}
${e.final === null ? '\n**In the episode now:** the line is no longer there.\n' : e.final === e.now ? '' : `\n**In the episode now:** ${plainText(e.final)}\n`}${e.finalEn ? `\n**In English, as it is now:** ${plainText(e.finalEn)}\n` : ''}
**The passage:**

${e.passage.map((p) => `> ${plainText(p.kn)} (p. ${p.page})\n>\n> ${plainText(p.en)}`).join('\n>\n')}
`).join('')}`;
}

/** @param {Chosen} open */
function sound(open) {
  const there = uploaded(open);
  const clips = VERSIONS.map((version) => ({ version, lines: clipOf(open, version) }));
  if (!there || clips.some((c) => !c.lines)) return 'The links to both recordings and to a matching pair of clips come here once the owner has picked the clips.\n';
  /** @param {keyof typeof there.files} which */
  const link = (which) => `${there.address}/files/${there.files[which]}`;
  const seconds = { harness: open.choice.harness.seconds, plain: open.audio?.seconds ?? 0 };
  return `- Harness version: [the full recording](${link('harness')}), ${inTime(seconds.harness)}
- Plain version: [the full recording](${link('plain')}), ${inTime(seconds.plain)}

The owner picked these clips to match.${there.version === 'preview' ? ' All four files are in the preview.' : ''}
${clips.map(({ version, lines }) => `
#### Clip of the ${version} version

[Listen to the clip](${link(version === 'harness' ? 'clipHarness' : 'clipPlain')})

${(lines ?? []).map(({ kn, en }) => `- ${plainText(kn)}<br>${en ? plainText(en) : 'No caption.'}`).join('\n')}
`).join('')}`;
}

/** @param {Chosen} open */
function aboutOne(open) {
  const { choice, plain, audio, book, episode } = open;
  const { harness } = choice;
  const flash = VERSIONS.map((version) => ({ version, lines: (version === 'harness' ? harness.lines : (audio?.lines ?? [])).filter((l) => l.model === FLASH).length })).filter((f) => f.lines);
  const folder = `books/${book.name}/episodes/${episode}`;
  /** @type {[string, string][]} */
  const links = [
    ['everything Claude drafted, unedited', 'drafts'],
    ['the scores of every check', 'scores'],
    ["what Claude said about the flagged lines", 'rechecks'],
    ['the choice, with the harness version as it was then', 'comparison/choice.json'],
    ['the plain version as Claude wrote it', 'comparison/plain.json'],
    ['the score of every line in this comparison', 'comparison/claims.json'],
    ["the person's decisions", 'comparison/decisions.json'],
  ];
  const edits = [
    harness.edits.reworded && `${count(harness.edits.reworded, 'line')} reworded`,
    harness.edits.added && `${count(harness.edits.added, 'line')} added`,
    harness.edits.removed && `${count(harness.edits.removed, 'line')} removed`,
  ].filter(Boolean);
  return `## ${plainText(choice.title.en)} (${open.name})

The owner chose this episode on ${when(choice.at)}, before the plain version was asked for. Both versions were made from the same ${count(choice.sentences.length, 'sentence')} of ${plainText(book.settings.title.en)}.

### Who did what

- **Claude wrote both scripts.** For the harness version it followed a plan, and it compared the flagged lines with the page. For the plain version it had one prompt and one attempt.
- **Sarvam** ${choice.source === 'scan' ? 'read the scanned pages, ' : ''}helped plan the episode, checked the lines, wrote the captions, and voiced both versions in the same voice at the same pace.
- **A person** ${choice.source === 'scan' ? 'checked the page numbers, ' : ''}chose the moments, approved the plan, every act, passage, caption and the recording, and here checked the failed claims and picked the clips.

The harness version was edited by a person${edits.length ? ` (${edits.join(', ')})` : ', who could change any line but changed none by hand'}. ${edits.length ? 'It was also corrected by Claude after the checks, and ' : 'Claude corrected it after the checks, and '}the plain version was not touched by either.${plain ? plainNotes(plain) : ''}

| | Harness version | Plain version |
| --- | --- | --- |
| Lines | ${harness.lines.length} | ${plain?.lines.length ?? 'not written yet'} |
| Length | ${inTime(harness.seconds)} | ${audio ? inTime(audio.seconds) : 'not voiced yet'} |
| Emotion tags | up to one line in five | none |
${flash.length ? `\nv4 Flash, a weaker voice model, spoke ${flash.map((f) => `${count(f.lines, 'line')} of the ${f.version} version`).join(' and ')}. The others are v4 Pro.\n` : ''}
### Does the book support what each says?

${results(open)}
### What the checks changed in the harness version

${firstDraft(open)}
### Every check, and who judged it

| Check of the harness version | Judged by |
| --- | --- |
| Is every citation in the plan, and is every question, moment and note in its place? | The program |
| Are the letters Kannada, the asides few, and no long run of the book's words copied? | The program |
| Does the book support each line, and each word of it? | Prism |
| Does an aside or an imagined detail hold no fact of the book? | Prism |
| Has every scene a place and an action, and does the ending contrast with the opening? | Prism |
| Is a flagged line really wrong? | Claude, then a person |
| Does a cited sentence agree with the printed page? | Claude, then a person |
| Does a caption add nothing? | Prism, then a person |
| Is the whole script, and how it sounds, good enough? | A person |

The plain version had none of these. Its claims were only counted afterwards, for this page.

### Listen

${sound(open)}
### The files

${links.filter(([, path]) => existsSync(book.at('episodes', String(episode), ...path.split('/')))).map(([what, path]) => `- [${what[0].toUpperCase()}${what.slice(1)}](../${folder}/${path})`).join('\n')}
`;
}

/** What the program did to the plain version so that it could be voiced. @param {import('./files.js').Plain} plain */
function plainNotes({ leftOut, tags, isRebroken }) {
  const notes = [
    leftOut.length && `left out ${count(leftOut.length, 'line')} without a Kannada word, such as a heading`,
    tags.length && `took out ${count(tags.length, 'tag')}`,
    isRebroken && 'had its line breaks put in again, because a line was too long to voice',
  ].filter(Boolean);
  return notes.length ? ` To voice it, the program ${notes.join(', and ')}. No other word was changed.` : '';
}
