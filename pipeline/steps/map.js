// Builds the life map. Sarvam 105B reads the book in parts and lists what each one holds; then it is
// shown the lists and says which entries are the same, and where events told out of order belong. The
// program does the merging and ordering, checks every cited sentence, and works out the pages.
import { existsSync } from 'node:fs';
import { contentSubjects } from '../../shared/published.js';
import { setAside, writeKeepingEdits } from '../edits.js';
import { fingerprint, Refusal } from '../files.js';
import { approvalsOf } from '../approvals.js';
import { CHOICES, EPISODE_LIST, chosenMoments } from '../choices.js';
import { fitCheck, NEEDS } from '../fit.js';
import { bookSentences, LIFE_MAP, readLifeMap } from '../life-map.js';
import { paidRun } from '../paid.js';
import { BadLine, inEnglish, inEnglishOrNull, inKannada, linesJob, listedIds, NOTHING, oneOf, sentenceIds } from '../plain-lines.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {import('../life-map.js').BookSentence} BookSentence */
/** @typedef {import('../life-map.js').LifeMap} LifeMap */
/** @typedef {{ ids: string[], kn: string, en: string }} FoundName */
/** @typedef {'NEXT' | 'EARLIER' | 'LATER' | 'UNCLEAR'} Mark */
/** @typedef {{ ids: string[], mark: Mark, when: string | null, place: string | null, en: string }} FoundEvent */
/** @typedef {{ kind: 'person' | 'place', it: FoundName } | { kind: 'event', it: FoundEvent } | { kind: 'content', it: Omit<LifeMap['content'][number], 'pages'> }} Found */
/** @typedef {Omit<LifeMap['moments'][number], 'id' | 'page'>} FoundMoment */
/** @typedef {{ kind: 'same', ids: string[], en?: string } | { kind: 'after' | 'before', id: string, than: string } | { kind: 'unclear', id: string }} Tidying */
/** @typedef {{ kind: 'hook', words: import('../../shared/published.js').Both } | { kind: 'note', subject: typeof contentSubjects[number], words: import('../../shared/published.js').Both }} ShelfWords */
/** @template T @typedef {import('../plain-lines.js').Reply<T>} Reply */

/** Characters of Kannada in each part. Small, because a long part gets only its main events listed. */
const PART = 7_000;
/** Moments need a wider view: what came before, and what changed. */
const STRETCH = 45_000;
/** Characters in a list the model compares with itself, well inside its context of 128,000 tokens. */
const LIST = 200_000;
/** One-line hooks to choose from. */
const HOOKS = 3;

