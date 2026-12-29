// The files a published book is made of: one book file, and for each episode an episode file for the
// app and an answer file only the Worker reads. Then the list of shared recordings, for all books. This
// is the only definition of their shape: the types come from it, and `published()` is the one check,
// used before anything is written to R2.
//
// `file` values are full R2 keys. Anything under `public/` is served at the address `fileUrl()` gives.
import * as v from 'valibot';

export const FORMAT = 1;

/** @typedef {v.InferOutput<typeof BookFile>} BookFile */
/** @typedef {v.InferOutput<typeof EpisodeFile>} EpisodeFile */
/** @typedef {v.InferOutput<typeof AnswerFile>} AnswerFile */
/** @typedef {v.InferOutput<typeof BookList>} BookList */
/** @typedef {v.InferOutput<typeof RecordingList>} RecordingList */
/** @typedef {keyof RecordingList['recordings']} RecordingKind */
/** @typedef {v.InferOutput<typeof SharedRecording>} SharedRecording */
/** @typedef {v.InferOutput<typeof Line>} Line */
/** @typedef {v.InferOutput<typeof Passage>} Passage */
/** @typedef {v.InferOutput<typeof Edition>} Edition */
/** @typedef {v.InferOutput<typeof ContentNote>} ContentNote */
/** @typedef {v.InferOutput<typeof Both>} Both */
/** @typedef {v.InferOutput<typeof Recording>} Recording */
/** @typedef {v.InferOutput<typeof LifeMapEntry>} LifeMapEntry */
/**
 * A book as the app receives it: the book file without the private file names.
 * @typedef {Omit<BookFile, 'episodes'> & { episodes: Omit<BookFile['episodes'][number], 'answerFile'>[] }} BookForApp
 */

// ---------- small parts

const text = v.pipe(v.string(), v.regex(/\S/, 'must not be blank'));
/** The same words in Kannada and in English. */
export const Both = v.strictObject({ kn: text, en: text });
/** A permanent random ID: it stays with its act, scene or line through every edit. */
const id = v.pipe(v.string(), v.regex(/^[a-z0-9]{12}$/, 'must be a random ID of 12 letters or digits'));
/** A book's name in addresses. `api` and `files` would hide behind the Worker's own addresses. */
export const bookName = v.pipe(
  v.string(),
  v.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'must be lower-case words joined by hyphens'),
  v.check((name) => !['api', 'files', 'assets', 'l'].includes(name), 'is an address the app itself uses'),
);
const counting = v.pipe(v.number(), v.integer(), v.minValue(1));
const seconds = v.pipe(v.number(), v.minValue(0));
export { id as permanentId, counting as episodeNumber };
/** @param {'public' | 'private'} area @param {string} extension */
const key = (area, extension) =>
  v.pipe(
    v.string(),
    v.regex(new RegExp(`^${area}(/[a-z0-9][a-z0-9-]*)+\\.(${extension})$`), `must be a .${extension} file in ${area}/`),
  );

// ---------- book file and list of books

/** Which printed book the Kannada words come from. */
export const Edition = v.strictObject({
  /** Which edition or printing, without the book's title. */
  name: Both,
  author: Both,
  /** Null when the book was written in Kannada. */
  translation: v.nullable(v.strictObject({ translator: Both, from: Both })),
  shortened: v.boolean(),
});

/** What an episode is marked for. */
export const contentSubjects = /** @type {const} */ (['sexual-content', 'sexual-violence', 'domestic-violence', 'self-harm', 'graphic-violence']);
/** @typedef {typeof contentSubjects[number]} ContentSubject */
export const ContentNote = v.strictObject({
  /** One short line naming the subjects, never the moment. */
  text: Both,
  subjects: v.pipe(v.array(v.picklist(contentSubjects)), v.minLength(1)),
});

