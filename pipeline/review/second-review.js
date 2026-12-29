// The screen of the second review: the passages against their pages, the reading pages, the captions and
// the emotion tags, and what is left of each.
import { join } from 'node:path';
import * as v from 'valibot';
import { usageOf } from '../../shared/sarvam.js';
import { limits } from '../../shared/prices.js';
import { approvalsOf } from '../approvals.js';
import { checksOf, firstReview } from '../checks.js';
import { readChoices } from '../choices.js';
import { stateOf } from '../claude-work.js';
import { compareWork } from '../compare-pages.js';
import { correctPage } from '../corrections.js';
import { Refusal } from '../files.js';
import { saveMade } from '../made-for-lines.js';
import { openScript } from '../script.js';
import { captionApproval, captionContent, originalsOf, pageApproval, pageContent, passageApproval, passageContent, secondReviewOf, tagApproval, tagContent } from '../second-review.js';
import { prepared, readEditionNotes, saveEditionNote } from '../sources.js';
import { TAGS, tagsWork, withTag } from '../tags.js';
import { action } from './action.js';
import { open } from './script.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {Awaited<ReturnType<typeof show>>['data']} SecondReviewData */
/** @typedef {SecondReviewData['passages'][number]} ShownPassage */
/** @typedef {SecondReviewData['pages'][number]} ShownPage */
/** @typedef {SecondReviewData['parts'][number]['lines'][number]} ShownLine */

/** What one button approves at once: all the passages that match, and the captions of an act that nothing speaks against. */
const PASSAGES = 'passages';
const captionsOfAct = (/** @type {string} */ act) => `captions:${act}`;

/** @param {Book} book @param {number | null} number */
async function openBoth(book, number) {
  const { episode, view } = await open(book, number);
  return { episode, view, review: await secondReviewOf(book, episode, view) };
}

/** Where the page finds an original. @param {{ picture: import('../source.js').Picture | null, isHere: boolean }} original @param {number} scan */
const shownOriginal = ({ picture, isHere }, scan) => ({ hasPicture: picture !== null, isHere, pdfPage: picture?.pdfPage ?? null, scan });