/** @type {import('../steps.js').Step} */
export default {
  name: 'map',
  needs: ['check-pages'],
  summary: 'Build the life map and check whether the book fits. Paid for',
  options: {
    yes: 'Spend the estimate without asking',
    replace: 'Also write over a life map a person has edited, and clear the chosen moments and their approval; the old ones are kept',
  },

  async run(context, book) {
    const { print, flags } = context;
    const sentences = await bookSentences(book);
    const inputs = await inputsOf(book, sentences);
    const system = systemFor(book);

    const parts = inParts(sentences, PART).map((part, i, all) => ({ part, before: all[i - 1]?.slice(-3) ?? [] }));
    const partJobs = parts.map(({ part, before }, i) => linesJob(`part-${numbered(i)}`, partRequest(system, part, before)));
    const momentJobs = inParts(sentences, STRETCH).map((part, i) => linesJob(`moments-${numbered(i)}`, momentsRequest(system, part)));
    const first = await paidRun(context, {
      step: 'map',
      book,
      doing: `Step 1 of 2: list people, places, events and moments, reading ${sentences.length} sentences in ${parts.length} parts`,
      jobs: [...partJobs, ...momentJobs],
    });
    /** @type {Reply<Found>[]} */
    const found = partJobs.map((job) => first.get(job.key));
    /** @type {Reply<FoundMoment>[]} */
    const moments = momentJobs.map((job) => first.get(job.key));

    const all = found.flatMap((reply) => reply.lines);
    const people = numberedNames('P', all.flatMap((f) => (f.kind === 'person' ? [f.it] : [])));
    const places = numberedNames('L', all.flatMap((f) => (f.kind === 'place' ? [f.it] : [])));
    const events = new Map(all.flatMap((f) => (f.kind === 'event' ? [f.it] : [])).sort(byStart(sentences)).map((it, i) => [`E${i + 1}`, it]));

    // One part lists each thing once, so there is nothing to compare unless there are more.
    const nameLists = parts.length > 1 ? inChunks([...people, ...places], LIST, nameRow) : [];
    const eventLists = parts.length > 1 || [...events.values()].some((e) => e.mark !== 'NEXT') ? inChunks([...events], LIST, eventRow) : [];
    if (nameLists.length > 1 || eventLists.length > 1) {
      print('WARNING: the lists are too long to compare in one piece, so the same thing may be listed twice, and an event may stay in the wrong stretch of the timeline.');
    }
    const nameJobs = nameLists.filter((list) => list.length > 1).map((list, i) => linesJob(`same-names-${numbered(i)}`, namesRequest(system, list)));
    const orderJobs = eventLists.filter((list) => list.length > 1).map((list, i) => linesJob(`order-${numbered(i)}`, orderRequest(system, list)));
    const shelfJob = linesJob('shelf-words', shelfRequest(system, book, [...events.values()], moments.flatMap((r) => r.lines)));
    const second = await paidRun(context, {
      step: 'map',
      book,
      doing: `Step 2 of 2: join entries that are the same, put ${events.size} events in the order they happened, and suggest words for the shelf`,
      jobs: [...nameJobs, ...orderJobs, shelfJob],
    });
    /** @type {Reply<ShelfWords>} */
    const shelf = second.get(shelfJob.key);
    /** @type {Reply<Tidying>[]} */
    const names = nameJobs.map((job) => second.get(job.key));
    /** @type {Reply<Tidying>[]} */
    const order = orderJobs.map((job) => second.get(job.key));

    const pageOf = new Map(sentences.map((s) => [s.id, s.page]));
    const pagesOf = (/** @type {string[]} */ ids) => [...new Set(ids.map((id) => /** @type {number} */ (pageOf.get(id))))].sort((a, b) => a - b);
    const sameNames = names.flatMap((r) => r.lines);
    /** @type {LifeMap} */
    const lifeMap = {
      people: joinNames(people, sameNames, sentences).map((p) => ({ ...p, pages: pagesOf(p.sentences) })),
      places: joinNames(places, sameNames, sentences).map((p) => ({ ...p, pages: pagesOf(p.sentences) })),
      timeline: inOrder(events, order.flatMap((r) => r.lines), sentences).map((e) => ({ ...e, pages: pagesOf(e.sentences) })),
      moments: uniqueBy(moments.flatMap((r) => r.lines), (m) => m.sentence).map((m, i) => ({
        id: `M${i + 1}`,
        page: /** @type {number} */ (pageOf.get(m.sentence)),
        ...m,
      })),
      content: all
        .flatMap((f) => (f.kind === 'content' ? [f.it] : []))
        .map((c) => ({ ...c, pages: pagesOf(c.sentences) })),
      hooks: shelf.lines.flatMap((l) => (l.kind === 'hook' ? [l.words] : [])).slice(0, HOOKS),
      notes: contentSubjects.flatMap((subject) => {
        const line = shelf.lines.find((l) => l.kind === 'note' && l.subject === subject);
        return line ? [{ subject, ...line.words }] : [];
      }),
    };

    const written = await writeKeepingEdits(context, book, LIFE_MAP, lifeMap, (await book.record('map'))?.written);
    if (flags.replace) await clearChoices(context, book);
    const replies = [...found, ...moments, ...names, ...order];
    const dropped = [...replies, shelf].reduce((sum, r) => sum + r.dropped.length, 0);
    const missing = replies.reduce((sum, r) => sum + r.missing, 0);
    await book.saveRecord('map', { inputs, written, dropped, missing });

    if (dropped) print(`WARNING: ${dropped} lines from Sarvam were dropped, because they cited a sentence that doesn't exist or were not in the form asked for. They are in ${book.work('raw', 'map')}, under "dropped".`);
    if (missing) print(`WARNING: Sarvam didn't place ${missing} events that may be told out of order, so their order is marked unclear.`);
    const kept = await readLifeMap(book);
    print(`${kept.people.length} people, ${kept.places.length} places, ${kept.timeline.length} events and ${kept.moments.length} possible moments are in ${book.at(LIFE_MAP)}.`);
    print(inWords(await fitOf(book, kept, sentences)));
  },

  async status(book) {
    const record = await book.record('map');
    if (!record || !existsSync(book.at(LIFE_MAP))) return { state: 'to do' };
    const sentences = await bookSentences(book);
    if (record.inputs !== (await inputsOf(book, sentences))) return { state: 'out of date', note: 'the pages, title or woman have changed' };
    return { state: 'done', note: inWords(await fitOf(book, await readLifeMap(book), sentences)) };
  },
};