const BookFile = v.pipe(
  v.strictObject({
    format: v.literal(FORMAT),
    book: bookName,
    title: Both,
    woman: Both,
    hook: Both,
    edition: Edition,
    /** Names the subjects of all the marked episodes. Null when none is marked. */
    contentNote: v.nullable(ContentNote),
    episodes: v.pipe(
      v.array(
        v.strictObject({
          episode: counting,
          title: Both,
          contentNote: v.nullable(ContentNote),
          file: key('public', 'json'),
          answerFile: key('private', 'json'),
        }),
      ),
      v.minLength(1),
      v.check((all) => increasing(all.map((e) => e.episode)), 'episode numbers must go up'),
    ),
  }),
  v.check((book) => {
    const inEpisodes = new Set(book.episodes.flatMap((e) => e.contentNote?.subjects ?? []));
    const onBook = new Set(book.contentNote?.subjects ?? []);
    return inEpisodes.size === onBook.size && [...inEpisodes].every((s) => onBook.has(s));
  }, "the book's content note must name exactly the subjects of its marked episodes"),
);

/** `live/books.json`: which books are on the shelf, in order. Their details are in each book file. */
const BookList = v.strictObject({ format: v.literal(FORMAT), books: v.array(bookName) });

// ---------- episode file

const Passage = v.strictObject({
  /** The number printed on the page. */
  page: counting,
  /** The position of the page's image in the scan. */
  scan: counting,
  /** The book's exact words. */
  kn: text,
  en: text,
  /** Set when the Kannada edition is known to differ from the original here. */
  editionNote: v.nullable(Both),
});

/** Which of Ajji's three questions a line can be. */
export const QUESTIONS = /** @type {const} */ (['act-1', 'before-moment', 'closing']);
const Line = v.variant('type', [
  v.strictObject({ type: v.literal('book'), id, kn: text, en: text, passages: v.pipe(v.array(Passage), v.minLength(1)) }),
  v.strictObject({ type: v.literal('dramatised'), id, kn: text, en: text }),
  v.strictObject({
    type: v.literal('aside'),
    id,
    kn: text,
    en: text,
    /** Set on Ajji's questions: which of the three this is. */
    question: v.optional(v.picklist(QUESTIONS)),
  }),
]);
const lines = v.pipe(v.array(Line), v.minLength(1));

/** One joined recording. Every line in it has its times, in seconds from the start of the file. */
const Recording = v.strictObject({
  file: key('public', 'mp3'),
  seconds,
  times: v.pipe(
    v.array(v.strictObject({ line: id, start: seconds, end: seconds })),
    v.check(
      (times) => times.every((t, i) => t.start < t.end && (i === 0 || times[i - 1].end <= t.start)),
      'line times must follow one another without overlapping',
    ),
  ),
});

const ReadingPage = v.strictObject({
  page: counting,
  scan: counting,
  /** Null when there is no photo of the printed page. */
  photo: v.nullable(key('public', 'jpg|png|webp')),
  /** Paragraphs of sentences. A sentence that runs over the page break is split between the two pages. */
  paragraphs: v.pipe(
    v.array(
      v.pipe(
        v.array(
          v.strictObject({
            kn: text,
            en: text,
            /** Whether the episode used this sentence as a passage. */
            used: v.boolean(),
          }),
        ),
        v.minLength(1),
      ),
    ),
    v.minLength(1),
  ),
});

