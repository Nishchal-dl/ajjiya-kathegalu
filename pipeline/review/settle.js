// The screen where a person decides on every line that Prism doubts, and on every dramatised line. The
// lines are the script's own, so rewriting and cutting here is the same as on the script screen.
import * as v from 'valibot';
import { checksOf, readPasses, TOO_MANY, writePasses } from '../checks.js';
import { readChoices } from '../choices.js';
import { Refusal } from '../files.js';
import { reviewTime } from '../review-time.js';
import { openScript } from '../script.js';
import { action } from './action.js';
import script, { citable, open } from './script.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {Awaited<ReturnType<typeof show>>['data']} SettleData */
/** @typedef {SettleData['scenes'][number]} SettleScene */
/** @typedef {SettleScene['lines'][number]} SettleLine */

/** @param {Book} book @param {number | null} number */
async function openChecks(book, number) {
  const { episode, view } = await open(book, number);
  const checks = await checksOf(book, episode, view);
  if (!checks.isScored) throw new Refusal(`No line of episode ${episode} has been checked yet. Run: node pipeline score ${book.name} ${episode}`);
  return { episode, view, checks };
}

/** @param {Book} book @param {number | null} number */
async function show(book, number) {
  const { episode, view, checks } = await openChecks(book, number);
  const [sentences, time] = await Promise.all([citable(book, episode), reviewTime(book, episode)]);
  /** @param {string} name */
  const command = (name) => `node pipeline ${name} ${book.name} ${episode}`;
  return {
    data: {
      acts: view.open.plan.acts.map(({ id, title }) => ({ id, title })),
      /** The scenes, and what is spoken around them, in order. */
      scenes: view.parts.filter((p) => p.lines.length).map((part) => {
        const scene = checks.scenes.find((s) => s.part === part);
        return {
          key: part.key,
          act: part.act,
          label: part.label,
          place: part.scene?.place.en ?? null,
          action: part.scene?.action.en ?? null,
          sentences: part.scene?.sentences ?? [],
          jobs: part.jobs,
          lacks: scene?.lacks ?? [],
          failing: scene?.failing ?? 0,
          isTooMany: scene?.isTooMany ?? false,
          /** Drafts it again. What a person has worked on is only replaced when told to. */
          redraft: `${command('prepare-draft')} --only ${part.label}${part.isKept ? ' --replace' : ''}`,
          lines: checks.lines.filter((l) => l.part === part).map(({ line, from, state, scores, fails, doubtful, pass, by, claude }) => ({
            ...line,
            /** What a pass is for. */
            print: from,
            state,
            whole: scores?.whole ?? null,
            /** The score of its weakest word. */
            weakest: scores?.words?.length ? Math.min(...scores.words.map(([, score]) => score)) : null,
            own: scores?.own ?? null,
            fails,
            doubtful,
            pass: pass && { reason: pass.reason, at: pass.at },
            by,
            claude: claude && { verdict: claude.verdict, why: claude.why, was: claude.now ? claude.was.kn : null },
          })),
        };
      }),
      hasContrast: checks.hasContrast,
      unchecked: checks.unchecked,
      isChecked: checks.isChecked,
      waiting: checks.waiting.length,
      forClaude: checks.forClaude.length,
      counts: checks.counts,
      tooMany: TOO_MANY,
      commands: { score: command('score'), recheck: command('prepare-recheck') },
      sentences,
      time,
    },
    approvable: {},
  };
}

/** @type {import('./screens.js').Screen} */
export default {
  name: 'settle',
  title: 'Flagged lines of episode',
  async episodes(book) {
    const { episodes } = await readChoices(book);
    const scored = await Promise.all(
      episodes.map(async ({ episode }) => {
        const view = await openScript(book, episode);
        return view && (await checksOf(book, episode, view)).isScored ? [episode] : [];
      }),
    );
    return scored.flat();
  },
  show,
  actions: {
    /** Rewrites a line, which then has to be checked again. */
    edit: script.actions.edit,
    cut: script.actions.remove,
    time: script.actions.time,

    /** Keeps a line as it is, for a reason that is saved with it. `print` says what the person was shown. */
    pass: action(v.strictObject({ line: v.string(), print: v.string(), reason: v.pipe(v.string(), v.trim(), v.minLength(1, 'must say why the line is right')) }), async (book, { line, print, reason }, number) => {
      const { episode, checks } = await openChecks(book, number);
      const found = checks.lines.find((l) => l.line.id === line);
      if (!found) throw new Refusal('That line is no longer in the script.');
      if (found.from !== print) throw new Refusal('This line has changed since the page showed it. Look at it again, then decide.');
      if (found.state === 'unchecked') throw new Refusal(`This line has not been checked as it is now. Run: node pipeline score ${book.name} ${episode}`);
      if (found.state !== 'waiting') throw new Refusal('This line is not waiting for a decision.');
      const { kn, type } = found.line;
      await writePasses(book, episode, [...(await readPasses(book, episode)), { line, from: print, kn, type, fails: found.fails, reason, at: new Date().toISOString(), undone: null }]);
    }),

    /** Takes a pass back. The record keeps it. */
    unpass: action(v.strictObject({ line: v.string() }), async (book, { line }, number) => {
      const { episode, checks } = await openChecks(book, number);
      const pass = checks.lines.find((l) => l.line.id === line)?.pass;
      if (!pass) throw new Refusal('This line has not been passed.');
      const undone = new Date().toISOString();
      await writePasses(book, episode, (await readPasses(book, episode)).map((p) => (p.line === line && p.from === pass.from && !p.undone ? { ...p, undone } : p)));
    }),
  },
};