/** The fit check on the suggested moments and any a person has chosen. @param {Book} book @param {LifeMap} lifeMap @param {BookSentence[]} sentences */
export async function fitOf(book, lifeMap, sentences) {
  const there = new Set(sentences.map((s) => s.id));
  const moments = [...(await chosenMoments(book)), ...lifeMap.moments.map((m) => m.sentence)].filter((id) => there.has(id));
  return fitCheck(lifeMap.timeline, moments, [...there]);
}

/** @param {ReturnType<typeof fitCheck>} fit */
const inWords = ({ fits, count }) =>
  fits
    ? `the book fits: ${count} moments have enough scenes around them`
    : `the book DOES NOT FIT: ${count} of the ${NEEDS.moments} moments it needs have enough scenes around them`;

/** @param {Book} book @param {BookSentence[]} sentences */
export const inputsOf = async (book, sentences) => fingerprint([book.settings.title, book.settings.woman, sentences]);

/** @param {import('../run.js').Context} context @param {Book} book */
async function clearChoices({ print }, book) {
  const folder = await setAside(book, [CHOICES]);
  if (!folder) return;
  await (await approvalsOf(book)).forget([EPISODE_LIST], folder);
  print(`Cleared the chosen moments and their approval. The old ones are in ${folder}.`);
}

// ---------- what the model is asked

/** @param {Book} book */
const systemFor = ({ settings: { title, woman } }) =>
  `You prepare notes on a true life story from numbered sentences of a Kannada book. The book is "${title.kn}" (${title.en}). It tells the life of ${woman.kn} (${woman.en}), and "I" in it is normally her.
Use only what the sentences say. Never add anything you know or guess about her, her times or her places.
Write short, plain English, except where a Kannada name is asked for. Cite only sentence IDs you were given.
Answer only with lines in the form asked for, one entry on each line, its parts separated by |. No headings, no numbering, no JSON, nothing before or after.`;

/** @param {BookSentence} s */
const row = (s) => `${s.id} | ${s.kind === 'body' ? '' : `(${s.kind}) `}${s.kn}`;