/** @param {Book} book @param {number | null} number */
async function show(book, number) {
  const { episode, view, review } = await openBoth(book, number);
  const { passages, pages, captions, tags } = review;
  const first = firstReview(view, await checksOf(book, episode, view));
  const [english, notes] = await Promise.all([prepared(book, 'english', view.open.story.sentences.values()), readEditionNotes(book)]);
  /** @param {string} name */
  const command = (name) => `node pipeline ${name} ${book.name} ${episode}`;
  const citing = (/** @type {string} */ id) => view.parts.flatMap((p) => p.lines).filter((l) => l.sentences.includes(id)).map((l) => l.kn);
  const [compared, tagged] = await Promise.all([
    review.forClaude.length ? stateOf(book, compareWork(book, episode, view, review.forClaude)) : null,
    review.untagged.length ? stateOf(book, tagsWork(book, episode, view, tags)) : null,
  ]);
  /** What a pair of commands around Claude's work is waiting for. @param {typeof compared} state @param {string} name */
  const claudeWork = (state, name) => state && { prepare: command(`prepare-${name}`), load: command(`load-${name}`), ...state };

  const matching = passages.filter((p) => !p.isApproved && !p.isDoubtful && !p.isUncompared);
  /** @param {string} act */
  const easy = (act) => captions.filter((c) => c.caption && !c.isApproved && !c.doubt && view.open.plan.acts[c.part.act - 1].id === act);

  return {
    data: {
      acts: view.open.plan.acts.map(({ id, title }) => ({ id, title })),
      steps: review.steps,
      isComplete: review.isComplete,
      /** Lines can go back to it from here, when a page turns out to say something else. */
      firstReview: { isComplete: first.isComplete, commands: [...(passages.some((p) => !english.has(p.sentence.id)) ? [command('translate')] : []), command('score'), command('script')] },
      commands: { passages: claudeWork(compared, 'passages'), tags: claudeWork(tagged, 'tags'), caption: review.uncaptioned.length || review.uncheckedCaptions.length ? command('caption') : null, record: command('record') },
      passages: passages.map(({ sentence: { id, kn, page, scan }, comparison, isApproved, isDoubtful, isUncompared, ...original }) => ({ id, kn, page, comparison, isApproved, isDoubtful, isUncompared, original: shownOriginal(original, scan), lines: citing(id), editionNote: notes[id] ?? null })),
      matching: matching.length,
      pages: pages.map(({ scan, page, sentences, leftOut, isApproved, ...original }) => ({
        scan,
        page,
        isApproved,
        original: shownOriginal(original, scan),
        /** In the page's order, those that listeners will not see marked as left out. */
        sentences: view.open.story.inBookOrder([...sentences, ...leftOut].map((s) => s.id)).map((id) => {
          const { kn, starts, kind } = /** @type {import('../life-map.js').BookSentence} */ (view.open.story.sentences.get(id));
          return { id, kn, starts, kind, isLeftOut: leftOut.some((s) => s.id === id) };
        }),
      })),
      parts: view.parts.map((part) => ({
        key: part.key,
        act: part.act,
        label: part.label,
        action: part.scene?.action.en ?? null,
        isAdult: part.isAdult,
        lines: part.lines.map((line) => {
          const { caption, isApproved, doubt } = /** @type {typeof captions[number]} */ (captions.find((c) => c.line === line));
          const tag = /** @type {typeof tags[number]} */ (tags.find((t) => t.line === line));
          return { id: line.id, kn: line.kn, type: line.type, job: line.job, caption, isApproved, doubt, tag: tag.made, isTagApproved: tag.isApproved };
        }),
      })),
      easy: Object.fromEntries(view.open.plan.acts.map(({ id }) => [id, easy(id).length])),
      tags: { most: review.most, tooMany: review.tooMany, names: Object.entries(TAGS).map(([name, use]) => ({ name, use })) },
    },
    approvable: {
      [PASSAGES]: {
        content: matching.map((p) => [p.sentence.id, p.sentence.kn]),
        parts: Object.fromEntries(matching.map((p) => [passageApproval(p.sentence.id), passageContent(p.sentence.kn)])),
        problems: [],
      },
      ...Object.fromEntries(passages.map((p) => [passageApproval(p.sentence.id), { content: passageContent(p.sentence.kn), problems: [] }])),
      ...Object.fromEntries(pages.map((p) => [pageApproval(p.scan), { content: pageContent(p), problems: [] }])),
      ...Object.fromEntries(
        view.open.plan.acts.map(({ id }) => [
          captionsOfAct(id),
          {
            content: easy(id).map((c) => [c.line.id, c.line.kn, c.caption?.en]),
            parts: Object.fromEntries(easy(id).map((c) => [captionApproval(c.line.id), captionContent(c.line, c.caption?.en ?? '')])),
            problems: [],
          },
        ]),
      ),
      ...Object.fromEntries(captions.flatMap(({ line, caption }) => (caption ? [[captionApproval(line.id), { content: captionContent(line, caption.en), problems: [] }]] : []))),
      ...Object.fromEntries(tags.flatMap(({ line, made }) => (made?.tag ? [[tagApproval(line.id), { content: tagContent(line, made.tag), problems: [] }]] : []))),
    },
  };
}

const words = v.pipe(v.string(), v.transform((s) => s.normalize('NFC').replace(/\s+/g, ' ').trim()), v.minLength(1, 'must not be blank'));

