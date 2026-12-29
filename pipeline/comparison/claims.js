// Counts the claims of both versions. Both go through the very same code, which is given their words and
// not which version they are: first Prism finds the lines that claim something, then it checks each claim
// against all of the episode's source sentences. A person's decisions on those that failed come last.
import { randomInt } from 'node:crypto';
import { claimOf, PASS, wholeLine } from '../../shared/checks.js';
import { usageOf } from '../../shared/sarvam.js';
import { fingerprint } from '../files.js';
import { newId } from '../ids.js';
import { paidRun } from '../paid.js';
import { save } from './files.js';

/** @typedef {import('../../shared/sarvam.js').PrismQuestion} PrismQuestion */
/** @typedef {import('./files.js').Chosen} Chosen */
/** @typedef {import('./files.js').Version} Version */
/** @typedef {import('./files.js').Judged} Judged */

export const VERSIONS = /** @type {const} */ (['harness', 'plain']);
/** A line is a claim from here up: Prism thinks it more likely than not. */
const CLAIM = 0.5;
/** How many lines just before it a question shows, as when a script is checked. */
const BEFORE = 3;

/**
 * Prism takes 32,768 tokens for a question and what it is about. No request here has as many characters,
 * and it has never counted more than one token for a character.
 */
const MOST = { passages: 22_000, questions: 10_000 };
/** The passages are charged once for each request, so a few claims go together. */
const TOGETHER = 6;
/** When the sentences must be split, each part begins with the last few of the one before. */
const OVERLAP = 5;

/**
 * Does a line say something about the woman, her life or her times, whatever kind of line it is?
 * State: `narrator`, the Kannada name of the woman; `before`, the lines just before it; `line`.
 * Of 20 invented lines, the real Prism gave claims 0.79 or more and others 0.48 or less.
 * @type {PrismQuestion}
 */
export const makesClaim = {
  type: 'noul',
  instructions:
    '`line` is one sentence that a storytelling grandmother says aloud, in spoken Kannada, while she tells the life of `narrator`, a real woman. `before` holds the sentences said just before it and only shows who or what its pronouns mean. Does the line say something about that woman, the people around her, what happened in her life, or how people lived in her time?',
  criteria: {
    true: 'It says that something in the story was so or happened, even if it says so as a guess, as something imagined or within a question',
    false: "It is only the storyteller's own feeling, opinion, joke, life or talk to the listener, or it is only about the book itself",
  },
};

/**
 * Is everything in a claim supported by the passages? This is `wholeLine` of `shared/checks.js`, with the
 * claim in the question and not beside the passages, so that several can share one request and no claim
 * can seem to be support for another. State: `narrator` and `passages`. Beside 12 sentences, the real
 * Prism gave supported claims 0.91 or more and others 0.42 or less, and the same twice.
 * @param {string} claim From `claimOf()`. @param {string[]} before @returns {PrismQuestion}
 */
export const isSupported = (claim, before) => ({
  type: 'noul',
  instructions: `One sentence of a story told aloud in spoken Kannada says: ${JSON.stringify(claim)} Just before it came: ${JSON.stringify(before)} These only show who or what its pronouns mean. \`passages\` are from the book, in literary Kannada. Where they say "I", it is \`narrator\`, whom the sentence may name or call "she". Do the passages support EVERYTHING the sentence says?`,
  criteria: /** @type {{ criteria: { true: string, false: string } }} */ (wholeLine).criteria,
});

/** The sentences in parts that one request can hold: mostly one part. @param {string[]} sentences */
export function inParts(sentences) {
  /** @type {string[][]} */
  const parts = [[]];
  let size = 0;
  for (const sentence of sentences) {
    const own = [...JSON.stringify(sentence)].length + 1;
    if (size + own > MOST.passages && parts.at(-1)?.length) {
      const shared = /** @type {string[]} */ (parts.at(-1)).slice(-OVERLAP);
      parts.push(shared);
      size = [...JSON.stringify(shared)].length;
    }
    parts.at(-1)?.push(sentence);
    size += own;
  }
  return parts;
}

/** Claims that go into one request, each with its question. @param {{ line: number, question: PrismQuestion }[]} claims */
function inRequests(claims) {
  /** @type {(typeof claims)[]} */
  const requests = [];
  let size = Infinity;
  for (const claim of claims) {
    const own = [...JSON.stringify(claim.question)].length + 10;
    if (size + own > MOST.questions || (requests.at(-1)?.length ?? 0) >= TOGETHER) {
      requests.push([]);
      size = 0;
    }
    requests.at(-1)?.push(claim);
    size += own;
  }
  return requests;
}

/** @param {string} name @param {unknown} state @param {Record<string, PrismQuestion>} questions @returns {import('../paid.js').Job} */
const job = (name, state, questions) => ({
  key: `${name}-${fingerprint([state, questions])}`,
  estimate: [['sarvam-prism', usageOf.prism(state, questions)]],
  async run({ sarvam }) {
    const answers = await sarvam.prism({ state, questions });
    return Object.fromEntries(Object.entries(answers).map(([id, answer]) => [id, /** @type {{ noul: number }} */ (answer).noul]));
  },
});