/** @param {string} system @param {BookSentence[]} part @param {BookSentence[]} before @returns {import('../plain-lines.js').Request<Found>} */
function partRequest(system, part, before) {
  const given = part.map((s) => s.id);
  const words = new Map(part.map((s) => [s.id, s.kn]));
  /** @type {(kind: 'person' | 'place') => (ids: string, kn: string, en: string) => Found} */
  const named = (kind) => (ids, kn, en) => {
    const cited = sentenceIds(ids, given);
    if (!/\p{Script=Kannada}/u.test(kn)) throw new BadLine('the name must be in Kannada');
    if (!cited.some((id) => words.get(id)?.includes(kn))) throw new BadLine(`"${kn}" is not in the sentences it cites`);
    return { kind, it: { ids: cited, kn, en: inEnglish(en, 'the description') } };
  };
  return {
    system,
    prompt: `${before.length ? `JUST BEFORE THIS PART (only to understand it, never cite these):\n${before.map((s) => s.kn).join('\n')}\n\n` : ''}SENTENCES (ID | text):
${part.map(row).join('\n')}

List four kinds of entry.

PERSON | IDs | name | who this is
One line for each person except the woman herself. Copy the name, or the word the book uses for them, exactly from a sentence you cite.

PLACE | IDs | name | what this place is to her
One line for each place where something happens. Copy the name exactly from a sentence you cite.

EVENT | first ID-last ID | order | when | where | what happens
List everything that happens, in the book's order. Start a new event when the place, the time or what is being done changes. Give the first and last sentence that tell it. Opinions, wishes and general remarks are not events.
order is one of:
  NEXT if it happened after the events on the lines above
  EARLIER if the book looks back: it happened before an event on a line above, or before what was told just before this part
  LATER if the book jumps ahead: it happened after events told further on
  UNCLEAR if the sentences don't show when it happened
when is the year, age, season or other time these sentences give, or - if they give none.
where is the place, or - if they give none.

CONTENT | IDs | subject | what the sentences mention
Only for sentences about one of these subjects: sexual-content (also sexual exploitation), sexual-violence, domestic-violence, self-harm (also suicide), graphic-violence (also graphic death). Child marriage, ordinary deaths, insults and poverty do not count on their own. Leave these lines out if there are none.

IDs are written like ${given[0]} or ${given[0]}, ${given.at(-1)}. If the part holds none of the four kinds, write only ${NOTHING}.`,
    example: `PERSON | 41.2, 41.6 | ಕಮಲಮ್ಮ | her aunt, who runs a school
PLACE | 41.3 | ಬಸ್ ನಿಲ್ದಾಣ | where she waits for her brother
EVENT | 41.1-41.4 | NEXT | age ten | the bus stand | She waits all day for her brother.
EVENT | 41.5-41.6 | NEXT | that evening | her aunt's house | Her aunt takes her in.
EVENT | 41.7-41.9 | EARLIER | the year before | - | Her brother leaves for the city.`,
    maxTokens: 5_000,
    kinds: {
      PERSON: named('person'),
      PLACE: named('place'),
      EVENT: (ids, order, when, where, what) => ({
        kind: 'event',
        it: {
          ids: sentenceIds(ids, given),
          mark: oneOf(order, ['NEXT', 'EARLIER', 'LATER', 'UNCLEAR']),
          when: inEnglishOrNull(when, 'when'),
          place: inEnglishOrNull(where, 'where'),
          en: inEnglish(what, 'what happens'),
        },
      }),
      CONTENT: (ids, subject, what) => ({
        kind: 'content',
        it: { subject: oneOf(subject, contentSubjects), en: inEnglish(what, 'the description'), sentences: sentenceIds(ids, given) },
      }),
    },
  };
}

/** @param {string} system @param {BookSentence[]} part @returns {import('../plain-lines.js').Request<FoundMoment>} */
function momentsRequest(system, part) {
  const given = part.map((s) => s.id);
  return {
    system,
    prompt: `SENTENCES (ID | text):
${part.map(row).join('\n')}

An audio episode is built around one MOMENT: something she does, or that happens to her, after which she cannot go back to how she was. It is an action at one place and time, not a feeling, an opinion or a summary. It need not be dramatic, and most lively scenes are not moments.
Suggest up to 6 moments from these sentences, far apart from each other. Fewer is better than weak ones.

MOMENT | ID | what happens | before | after | question
ID is the one sentence in which it happens.
before is how she is, or how things stand for her, before it.
after is the opposite, once it has happened.
question is what a listener would keep wondering until this moment. It must not give the moment away.

If there is no real moment here, write only ${NOTHING}.`,
    example: 'MOMENT | 41.8 | She gives her aunt back the key. | She does as her aunt says | She decides for herself | Will she ever leave that house?',
    maxTokens: 2_000,
    kinds: {
      MOMENT: (id, en, before, after, question) => {
        const [sentence, ...more] = sentenceIds(id, given);
        if (more.length) throw new BadLine('it must cite one sentence');
        return {
          sentence,
          en: inEnglish(en, 'what happens'),
          before: inEnglish(before, 'before'),
          after: inEnglish(after, 'after'),
          question: inEnglish(question, 'the question'),
        };
      },
    },
  };
}

/** @param {[string, FoundName]} entry */
const nameRow = ([id, { kn, en }]) => `${id} | ${kn} | ${en}`;
/** @param {[string, FoundEvent]} entry */
const eventRow = ([id, { mark, when, place, en }]) => `${id} | ${mark} | ${when ?? '-'} | ${place ?? '-'} | ${en}`;