/** @type {import('./screens.js').Screen} */
export default {
  name: 'second-review',
  title: 'Second review of episode',
  async episodes(book) {
    const { episodes } = await readChoices(book);
    const written = await Promise.all(episodes.map(async ({ episode }) => ((await openScript(book, episode))?.parts.every((p) => p.isWritten) ? [episode] : [])));
    return written.flat();
  },
  show,

  /** `original/<scan>`: the file that holds the original of a page. */
  async file(book, _episode, name) {
    const scan = Number(/^original\/(\d+)$/.exec(name)?.[1]);
    const { picture } = (await originalsOf(book))(scan);
    // The name of the file is in a page's record, which anybody may edit.
    const file = picture && /^source\/([^/\\:]+)$/.exec(picture.file)?.[1];
    return file && file !== '..' ? join(book.work('source'), file) : null;
  },

  actions: {
    /** Puts the page's text right, once a person has seen it on the original. It is then as good as approved. */
    correct: action(v.strictObject({ sentence: v.string(), was: v.string(), now: words, change: v.picklist(['spelling', 'meaning']) }), async (book, { sentence, was, now, change }, number) => {
      const { episode, review } = await openBoth(book, number);
      const isCited = review.passages.some((p) => p.sentence.id === sentence);
      if (!isCited && !review.pages.some((p) => p.sentences.some((s) => s.id === sentence))) throw new Refusal('This episode does not show that sentence.');
      if (!/\p{Script=Kannada}/u.test(now)) throw new Refusal('Write the sentence as it is printed, in Kannada.');
      const corrected = await correctPage(book, { sentence, was, now, change });
      if (isCited) await (await approvalsOf(corrected, episode)).approve(passageApproval(sentence), passageContent(now));
    }),

    /** Shown with the passage in every episode. Both languages blank takes it away. Writing it approves it. */
    'edition-note': action(v.strictObject({ sentence: v.string(), kn: v.string(), en: v.string() }), async (book, { sentence, ...given }, number) => {
      const { review } = await openBoth(book, number);
      if (!review.passages.some((p) => p.sentence.id === sentence)) throw new Refusal('No line of this episode shows that sentence.');
      const [kn, en] = [given.kn, given.en].map((one) => one.normalize('NFC').replace(/\s+/g, ' ').trim());
      if (!kn && !en) return saveEditionNote(book, sentence, null);
      if (!/\p{Script=Kannada}/u.test(kn) || !/[a-z]/i.test(en) || /\p{Script=Kannada}/u.test(en)) throw new Refusal('Write the note in both languages: Kannada, and English.');
      await saveEditionNote(book, sentence, { kn, en });
    }),

    /** A caption in a person's own words is approved by writing it. */
    caption: action(v.strictObject({ line: v.string(), en: words }), async (book, { line: id, en }, number) => {
      const { episode, view, review } = await openBoth(book, number);
      const line = review.captions.find((c) => c.line.id === id)?.line;
      if (!line) throw new Refusal('That line is no longer in the script.');
      if (!/[a-z]/i.test(en) || /\p{Script=Kannada}/u.test(en)) throw new Refusal('A caption must be in English.');
      await saveMade(book, episode, view, 'caption', new Map([[id, { en, by: 'person', added: null, wrong: null }]]));
      await view.approvals.approve(captionApproval(id), captionContent(line, en));
    }),

    /** So is a tag that a person chose. Null for none. */
    tag: action(v.strictObject({ line: v.string(), tag: v.nullable(v.picklist(/** @type {import('../tags.js').Tag[]} */ (Object.keys(TAGS)))) }), async (book, { line: id, tag }, number) => {
      const { episode, view, review } = await openBoth(book, number);
      const found = review.tags.find((t) => t.line.id === id);
      if (!found) throw new Refusal('That line is no longer in the script.');
      if (tag && !found.made?.tag && review.tags.filter((t) => t.made?.tag).length >= review.most) throw new Refusal(`At most ${review.most} of these ${review.tags.length} lines can have a tag, one in five. Take another away first.`);
      if (usageOf.speak(withTag(found.line.kn, tag)).characters > limits.speakCharacters['bulbul:v4-pro']) throw new Refusal('With a tag this line is too long to be voiced.');
      await saveMade(book, episode, view, 'tag', new Map([[id, { tag, why: null, by: 'person' }]]));
      if (tag) await view.approvals.approve(tagApproval(id), tagContent(found.line, tag));
    }),
  },
};
