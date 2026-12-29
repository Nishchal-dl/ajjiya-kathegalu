// Plans an episode around its moment. Sarvam 105B scores every event against the big question. The
// program cuts those that matter into acts and scenes (`cut.js`). Then the model names each scene's
// place and action from its sentences, and suggests titles. A person shapes and approves the result.
import { existsSync } from 'node:fs';
import { setAside, writeKeepingEdits } from '../edits.js';
import { fingerprint, Refusal, writeJson } from '../files.js';
import { approvalsOf } from '../approvals.js';
import { readChoices } from '../choices.js';
import { cutIntoActs } from '../cut.js';
import { newId } from '../ids.js';
import { LIFE_MAP } from '../life-map.js';
import { oneForEach } from '../one-each.js';
import { paidRun } from '../paid.js';
import { BadLine, inEnglish, inKannada, linesJob, sentenceIds } from '../plain-lines.js';
import { inputsOf, keepIds, newScene, openPlan, openStory, PLAN, planApproval, planFile, readPlan, readSuggestions, suggestionsFile } from '../plan.js';
import { readingOptions } from '../reading-pages.js';
import { openReview } from '../review/server.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {import('../plan.js').Plan} Plan */
/** @typedef {import('../plan.js').Scene} Scene */
/** @typedef {import('../plan.js').Suggestions} Suggestions */
/** @typedef {import('../life-map.js').Event} Event */
/** @typedef {import('../../shared/published.js').Both} Both */
/** @typedef {NonNullable<import('../choices.js').ChosenEpisode['core']>} Core */
/** @typedef {{ id: string, score: number, why: string }} Score */
/** @typedef {{ kind: 'episode', title: Both } | { kind: 'act', act: number, title: Both }} Title */

/** @type {import('../steps.js').Step} */
export default {
  name: 'plan',
  needs: ['choose'],
  forEpisode: true,
  summary: 'Plan an episode around its moment, then open the review page, where you shape and approve the plan. Paid for',
  options: {
    yes: 'Spend the estimate without asking',
    replace: 'Cut a new plan over one a person has edited or approved; the old one is kept',
  },

  async run(context, book, number) {
    const episode = /** @type {number} */ (number);
    const { print, flags } = context;
    const opened = await openStory(book, episode);
    const { chosen, story, lifeMap } = opened;
    const core = /** @type {Core} */ (chosen.core);
    const system = systemFor(book);
    const { timeline } = lifeMap;
    const turn = story.eventAt(chosen.moment.sentence);

    const later = new Set(timeline.slice(turn + 1));
    const { lines: scores, missing } = await oneForEach(context, {
      step: 'plan',
      book,
      episode,
      name: 'scores',
      doing: `Step 1 of 2: score ${timeline.length} events against the big question`,
      items: timeline,
      sizes: [100, 20],
      groupOf: (event) => later.has(event),
      request: (some) => scoreRequest(system, core, later.has(some[0]) ? 'after' : 'before', some),
    });
    if (missing.length) print(`WARNING: Sarvam never scored ${missing.length} events, so none of them is in the plan. The page shows which.`);

    const file = planFile(episode);
    const record = `plan-${episode}`;
    const written = (await book.record(record))?.written;
    const old = await readPlan(book, episode);
    const isKept = old !== null && fingerprint(old) !== written && !flags.replace;

    /** @type {Plan} */
    const plan = {
      title: null,
      acts: cutIntoActs(story, chosen.moment.sentence, (at) => scores.get(timeline[at].id)?.score ?? null).map((scenes) => ({ id: newId(), title: null, scenes: scenes.map(newScene) })),
      readingPages: readingOptions(story.records, story.whole([chosen.moment.sentence])).options[0]?.scans ?? null,
      accepted: [],
    };
    /** @type {Suggestions['titles']} */
    let titles = isKept ? ((await readSuggestions(book, episode))?.titles ?? null) : null;
    if (!isKept) {
      const scenes = plan.acts.flatMap((a) => a.scenes);
      const cards = linesJob('cards', cardsRequest(system, core, scenes, story));
      const named = linesJob('titles', titlesRequest(system, core, plan, story));
      const replies = await paidRun(context, { step: 'plan', book, episode, doing: 'Step 2 of 2: name the place and action of each scene, and suggest titles', jobs: [cards, named] });
      /** @type {{ scene: number, place: Scene['place'], action: Scene['action'] }[]} */
      const lines = replies.get(cards.key).lines;
      scenes.forEach((scene, i) => {
        const card = lines.find((c) => c.scene === i + 1);
        const events = story.eventsOf(scene.sentences);
        // Words with no sentence behind them are pointed out on the page.
        scene.place = card?.place ?? { en: '', sentences: [] };
        scene.place.en ||= events.find((e) => e.place)?.place ?? '';
        scene.action = card?.action ?? { en: events.map((e) => e.en).join('. '), sentences: [] };
      });
      /** @type {Title[]} */
      const found = replies.get(named.key).lines;
      titles = {
        title: found.find((t) => t.kind === 'episode')?.title ?? null,
        acts: [1, 2, 3, 4].map((n) => found.find((t) => t.kind === 'act' && t.act === n)?.title ?? null),
      };
      keepIds(plan, old);
    }

    await writeJson(book.at(suggestionsFile(episode)), {
      scores: timeline.map((e) => ({ sentences: e.sentences, score: scores.get(e.id)?.score ?? null, why: scores.get(e.id)?.why ?? '' })),
      titles,
    });
    if (flags.replace && old) {
      const folder = await setAside(book, [file]);
      if (folder) {
        await (await approvalsOf(book, episode)).forget([PLAN], folder);
        print(`The old plan is in ${folder}.`);
      }
    }
    await book.saveRecord(record, { inputs: inputsOf(opened), written: await writeKeepingEdits(context, book, file, plan, written) });

    const now = /** @type {import('../plan.js').OpenPlan} */ (await openPlan(book, episode));
    print(`Episode ${episode}: ${now.plan.acts.map((a) => a.scenes.length).join(', ')} scenes in acts 1 to 4. ${now.notices.length} things to look at.`);
    if (now.otherMoments) print(`WARNING: act 4 is too thin. The page ${now.otherMoments.length ? 'suggests another moment' : 'says what you can do'}.`);
    await openReview(context, `plan/${book.name}/${episode}`);
  },

  async status(book) {
    const { episodes } = await readChoices(book);
    if (!episodes.length || !existsSync(book.at(LIFE_MAP))) return { state: 'to do' };
    /** @type {import('../steps.js').Status[]} */
    const statuses = [];
    for (const { episode } of episodes) {
      const open = await openPlan(book, episode);
      if (!open) statuses.push({ episode, state: 'to do' });
      else if ((await planApproval(book, episode, open)) === 'approved') {
        const scenes = open.plan.acts.flatMap((a) => a.scenes);
        statuses.push({ episode, state: 'done', note: `${scenes.length} scenes from ${scenes.reduce((sum, s) => sum + s.sentences.length, 0)} sentences` });
      } else if ((await book.record(`plan-${episode}`))?.inputs !== inputsOf(open)) {
        statuses.push({ episode, state: 'out of date', note: 'its moment, big question or life map has changed since it was planned' });
      } else {
        const isChanged = (await planApproval(book, episode, open)) === 'changed';
        statuses.push({ episode, state: 'waiting', note: isChanged ? 'the plan has changed since it was approved' : `approve the plan${open.problems.length ? ` (${open.problems.length} things to put right first)` : ''}` });
      }
    }
    return statuses;
  },
};