/** @param {ReadonlySet<string>} listed @param {string} list */
function sameEntries(listed, list) {
  const ids = listedIds(list, listed);
  if (ids.length < 2) throw new BadLine('it must join at least two entries');
  if (new Set(ids.map((id) => id[0])).size > 1) throw new BadLine('it joins a person with a place');
  return ids;
}

/** @param {string} system @param {[string, FoundName][]} list @returns {import('../plain-lines.js').Request<Tidying>} */
function namesRequest(system, list) {
  const listed = new Set(list.map(([id]) => id));
  return {
    system,
    prompt: `This list was made from the book part by part, so one person (P) or place (L) can be in it more than once, under different names or endings.

ID | name | description
${list.map(nameRow).join('\n')}

For each person or place that is in the list more than once, write one line:
SAME | IDs, separated by commas | who or what it is, in one description
Join entries only when you are sure. Two people can share a name, or a word such as "mother".
If nothing is in the list twice, write only ${NOTHING}.`,
    maxTokens: 4_000,
    kinds: { SAME: (ids, en) => ({ kind: 'same', ids: sameEntries(listed, ids), en: inEnglish(en, 'the description') }) },
  };
}

/** @param {string} system @param {[string, FoundEvent][]} list @returns {import('../plain-lines.js').Request<Tidying>} */
function orderRequest(system, list) {
  const events = new Map(list);
  /** @param {string} id */
  const outOfPlace = (id) => events.get(id)?.mark !== 'NEXT';
  /** @param {'after' | 'before'} kind @returns {(id: string, than: string) => Tidying} */
  const move = (kind) => (a, b) => {
    const [id, than] = [a, b].map((x) => listedIds(x, events)[0]);
    if (id === than) throw new BadLine('it places an event beside itself');
    if (!outOfPlace(id)) throw new BadLine(`${id} is marked NEXT, so it stays where it is`);
    return { kind, id, than };
  };
  return {
    system,
    prompt: `These are the events of the book in the order the book TELLS them.

ID | order | when | where | what happens
${list.map(eventRow).join('\n')}

1. The book may tell the same event twice. For each event that is in the list more than once, write:
SAME | IDs, separated by commas
Join them only when you are sure they are one event, not two of a kind.

2. NEXT events are in the right order. Every event marked EARLIER, LATER or UNCLEAR may be out of place. For each of those, write one line saying where it belongs in the order things HAPPENED:
AFTER | its ID | ID of the event it happened just after
BEFORE | its ID | ID of the event it happened just before
UNCLEAR | its ID
Use the times, ages and places given. Write UNCLEAR whenever the list doesn't show it: a wrong place is worse than none.

If there is nothing to write, write only ${NOTHING}.`,
    maxTokens: 6_000,
    kinds: {
      SAME: (ids) => ({ kind: 'same', ids: sameEntries(new Set(events.keys()), ids) }),
      AFTER: move('after'),
      BEFORE: move('before'),
      UNCLEAR: (id) => ({ kind: 'unclear', id: listedIds(id, events)[0] }),
    },
    missing(lines) {
      const settled = new Set(lines.flatMap((l) => (l.kind === 'same' ? l.ids : [l.id])));
      return [...events.keys()].filter((id) => outOfPlace(id) && !settled.has(id)).map((id) => `${id} has no AFTER, BEFORE or UNCLEAR line`);
    },
  };
}