const EpisodeFile = v.pipe(
  v.strictObject({
    format: v.literal(FORMAT),
    book: bookName,
    episode: counting,
    title: Both,
    contentNote: v.nullable(ContentNote),
    /** The general opening. */
    opening: lines,
    acts: v.pipe(
      v.array(
        v.strictObject({
          id,
          title: Both,
          scenes: v.pipe(v.array(v.strictObject({ id, lines })), v.minLength(1)),
        }),
      ),
      v.length(4, 'an episode has four acts'),
    ),
    /** After the last scene: ends with the closing question. */
    closing: lines,
    ending: v.strictObject({ kind: v.picklist(['teaser', 'farewell']), lines }),
    /** The line that is the moment, so the app can keep it hidden until it is spoken. */
    momentLine: id,
    audio: v.strictObject({
      /** General opening to closing question. */
      main: Recording,
      /** Teaser or farewell. */
      ending: Recording,
    }),
    readingPages: v.pipe(
      v.array(ReadingPage),
      v.minLength(2),
      v.maxLength(3),
      v.check((pages) => pages.every((p, i) => i === 0 || p.page === pages[i - 1].page + 1), 'must be in one unbroken stretch'),
    ),
  }),
  // The checks below compare parts with each other, so they run once every part has the right shape.
  v.rawCheck(({ dataset, addIssue }) => {
    if (!dataset.typed) return;
    const episode = dataset.value;
    /** @param {boolean} ok @param {string} message */
    const expect = (ok, message) => void (ok || addIssue({ message }));

    const main = mainLines(episode);
    const all = [...main, ...episode.ending.lines];
    const ids = [...all, ...episode.acts, ...episode.acts.flatMap((a) => a.scenes)].map((x) => x.id);
    expect(new Set(ids).size === ids.length, 'every act, scene and line needs its own ID');

    /** @param {Line[]} spoken @param {Recording} recording */
    const timed = (spoken, recording) =>
      spoken.map((l) => l.id).join() === recording.times.map((t) => t.line).join() &&
      (recording.times.at(-1)?.end ?? 0) <= recording.seconds;
    expect(timed(main, episode.audio.main), 'audio.main must time every line from the opening to the closing question, in order');
    expect(timed(episode.ending.lines, episode.audio.ending), 'audio.ending must time every line of the teaser or farewell, in order');

    const questions = all.filter((l) => l.type === 'aside' && l.question);
    const moment = main.findIndex((l) => l.id === episode.momentLine);
    const inAct = (/** @type {number} */ n) => episode.acts[n - 1].scenes.flatMap((s) => s.lines);
    expect(questions.length === 3, 'an episode has three of Ajji\'s questions');
    expect(asks(inAct(1).at(-1)) === 'act-1', 'act 1 must end with a question');
    expect(inAct(3).at(-1)?.id === episode.momentLine, 'act 3 must end with the moment');
    expect(main[moment]?.type === 'book', 'the moment must be a book line');
    expect(asks(main[moment - 1]) === 'before-moment', 'a question must come just before the moment');
    expect(asks(episode.closing.at(-1)) === 'closing', 'the closing question must come last');
    expect(
      episode.acts.every((_, i) => inAct(i + 1).filter((l) => l.type === 'dramatised').length <= 1),
      'an act has at most one dramatised line',
    );

    const momentPages = main[moment]?.type === 'book' ? main[moment].passages.map((p) => p.page) : [];
    expect(
      episode.readingPages.some((p) => momentPages.includes(p.page)),
      "the reading pages must include the moment's page",
    );
  }),
);

// ---------- answer file

const LifeMapEntry = v.strictObject({
  kn: text,
  en: text,
  pages: v.pipe(v.array(counting), v.minLength(1)),
  /** The scene from which the listener has heard enough to be told this. Null: not in this episode. */
  from: v.nullable(id),
  /** Not in this episode, but in one after it. Only then may Ajji say that it is coming. */
  isComing: v.boolean(),
});

const AnswerFile = v.strictObject({
  format: v.literal(FORMAT),
  book: bookName,
  episode: counting,
  /** Every source sentence the episode's plan uses, not only the passages its script cites. */
  sentences: v.pipe(
    v.array(
      v.strictObject({
        number: counting,
        page: counting,
        scan: counting,
        /** The book's exact words: what an answer is checked against, and what its page tag shows. */
        kn: text,
        /** The spoken source Ajji answers from. Never shown to the listener. */
        spoken: text,
        en: text,
        from: id,
      }),
    ),
    v.minLength(1),
    v.check((all) => new Set(all.map((s) => s.number)).size === all.length, 'sentence numbers must differ'),
  ),
  lifeMap: v.strictObject({
    people: v.array(LifeMapEntry),
    places: v.array(LifeMapEntry),
    timeline: v.array(LifeMapEntry),
    moments: v.array(LifeMapEntry),
  }),
});

// ---------- shared recordings

/** The fewest and most versions of each kind of shared recording. */
export const VERSIONS = /** @satisfies {Record<string, [fewest: number, most: number]>} */ ({
  thinking: [3, 4],
  'not-in-book': [3, 4],
  'coming-later': [3, 4],
  'off-topic': [3, 4],
  'not-heard': [3, 4],
  'not-sure': [3, 4],
  'wont-say': [3, 4],
  'ai-character': [3, 4],
  apology: [3, 4],
  reaction: [3, 4],
  bridging: [6, 10],
  introduction: [1, 1],
  'settling-on-child': [1, 1],
});

