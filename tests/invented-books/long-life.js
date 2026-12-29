// An invented life long enough to fill episodes, made by rule: each page tells one event in eight
// sentences. `modelReplies()` answers whatever the pipeline asks Sarvam about it. No line comes from a real book.

const things = ['ದೋಣಿ', 'ಬಾವಿ', 'ಹೊಲ', 'ಮಗ್ಗ', 'ಅಂಗಡಿ', 'ಗುಡ್ಡ', 'ಸಂತೆ', 'ಮಳೆ', 'ದೀಪ'];
const inEnglish = ['the boat', 'the well', 'the field', 'the loom', 'the shop', 'the hill', 'the fair', 'the rain', 'the lamp'];

/** @param {number} page @param {number} n */
const sentence = (page, n) =>
  n === 1
    ? `ಆ ದಿನ ನಾನು ${things[page % things.length]} ಹತ್ತಿರ ಹೋಗಿ ರಂಗಜ್ಜನನ್ನು ಕಂಡು ಬಹಳ ಹೊತ್ತು ಮಾತನಾಡಿದೆ.`
    : `ಪುಟ ${page} ರಲ್ಲಿ ಹೇಳಿದ ${n} ನೆಯ ಮಾತು ಇದು, ಅಂದು ನಾವು ಮಾಡಿದ ಕೆಲಸವನ್ನು ಇದು ಸ್ವಲ್ಪ ಸ್ವಲ್ಪವಾಗಿ ತಿಳಿಸುತ್ತದೆ.`;

/** A book supplied as text. Page numbers run 10 ahead of the image numbers. @param {number} pages */
export function longLife(pages) {
  return {
    settings: {
      title: { kn: 'ನನ್ನ ಊರಿನ ದಾರಿ', en: 'The Road of My Village' },
      woman: { kn: 'ಸಾವಂತ್ರಿ ಹಳ್ಳಿಮನೆ', en: 'Savantri Hallimane' },
      source: 'text',
      edition: { name: { kn: 'ಮೊದಲ ಮುದ್ರಣ', en: 'First printing' }, author: { kn: 'ಸಾವಂತ್ರಿ ಹಳ್ಳಿಮನೆ', en: 'Savantri Hallimane' }, translation: null, shortened: false },
      ranges: [{ images: [1, pages], pages: [11, pages + 10] }],
    },
    text: Array.from({ length: pages }, (_, i) => Array.from({ length: 8 }, (_, n) => sentence(i + 1, n + 1)).join(' ')).join('\f'),
  };
}

/**
 * What the model would say. Each part can be replaced, to make it say something else.
 * `scans` are the pages in the part it was given.
 */