/** @param {string} system @param {Book} book @param {FoundEvent[]} events @param {FoundMoment[]} moments @returns {import('../plain-lines.js').Request<ShelfWords>} */
function shelfRequest(system, { settings: { woman } }, events, moments) {
  const [some] = inChunks(events, LIST, (e) => e.en);
  /** @param {string} kn @param {string} en */
  const both = (kn, en) => ({ kn: inKannada(kn, 'the first part'), en: inEnglish(en, 'the second part') });
  return {
    system,
    prompt: `What happens in the book:
${some?.map((e) => `- ${e.en}`).join('\n') ?? '-'}

THE SURPRISES. Never give any of these away, or hint at them:
${moments.map((m) => `- ${m.en}`).join('\n') || '-'}

1. Listeners choose a book from a shelf by one line about it. Suggest ${HOOKS} different lines, each of at most 12 words, that make someone want to hear about ${woman.kn}. Say who she was or what she was up against, never what came of it. Everyday spoken Kannada, as a grandmother would say it, then the same in English.
HOOK | in Kannada | in English

2. Some episodes carry a short note naming a painful subject. For each of these five subjects, write how such a note would name it: one to four words that anyone would understand and that shame nobody. Kannada, then English. Name the subject only, nothing from this book.
${contentSubjects.map((s) => `NOTE | ${s} | in Kannada | in English`).join('\n')}`,
    example: 'HOOK | ಒಂದು ಪೆಟ್ಟಿಗೆ ಹಿಡ್ಕೊಂಡು ಊರು ಬಿಟ್ಟ ಹುಡುಗಿ ಇವಳು. | A girl who left home with one trunk.\nNOTE | self-harm | ಆತ್ಮಹತ್ಯೆಯ ವಿಷಯ | Suicide',
    maxTokens: 1_200,
    kinds: {
      HOOK: (kn, en) => ({ kind: 'hook', words: both(kn, en) }),
      NOTE: (subject, kn, en) => ({ kind: 'note', subject: oneOf(subject, contentSubjects), words: both(kn, en) }),
    },
    missing: (lines) => [
      ...(lines.some((l) => l.kind === 'hook') ? [] : ['there is no HOOK line']),
      ...contentSubjects.filter((s) => !lines.some((l) => l.kind === 'note' && l.subject === s)).map((s) => `${s} has no NOTE line`),
    ],
  };
}

// ---------- putting the replies together

/** The same name for the same kind of thing in several parts is one entry. @param {string} letter @param {FoundName[]} found @returns {Map<string, FoundName>} */
function numberedNames(letter, found) {
  /** @type {Map<string, FoundName>} */
  const byName = new Map();
  for (const { ids, kn, en } of found) {
    const known = byName.get(kn);
    byName.set(kn, known ? { ...known, ids: [...new Set([...known.ids, ...ids])] } : { ids, kn, en });
  }
  return new Map([...byName.values()].map((it, i) => [`${letter}${i + 1}`, it]));
}

/** Groups of IDs that are the same thing, joined where they overlap. @param {Iterable<string>} ids @param {Tidying[]} lines @returns {string[][]} */
function groups(ids, lines) {
  const groupOf = new Map([...ids].map((id) => [id, [id]]));
  for (const line of lines) {
    if (line.kind !== 'same') continue;
    const [first, ...rest] = line.ids.filter((id) => groupOf.has(id));
    for (const id of rest) {
      const [into, from] = [groupOf.get(first) ?? [], groupOf.get(id) ?? []];
      if (into === from) continue;
      into.push(...from);
      for (const moved of from) groupOf.set(moved, into);
    }
  }
  return [...new Set(groupOf.values())];
}

/** @param {Map<string, FoundName>} names @param {Tidying[]} lines @param {BookSentence[]} sentences */
function joinNames(names, lines, sentences) {
  return groups(names.keys(), lines).map((ids) => {
    const [first, ...others] = ids.map((id) => /** @type {FoundName} */ (names.get(id)));
    const joined = lines.find((l) => l.kind === 'same' && l.ids.some((id) => ids.includes(id)));
    return {
      id: ids[0],
      kn: first.kn,
      alsoCalled: others.map((o) => o.kn),
      en: (joined?.kind === 'same' && joined.en) || first.en,
      sentences: inBookOrder([first, ...others].flatMap((n) => n.ids), sentences),
    };
  });
}

/**
 * The events in the order they happened. Those marked NEXT keep the book's order, and each of the others
 * goes beside the one the model named. An event that can't be placed stays put and is marked unclear.
 * @param {Map<string, FoundEvent>} events In the book's order. @param {Tidying[]} lines @param {BookSentence[]} sentences
 */
