// An invented life long enough to fill episodes, made by rule: each page tells one event in eight
// sentences. `sarvam` answers what the life map asks about it. No line comes from a real book.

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
};

/** Answers for the stand-in, whichever part of the book it is asked about. @param {Partial<typeof usualReplies>} [changed] */
export function lifeMapReplies(changed = {}) {
  const say = { ...usualReplies, ...changed };
  return (/** @type {import('../stand-in/index.js').Received} */ { json }) => {
    const prompt = json.messages[1].content;
    const scans = [.../** @type {string} */ (prompt).matchAll(/^(\d+)\.1 \| /gm)].map((m) => Number(m[1]));
    const lines = prompt.includes('PERSON | IDs') ? say.part(scans) : prompt.includes('MOMENT | ID') ? say.moments(scans) : prompt.includes('order the book TELLS') ? say.order(prompt) : say.names(prompt);
    return { value: lines.join('\n') || 'NONE' };
  };
}