/** One version of a shared recording. All of it is an aside of Ajji's. */
const SharedRecording = v.strictObject({
  kn: text,
  /** Its caption. */
  en: text,
  file: key('public', 'mp3'),
  /** How long it is. */
  seconds: v.pipe(v.number(), v.gtValue(0)),
});
/** @param {number} fewest @param {number} most */
const versions = (fewest, most) =>
  v.pipe(
    v.array(SharedRecording),
    v.minLength(fewest, `needs at least ${fewest} version${fewest > 1 ? 's' : ''}`),
    v.maxLength(most, `has more than ${most} version${most > 1 ? 's' : ''}`),
    v.check((all) => new Set(all.map((one) => one.kn)).size === all.length, 'versions must differ'),
  );

/** `live/recordings.json`: Ajji's words recorded once for all books, in every version. */
const RecordingList = v.strictObject({
  format: v.literal(FORMAT),
  recordings: v.strictObject({
    /** Played as soon as a question is sent. */
    thinking: versions(...VERSIONS.thinking),
    'not-in-book': versions(...VERSIONS['not-in-book']),
    'coming-later': versions(...VERSIONS['coming-later']),
    'off-topic': versions(...VERSIONS['off-topic']),
    /** She couldn't hear, and asks to say it again. */
    'not-heard': versions(...VERSIONS['not-heard']),
    /** Not sure enough to say. It must not say that the book is silent. */
    'not-sure': versions(...VERSIONS['not-sure']),
    /** "I won't go into that", for graphic detail. */
    'wont-say': versions(...VERSIONS['wont-say']),
    'ai-character': versions(...VERSIONS['ai-character']),
    /** Something went wrong: she is sorry and goes on. */
    apology: versions(...VERSIONS.apology),
    /** A general one, for any reply: also a painful one or a guess, so neither cheerful nor a word on whether it is right. */
    reaction: versions(...VERSIONS.reaction),
    /** Bridging lines. */
    bridging: versions(...VERSIONS.bridging),
    /** The name screen: who she is, and the question what to call the listener. */
    introduction: versions(...VERSIONS.introduction),
    /** The name screen: settling on ಮಗು. */
    'settling-on-child': versions(...VERSIONS['settling-on-child']),
  }),
});

// ---------- using the files

const kinds = { books: BookList, book: BookFile, episode: EpisodeFile, answer: AnswerFile, recordings: RecordingList };

/**
 * Returns the file if it is a valid published file of this kind, and throws listing every problem if not.
 * @template {keyof typeof kinds} K
 * @param {K} kind
 * @param {unknown} file
 * @returns {v.InferOutput<(typeof kinds)[K]>}
 */
export function published(kind, file) {
  const result = v.safeParse(kinds[kind], file);
  if (result.success) return /** @type {any} */ (result.output);
  const problems = result.issues.map((issue) => `  ${v.getDotPath(issue) ?? '(whole file)'}: ${issue.message}`);
  throw new Error(`Not a valid ${kind} file:\n${problems.join('\n')}`);
}

/** Every line in the main recording, in the order it is spoken. @param {EpisodeFile} episode */
export function mainLines(episode) {
  return [...episode.opening, ...episode.acts.flatMap((a) => a.scenes.flatMap((s) => s.lines)), ...episode.closing];
}

/** Every line of the episode, across both recordings. @param {EpisodeFile} episode */
export const spokenLines = (episode) => [...mainLines(episode), ...episode.ending.lines];

/** R2 keys in `live/`, the only files that are ever replaced. */
export const liveKeys = {
  books: 'live/books.json',
  recordings: 'live/recordings.json',
  /** @param {string} book */
  book: (book) => `live/book/${book}.json`,
};

/** The address the Worker serves a public R2 key at. @param {string} key */
export const fileUrl = (key) => key.replace(/^public\//, '/files/');

/** Which of Ajji's questions a line is, if it is one. @param {Line | undefined} line */
export const asks = (line) => (line?.type === 'aside' ? line.question : undefined);

/** @param {number[]} numbers */
const increasing = (numbers) => numbers.every((n, i) => i === 0 || n > numbers[i - 1]);
