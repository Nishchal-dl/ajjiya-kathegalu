// What Claude might write for the long invented life: a whole script that keeps every rule, made from
// the material the pipeline prepared. Tests change a line or two of it.

/** @typedef {{ kind: string, part: string, ids?: string, kn: string }} AnswerLine */

/** The parts asked for, each with the sentences it may cite. @param {string} input */
export function partsIn(input) {
  return input
    .split(/^=== PART /m)
    .slice(1)
    .map((text) => ({
      label: /** @type {string} */ (text.split('\n')[0]),
      ids: [...text.split(/^===/m)[0].matchAll(/^(\d+\.\d+) \| /gm)].map((m) => m[1]),
      endsAct1: text.includes('ends act 1'),
      endsAct3: text.includes('ends act 3'),
    }));
}

/** @param {string} input @param {{ first?: string, moment?: string, special?: AnswerLine[], isLast?: boolean, says?: string }} [given] `says` makes another draft say other words. @returns {AnswerLine[]} */
export function goodScript(input, { first = '8.1', moment = '26.4', special = [], isLast = true, says = 'ಕೂಗ್ತಾಳೆ' } = {}) {
  /** @param {string} part */
  const extra = (part) => special.filter((l) => l.part === part);
  return partsIn(input).flatMap(({ label, ids, endsAct1, endsAct3 }) => {
    if (label === 'opening') return [{ kind: 'ASIDE', part: label, kn: 'ಬಾ ಮಗು, ಕೂತ್ಕೋ, ಕಾಫಿ ತರ್ತೀನಿ.' }, ...extra(label), { kind: 'BOOK', part: label, ids: first, kn: 'ಸಾವಂತ್ರಿ ಆಗ ಯಾರು ಹೇಳಿದ್ರೂ ಕೇಳೋ ಹುಡುಗಿ.' }];
    if (label === 'closing') return [{ kind: 'QUESTION', part: label, kn: 'ನೀನು ಯಾವಾಗ ನಿನ್ನ ಮಾತೇ ಕೇಳಿದ್ದೆ, ಮಗು?' }];
    if (label === 'ending') return [...(isLast ? [{ kind: 'STOPS', part: label, kn: 'ಪುಸ್ತಕ ಇಲ್ಲಿಗೇ ನಿಲ್ಲುತ್ತೆ, ನಾನೂ ಇಲ್ಲೇ ನಿಲ್ತೀನಿ.' }] : []), { kind: 'ASIDE', part: label, kn: 'ಹೋಗಿ ಬಾ ಮಗು.' }];
    const story = ids.filter((id) => id !== moment).slice(0, 6).map((id, i) => ({ kind: 'BOOK', part: label, ids: id, kn: `ಅವಳು ${label} ನೇ ಜಾಗದಲ್ಲಿ ನಿಂತು ರಂಗಜ್ಜನ್ನ ${i + 1} ಸಲ ${says}.` }));
    if (endsAct1) return [...story, { kind: 'QUESTION', part: label, kn: 'ನೀನಾಗಿದ್ರೆ ಕೂಗ್ತಿದ್ಯಾ, ಮಗು?' }];
    if (endsAct3) return [...story, { kind: 'QUESTION', part: label, kn: 'ಈಗ ಏನ್ ಮಾಡ್ತಾಳೆ ಅಂತೀಯ?' }, { kind: 'MOMENT', part: label, ids: moment, kn: 'ಅವಳೇ ಹುಟ್ಟು ಹಿಡೀತಾಳೆ.' }];
    return story;
  });
}

/** As the answer file holds it. @param {AnswerLine[]} lines */
export const asAnswer = (lines) => lines.map(({ kind, part, ids, kn }) => [kind, part, ...(ids ? [ids] : []), kn].join(' | ')).join('\n');