export const usualReplies = {
  /** @param {number[]} scans */
  part: (scans) => [
    `PERSON | ${scans[0]}.1 | ರಂಗಜ್ಜ | an old neighbour`,
    ...scans.map((n) => `PLACE | ${n}.1 | ${things[n % things.length]} | where she went that day`),
    ...scans.map((n) => `EVENT | ${n}.1-${n}.8 | NEXT | ${n % 5 ? '-' : `when she was ${n}`} | ${inEnglish[n % things.length]} | She goes to ${inEnglish[n % things.length]} and talks (${n})`),
  ],
  /** @param {number[]} scans */
  moments: (scans) =>
    scans
      .filter((n) => n % 13 === 0)
      .map((n) => `MOMENT | ${n}.4 | She decides at ${inEnglish[n % things.length]} | She obeys everyone | She decides for herself | Will she ever do what she wants?`),
  /** @param {string} _prompt @returns {string[]} */
  names: (_prompt) => ['NONE'],
  /** @param {string} _prompt @returns {string[]} */
  order: (_prompt) => ['NONE'],
  /** Hooks and notes for the shelf. @returns {string[]} */
  shelf: () => [
    'HOOK | ಹೊಳೆ ದಾಟೋಕೆ ಬಿಡದ ಊರಿನ ಹುಡುಗಿ | The girl whose village would not let her cross the river',
    'HOOK | ಬಾವಿ ಹತ್ತಿರ ಮಾತಾಡೋಕೆ ಹೆದರದವಳು | The one who was not afraid to talk at the well',
    'NOTE | sexual-content | ಲೈಂಗಿಕ ವಿಷಯ | Sexual content',
    'NOTE | sexual-violence | ಲೈಂಗಿಕ ಹಿಂಸೆ | Sexual violence',
    'NOTE | domestic-violence | ಮನೆಯೊಳಗಿನ ಹಿಂಸೆ | Violence at home',
    'NOTE | self-harm | ಆತ್ಮಹತ್ಯೆ | Suicide',
    'NOTE | graphic-violence | ಭೀಕರ ಸಾವು | A violent death',
  ],
  /** Each event's score. `n` is its page. @param {number} n @param {'before' | 'after'} side @returns {number | null} */
  score: (n, side) => (side === 'before' ? (n % 3 ? 7 : 3) : n % 4 ? 2 : 8),
  /** @param {{ number: number, ids: string[] }[]} scenes */
  cards: (scenes) => scenes.map(({ number, ids }) => `CARD | ${number} | by ${inEnglish[Number(ids[0].split('.')[0]) % things.length]} | ${ids[0]} | She talks with the old neighbour (${ids[0]}) | ${ids[0]}, ${ids[1]}`),
  /** @returns {string[]} */
  titles: () => ['TITLE | ರಂಗಜ್ಜನ ಮಾತು | What Rangajja said', 'ACT | 1 | ಬಾವಿಯ ದಾರಿ | The way to the well', 'ACT | 2 | ಸಂತೆಯ ದಿನ | Fair day', 'ACT | 3 | ದೀಪದ ಬೆಳಕು | By lamplight', 'ACT | 4 | ಹೊಸ ಹೊಲ | The new field'],
  /** @param {string[]} ids */
  english: (ids) => ids.map((id) => `EN | ${id} | This is what sentence ${id} says`),
  /** @param {[number: string, kn: string][]} lines */
  captions: (lines) => lines.map(([number]) => `CAPTION | ${number} | What she says in line ${number}`),
};

/** Answers for the stand-in, whatever it is asked about the book. @param {Partial<typeof usualReplies>} [changed] */
export function modelReplies(changed = {}) {
  const say = { ...usualReplies, ...changed };
  return (/** @type {import('../stand-in/index.js').Received} */ { json }) => {
    /** @type {string} */
    const prompt = json.messages[1].content;
    const idsIn = (/** @type {string} */ text) => [...text.matchAll(/^(\d+\.\d+) \| /gm)].map((m) => m[1]);
    if (prompt.includes('HOOK | ')) return { value: say.shelf().join('\n') };
    if (prompt.includes('SCORE | ID')) {
      const side = prompt.includes('happened after the moment') ? 'after' : 'before';
      const events = [...prompt.matchAll(/^(E\d+) \| .*\((\d+)\)$/gm)].map(([, id, n]) => ({ id, score: say.score(Number(n), side) }));
      return { value: events.flatMap(({ id, score }) => (score === null ? [] : [`SCORE | ${id} | ${score} | it bears on what she wants`])).join('\n') || 'NONE' };
    }
    if (prompt.includes('CARD | scene number')) return { value: say.cards(prompt.split(/^SCENE /m).slice(1).map((part) => ({ number: parseInt(part), ids: idsIn(part) }))).join('\n') };
    if (prompt.includes('TITLE | in Kannada')) return { value: say.titles().join('\n') };
    if (prompt.includes('CAPTION | number')) return { value: say.captions([...prompt.matchAll(/^Line (\d+)(?: \((?:BOOK|ASIDE|IMAGINED)\))?: (.*)$/gm)].map(([, number, kn]) => [number, kn])).join('\n') };
    if (prompt.includes('EN | ID')) return { value: say.english(idsIn(prompt)).join('\n') || 'NONE' };
    const scans = [.../** @type {string} */ (prompt).matchAll(/^(\d+)\.1 \| /gm)].map((m) => Number(m[1]));
    const lines = prompt.includes('PERSON | IDs') ? say.part(scans) : prompt.includes('MOMENT | ID') ? say.moments(scans) : prompt.includes('order the book TELLS') ? say.order(prompt) : say.names(prompt);
    return { value: lines.join('\n') || 'NONE' };
  };
}
