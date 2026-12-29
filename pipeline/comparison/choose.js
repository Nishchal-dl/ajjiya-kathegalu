// Writes down the episode that is chosen for a comparison, with everything of the harness version that the
// comparison uses. So whatever is changed in the episode later, both sides stay what they were.
import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { readPasses, readRechecks, readRuns } from '../checks.js';
import { readJson, Refusal } from '../files.js';
import { madeFor } from '../made-for-lines.js';
import { recordingOf } from '../recording.js';
import { editsIn, openScript, readChanges } from '../script.js';
import { episodeSources, passagesOf } from '../sources.js';
import { save } from './files.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {import('../script.js').OpenScript} OpenScript */

/** How many lines before and after the document shows. */
const EXAMPLES = 3;

/** Only for an episode that is approved. @param {Book} book @param {number} episode @param {string} at */
export async function chooseEpisode(book, episode, at) {
  const view = await openScript(book, episode);
  const sources = await episodeSources(book, episode);
  if (!view || !sources) throw new Refusal(`The plan of episode ${episode} is not approved.`);
  const { latest } = await recordingOf(book, episode, view);
  if (!latest) throw new Refusal(`Episode ${episode} has no recording.`);
  const { ready: captions } = await madeFor(book, episode, view, 'caption');
  const clips = new Map(latest.clips.map((c) => [c.line, c]));
  const times = new Map((/** @type {const} */ (['main', 'ending'])).flatMap((half) => latest[half].times.map((t) => [t.line, { ...t, half }])));
  const { reworded, added, removed } = editsIn(view, await readChanges(book, episode));

  /** @type {import('./files.js').Choice} */
  const choice = {
    at,
    title: view.open.plan.title ?? { kn: '', en: `Episode ${episode}` },
    source: book.settings.source,
    // In the book's order: the order of the plan is the harness's own.
    sentences: sources.story.inBookOrder([...new Set(sources.used.map((s) => s.id))]).map((id) => {
      const { page, kn } = /** @type {import('../life-map.js').BookSentence} */ (sources.story.sentences.get(id));
      return { id, page, kn };
    }),
    harness: {
      run: latest.run,
      seconds: latest.main.seconds + latest.ending.seconds,
      main: { file: latest.main.file, print: latest.main.print },
      ending: { file: latest.ending.file, print: latest.ending.print },
      lines: view.parts.flatMap((p) => p.lines).map(({ id, type, kn }) => {
        const [clip, time] = [clips.get(id), times.get(id)];
        if (!clip || !time) throw new Refusal(`Line ${id} is not in the recording. Run: node pipeline record ${book.name} ${episode}`);
        return { id, type, kn, en: captions.get(id)?.en ?? null, clip: clip.file, model: clip.model, pause: clip.pause, half: time.half, start: time.start, end: time.end };
      }),
      edits: { reworded, added, removed },
    },
    firstDraft: await firstDraftOf(book, episode, view, captions),
  };
  await save(book, episode, 'choice', choice);
}

/**
 * What became of the lines Claude first wrote. A line counts as Claude drafted it: one that a person had
 * reworded or added before it was ever checked says nothing about the draft.
 * @param {Book} book @param {number} episode @param {OpenScript} view @param {Map<string, { en: string }>} captions @returns {Promise<import('./files.js').FirstDraft>}
 */
async function firstDraftOf(book, episode, view, captions) {
  const [runs, rechecks, changes, passes, drafts] = await Promise.all([readRuns(book, episode), readRechecks(book, episode), readChanges(book, episode), readPasses(book, episode), readDrafts(book, episode)]);
  /** What Claude's drafts said, by line. @type {Map<string, Set<string>>} */
  const drafted = new Map();
  for (const { lines } of drafts) for (const { id, kn } of Object.values(lines ?? {}).flat()) drafted.set(id, (drafted.get(id) ?? new Set()).add(kn));
  /** @type {Map<string, import('../checks.js').Scored>} */
  const checked = new Map();
  const seen = new Set();
  for (const scored of runs.flatMap((r) => r.lines)) {
    if (!seen.has(scored.line) && drafted.get(scored.line)?.has(scored.kn)) checked.set(scored.line, scored);
    seen.add(scored.line);
  }
  const flagged = new Map([...checked].filter(([, { fails }]) => fails.length));

  const fixes = rechecks.flatMap((r) => r.lines).filter((v) => v.now && flagged.get(v.line)?.kn === v.was.kn);
  const byPerson = new Set(changes.flatMap((c) => (c.what === 'line' && c.by === 'person' && c.was && (!c.now || c.was.kn !== c.now.kn || c.was.type !== c.now.type || c.was.sentences.join() !== c.now.sentences.join()) ? [c.line] : [])));
  const now = new Map(view.parts.flatMap((p) => p.lines).map((l) => [l.id, l]));
  const { cite } = await passagesOf(book);
  /** @param {(line: string) => boolean} is */
  const count = (is) => [...flagged.keys()].filter(is).length;
  return {
    lines: checked.size,
    flagged: flagged.size,
    fixedByClaude: count((line) => fixes.some((f) => f.line === line)),
    changedByPerson: count((line) => byPerson.has(line)),
    passedByPerson: count((line) => passes.some((p) => p.line === line && !p.undone)),
    writtenAgain: count((line) => !now.has(line) && !byPerson.has(line)),
    refused: drafts.filter((d) => d.refused !== null).length,
    // Always the first ones, in the order Claude judged them, and never the best looking.
    examples: fixes.flatMap(({ line, was, now: fixed, why }) => {
      if (!fixed || fixed.kn === was.kn) return [];
      const cited = fixed.sentences.length ? fixed.sentences : was.sentences;
      if (!cited.length) return [];
      const passage = cited.map((id) => cite(id)).map(({ page, kn, en }) => ({ page, kn, en }));
      return [{ was: was.kn, now: fixed.kn, final: now.get(line)?.kn ?? null, finalEn: captions.get(line)?.en ?? null, why, fails: flagged.get(line)?.fails ?? [], passage }];
    }).slice(0, EXAMPLES),
  };
}

/** Everything Claude ever answered. @param {Book} book @param {number} episode @returns {Promise<{ refused: string | null, lines: Record<string, { id: string, kn: string }[]> | null }[]>} */
async function readDrafts(book, episode) {
  const folder = book.at('episodes', String(episode), 'drafts');
  const names = existsSync(folder) ? (await readdir(folder)).filter((name) => name.endsWith('.json')) : [];
  return Promise.all(names.map((name) => readJson(book.at('episodes', String(episode), 'drafts', name))));
}