function inOrder(events, lines, sentences) {
  const at = new Map([...events.keys()].map((id, i) => [id, i]));
  const position = (/** @type {string} */ id) => /** @type {number} */ (at.get(id));
  /** The event that speaks for each group: one that is in its right place, if there is one. @type {Map<string, string>} */
  const leaderOf = new Map();
  /** @type {Map<string, string[]>} */
  const members = new Map();
  for (const group of groups(events.keys(), lines)) {
    group.sort((a, b) => position(a) - position(b));
    const leader = group.find((id) => events.get(id)?.mark === 'NEXT') ?? group[0];
    members.set(leader, group);
    for (const id of group) leaderOf.set(id, leader);
  }
  const leaders = [...members.keys()].sort((a, b) => position(a) - position(b));

  /** @type {Map<string, { kind: 'after' | 'before', than: string }>} */
  const moves = new Map();
  for (const line of lines) {
    if (line.kind !== 'after' && line.kind !== 'before') continue;
    const [id, than] = [line.id, line.than].map((x) => /** @type {string} */ (leaderOf.get(x)));
    if (events.get(id)?.mark !== 'NEXT' && id !== than && !moves.has(id)) moves.set(id, { kind: line.kind, than });
  }
  // Placed beside each other in a ring, they say nothing about when any of them happened.
  const inRing = leaders.filter((id) => {
    const passed = new Set();
    let next = moves.get(id)?.than;
    for (; next && next !== id && !passed.has(next); next = moves.get(next)?.than) passed.add(next);
    return next === id;
  });
  for (const id of inRing) moves.delete(id);
  /** An event placed beside an unclear one is no clearer. @param {string} id @returns {boolean} */
  const isUnclear = (id) => {
    if (events.get(id)?.mark === 'NEXT') return false;
    const move = moves.get(id);
    return !move || isUnclear(move.than);
  };

  /** @type {string[]} */
  const ordered = [];
  /** @param {string} id */
  const place = (id) => {
    const beside = (/** @type {string} */ kind) => leaders.filter((other) => moves.get(other)?.than === id && moves.get(other)?.kind === kind);
    beside('before').forEach(place);
    ordered.push(id);
    beside('after').forEach(place);
  };
  for (const id of leaders) if (!moves.has(id)) place(id);

  return ordered.map((id) => {
    const group = (members.get(id) ?? []).map((m) => /** @type {FoundEvent} */ (events.get(m)));
    const leader = /** @type {FoundEvent} */ (events.get(id));
    return {
      id,
      en: leader.en,
      when: leader.when ?? group.find((e) => e.when)?.when ?? null,
      place: leader.place ?? group.find((e) => e.place)?.place ?? null,
      bookOrder: leaders.indexOf(id) + 1,
      orderUnclear: isUnclear(id),
      sentences: inBookOrder(group.flatMap((e) => e.ids), sentences),
    };
  });
}

/** @param {string[]} ids @param {BookSentence[]} sentences */
const inBookOrder = (ids, sentences) => {
  const wanted = new Set(ids);
  return sentences.filter((s) => wanted.has(s.id)).map((s) => s.id);
};

/** @param {BookSentence[]} sentences @returns {(a: { ids: string[] }, b: { ids: string[] }) => number} */
const byStart = (sentences) => {
  const at = new Map(sentences.map((s, i) => [s.id, i]));
  return (a, b) => (at.get(a.ids[0]) ?? 0) - (at.get(b.ids[0]) ?? 0);
};

/** @template T @param {T[]} all @param {(one: T) => unknown} key */
const uniqueBy = (all, key) => [...new Map(all.toReversed().map((one) => [key(one), one])).values()].toReversed();

/** Parts of the book that never cut a paragraph in two. @param {BookSentence[]} sentences @param {number} most */
function inParts(sentences, most) {
  /** @type {BookSentence[][]} */
  const paragraphs = [];
  for (const sentence of sentences) {
    if (sentence.starts) paragraphs.push([]);
    paragraphs[paragraphs.length - 1].push(sentence);
  }
  return inChunks(paragraphs, most, (p) => p.map((s) => s.kn).join(' ')).map((part) => part.flat());
}

/** Groups in order, each within the size unless one item alone is larger. @template T @param {T[]} items @param {number} most @param {(item: T) => string} words @returns {T[][]} */
function inChunks(items, most, words) {
  /** @type {T[][]} */
  const chunks = [];
  let size = Infinity;
  for (const item of items) {
    const { length } = words(item);
    if (size + length > most) {
      chunks.push([]);
      size = 0;
    }
    chunks[chunks.length - 1].push(item);
    size += length;
  }
  return chunks;
}

/** @param {number} i */
const numbered = (i) => String(i + 1).padStart(3, '0');