// ---------- what the model is asked

/** @param {Book} book */
const systemFor = ({ settings: { title, woman } }) =>
  `You help plan an audio episode that tells part of a true life story, from notes made on a Kannada book. The book is "${title.kn}" (${title.en}). It tells the life of ${woman.kn} (${woman.en}), and "I" in it is normally her.
Use only what you are given. Never add anything you know or guess about her, her times or her places.
Answer only with lines in the form asked for, one entry on each line, its parts separated by |. No headings, no numbering, no JSON, nothing before or after.`;

/** @param {Core} core */
const heart = ({ what, before, after, question }) => `THE EPISODE
The moment: ${what}
How she is before it: ${before}
How she is after it: ${after}
The big question the listener keeps wondering about: ${question}`;

/** @param {string} system @param {Core} core @param {'before' | 'after'} side @param {Event[]} events @returns {import('../plain-lines.js').Request<Score>} */
function scoreRequest(system, core, side, events) {
  const ids = new Set(events.map((e) => e.id));
  const scale =
    side === 'before'
      ? `These events happened up to the moment. Score how much each one bears on the big question.
9 or 10: the question turns on it
7 or 8: it raises the question, makes the answer less certain, or shows plainly how she is before the moment
5 or 6: it sets up another event that matters: without it, that one would not make sense
1 to 4: it is only near the subject
0: it has nothing to do with the question`
      : `These events happened after the moment. Score how much each one shows what the moment changed.
9 or 10: she does, or is treated, plainly otherwise than before, because of the moment
7 or 8: it shows a result of the moment, or what it cost her
5 or 6: it sets up another event that shows the change
1 to 4: it might have happened without the moment
0: it has nothing to do with it`;
  return {
    system,
    prompt: `${heart(core)}

EVENTS (ID | when | where | what happens), in the order they happened:
${events.map((e) => `${e.id} | ${e.when ?? '-'} | ${e.place ?? '-'} | ${e.en}`).join('\n')}

${scale}
Most events in a life have little to do with one question, so most scores should be low.

Write one line for every event above, all ${events.length} of them, in the same order:
SCORE | ID | number from 0 to 10 | why, in at most 12 English words`,
    example: 'SCORE | E41 | 2 | It is only near the subject\nSCORE | E42 | 8 | It makes the answer less certain',
    maxTokens: 6_000,
    kinds: {
      SCORE: (id, number, why) => {
        if (!ids.has(id)) throw new BadLine(`"${id}" is not in the list`);
        if (!/^(10|\d)$/.test(number)) throw new BadLine(`"${number}" is not a whole number from 0 to 10`);
        return { id, score: Number(number), why: inEnglish(why, 'the reason') };
      },
    },
  };
}