/** What both versions say, line by line. @param {Chosen} open @returns {Record<Version, string[]>} */
export const saidIn = ({ choice, plain }) => ({ harness: choice.harness.lines.map((l) => l.kn), plain: plain?.lines.map((l) => l.kn) ?? [] });

/** Asks about every line of both, and draws the order of the person's check. @param {import('../run.js').Context} context @param {Chosen} open */
export async function countClaims(context, open) {
  const { book, episode, choice } = open;
  const narrator = book.settings.woman.kn;
  const said = saidIn(open);
  const sentences = choice.sentences.map((s) => s.kn);
  const parts = inParts(sentences);
  /** @param {import('../paid.js').Job[]} jobs @param {string} doing */
  const ask = (jobs, doing) => paidRun(context, { step: 'compare', book, episode, doing, jobs: [...new Map(jobs.map((one) => [one.key, one])).values()] });

  /** @param {string[]} lines */
  const finding = (lines) => lines.map((line, i) => job('claim', { narrator, before: lines.slice(Math.max(0, i - BEFORE), i), line }, { claim: makesClaim }));
  const looked = { harness: finding(said.harness), plain: finding(said.plain) };
  const found = await ask([...looked.harness, ...looked.plain], `Find the claims among the ${said.harness.length + said.plain.length} lines of both versions`);

  /** The claims of one version, each request with a part of the sentences. @param {string[]} lines @param {import('../paid.js').Job[]} asked */
  const checking = (lines, asked) => {
    const clean = lines.map((line) => claimOf(line, sentences));
    const claims = lines.flatMap((_, i) => (found.get(asked[i].key).claim >= CLAIM ? [{ line: i, question: isSupported(clean[i], clean.slice(Math.max(0, i - BEFORE), i)) }] : []));
    return inRequests(claims).flatMap((some) =>
      parts.map((passages, part) => ({ some, part, job: job('support', { narrator, passages }, Object.fromEntries(some.map(({ question }, i) => [`c${i + 1}`, question]))) })),
    );
  };
  const checks = { harness: checking(said.harness, looked.harness), plain: checking(said.plain, looked.plain) };
  const all = [...checks.harness, ...checks.plain];
  const count = all.filter((c) => c.part === 0).reduce((sum, c) => sum + c.some.length, 0);
  const answers = await ask(all.map((c) => c.job), `Check ${count} claims against all ${sentences.length} sentences`);

  /** @param {Version} version @returns {Judged[]} */
  const judged = (version) => {
    /** @type {Judged[]} */
    const lines = looked[version].map(({ key }) => ({ claim: found.get(key).claim, support: null }));
    for (const { some, part, job: { key } } of checks[version]) for (const [i, { line }] of some.entries()) (lines[line].support ??= [])[part] = answers.get(key)[`c${i + 1}`];
    return lines;
  };
  const versions = { harness: judged('harness'), plain: judged('plain') };
  const items = VERSIONS.flatMap((version) => versions[version].flatMap((line, i) => (isFailed(line) ? [{ id: newId(), version, line: i }] : [])));
  for (let i = items.length - 1; i > 0; i--) {
    const other = randomInt(i + 1);
    [items[i], items[other]] = [items[other], items[i]];
  }
  await save(book, episode, 'claims', { at: new Date(context.clock.now()).toISOString(), parts: parts.length, versions, items });
}

/** Some part of the sentences is enough to support it. @param {Judged} line */
const isFailed = ({ support }) => support !== null && Math.max(...support) < PASS.whole;

/** The failed claims in the order the person sees them, each with a decision if one was made on exactly this line. @param {Chosen} open */
export function itemsOf(open) {
  const said = saidIn(open);
  return (open.claims?.items ?? []).map(({ id, version, line }) => {
    const kn = said[version][line];
    const decision = open.decisions.decisions[id];
    return { id, version, line, kn, before: said[version].slice(Math.max(0, line - BEFORE), line), verdict: decision?.kn === kn ? decision.verdict : null };
  });
}

/** Whether the person's check is over. With nothing failed there is nothing to check. @param {Chosen} open */
export const isChecked = (open) => open.claims !== null && itemsOf(open).every((i) => i.verdict) && (open.decisions.finishedAt !== null || !open.claims.items.length);

/** @typedef {{ claims: number, supported: number }} Count */
/** Both counts of one version. @param {Chosen} open @param {Version} version @returns {{ lines: number, byPrism: Count, afterPerson: Count }} */
export function countsOf(open, version) {
  const judged = open.claims?.versions[version] ?? [];
  const mine = itemsOf(open).filter((i) => i.version === version);
  const claims = judged.filter((l) => l.support).length;
  const supported = claims - mine.length;
  /** @param {import('./files.js').Verdict} verdict */
  const decided = (verdict) => mine.filter((i) => i.verdict === verdict).length;
  return { lines: judged.length, byPrism: { claims, supported }, afterPerson: { claims: claims - decided('no-claim'), supported: supported + decided('supported') } };
}
