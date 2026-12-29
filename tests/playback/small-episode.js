// The episode that the playback tests play.

/**
 * Two lines in the opening, one in each act, a closing question and a teaser of two lines. The lines
 * of acts 1 and 2 and the closing are Ajji's questions, and act 3 is the moment.
 */
export const episode = /** @type {import('../../shared/published.js').EpisodeFile} */ (
  /** @type {unknown} */ ({
    opening: [line('o1'), line('o2', 'book')],
    acts: [line('a1', 'aside', 'act-1'), line('a2', 'aside', 'before-moment'), line('a3', 'book'), line('a4', 'book')].map((l) => ({
      id: `act-${l.id}`,
      scenes: [{ id: `scene-${l.id}`, lines: [l] }],
    })),
    closing: [line('c1', 'aside', 'closing')],
    momentLine: 'a3',
    ending: { kind: 'teaser', lines: [line('t1'), line('t2')] },
    audio: {
      main: {
        file: 'public/x/1/main.mp3',
        seconds: 15,
        times: [
          { line: 'o1', start: 0.5, end: 1.5 },
          { line: 'o2', start: 2, end: 3 },
          { line: 'a1', start: 4, end: 5 },
          { line: 'a2', start: 6, end: 7 },
          { line: 'a3', start: 8, end: 9 },
          { line: 'a4', start: 10, end: 11 },
          { line: 'c1', start: 12, end: 14 },
        ],
      },
      ending: {
        file: 'public/x/1/ending.mp3',
        seconds: 4,
        times: [
          { line: 't1', start: 0.2, end: 1 },
          { line: 't2', start: 1.4, end: 3 },
        ],
      },
    },
  })
);

/** @param {string} id @param {'book' | 'aside'} [type] @param {string} [question] */
function line(id, type = 'aside', question) {
  return { type, id, kn: id, en: id, ...(question && { question }) };
}