/** @param {string} system @param {Core} core @param {Scene[]} scenes @param {import('../plan.js').Story} story */
function cardsRequest(system, core, scenes, story) {
  /** @param {string} field @param {Scene} scene */
  const cited = (field, scene) => (/^[-–—]?$/.test(field) ? [] : sentenceIds(field, scene.sentences));
  return {
    system,
    prompt: `${heart(core)}

Its scenes, each with the book's own sentences (ID | text):
${scenes.map((s, i) => `SCENE ${i + 1}\n${s.sentences.map((id) => `${id} | ${story.sentences.get(id)?.kn}`).join('\n')}`).join('\n\n')}

For each scene, write one line:
CARD | scene number | where it happens | IDs that show the place | what she does in it | IDs that show the action
Write the place and the action in short, plain English, the action in the present tense: "She counts the coins twice".
Cite only sentences of that scene, written like ${scenes[0]?.sentences[0] ?? '1.1'} or ${scenes[0]?.sentences.slice(0, 2).join(', ') ?? '1.1, 1.2'}. If none of them shows the place, write - for the place and for its IDs. Never guess.`,
    example: 'CARD | 1 | the bus stand | 41.2 | She counts her coins twice | 41.3, 41.4\nCARD | 2 | - | - | She waits for a letter | 41.9',
    maxTokens: 3_000,
    /** @param {{ scene: number }[]} lines */
    missing: (lines) => scenes.flatMap((_, i) => (lines.some((l) => l.scene === i + 1) ? [] : [`scene ${i + 1} has no line`])),
    kinds: {
      /** @param {string} number @param {string} place @param {string} placeIds @param {string} action @param {string} actionIds */
      CARD: (number, place, placeIds, action, actionIds) => {
        const scene = /^\d+$/.test(number) ? scenes[Number(number) - 1] : undefined;
        if (!scene) throw new BadLine(`there is no scene ${number}`);
        return {
          scene: Number(number),
          place: /^[-–—]?$/.test(place) ? { en: '', sentences: [] } : { en: inEnglish(place, 'the place'), sentences: cited(placeIds, scene) },
          action: { en: inEnglish(action, 'the action'), sentences: cited(actionIds, scene) },
        };
      },
    },
  };
}

/** @param {string} system @param {Core} core @param {Plan} plan @param {import('../plan.js').Story} story @returns {import('../plain-lines.js').Request<Title>} */
function titlesRequest(system, core, plan, story) {
  return {
    system,
    prompt: `${heart(core)}

${plan.acts.map((act, i) => `ACT ${i + 1}\n${act.scenes.flatMap((s) => story.eventsOf(s.sentences).map((e) => `- ${e.en}`)).join('\n') || '- (nothing yet)'}`).join('\n\n')}

Suggest a title for the episode and for each act. Listeners see all of them BEFORE they hear the story, so no title may give away or hint at the moment, how the big question is answered, or how she is afterwards. Take each from a thing, a place or a worry in the story.
Two to four words of everyday spoken Kannada, as a grandmother would say them, then the same in English.

TITLE | in Kannada | in English
ACT | 1 | in Kannada | in English
and the same for acts 2, 3 and 4.`,
    example: 'TITLE | ಹಳೇ ಪೆಟ್ಟಿಗೆ | The old trunk\nACT | 1 | ಬೀಗದ ಕೈ | The key\nACT | 2 | ಅತ್ತೆ ಮನೆ | Her aunt\'s house\nACT | 3 | ಮಳೆ ನಿಲ್ಲಲ್ಲ | The rain won\'t stop\nACT | 4 | ಖಾಲಿ ಕೋಣೆ | The empty room',
    maxTokens: 800,
    missing: (lines) => [
      ...(lines.some((l) => l.kind === 'episode') ? [] : ['there is no TITLE line']),
      ...[1, 2, 3, 4].flatMap((n) => (lines.some((l) => l.kind === 'act' && l.act === n) ? [] : [`act ${n} has no title`])),
    ],
    kinds: {
      TITLE: (kn, en) => ({ kind: 'episode', title: { kn: inKannada(kn, 'the title'), en: inEnglish(en, 'its English') } }),
      ACT: (number, kn, en) => {
        if (!/^[1-4]$/.test(number)) throw new BadLine(`there is no act ${number}`);
        return { kind: 'act', act: Number(number), title: { kn: inKannada(kn, 'the title'), en: inEnglish(en, 'its English') } };
      },
    },
  };
}
