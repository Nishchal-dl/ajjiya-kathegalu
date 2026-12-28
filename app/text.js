// Every Kannada word of the interface, so the project owner can approve them in one place.
// DRAFT: not approved yet. Each has its meaning in English, which some screens also show.
// Words that belong to a book or an episode come from its published files instead.

export const text = {
  appName: { kn: 'ಅಜ್ಜಿಯ ಕಥೆಗಳು', en: "Grandmother's Stories" },
  aboutAjji: {
    kn: 'ಅಜ್ಜಿ ಒಂದು AI ಪಾತ್ರ. ಅವರು ಹೇಳೋ ಕಥೆಗಳು ನಿಜ, ನಿಜವಾದ ಪುಸ್ತಕಗಳಿಂದ ಬಂದವು.',
    en: 'Ajji is an AI character. The stories she tells are true and come from real books.',
  },
  /** @param {import('../shared/published.js').Both} translator @param {import('../shared/published.js').Both} from */
  translatedBy: (translator, from) => ({
    kn: `ಕನ್ನಡ ಅನುವಾದ: ${translator.kn}. ಮೂಲ ಭಾಷೆ: ${from.kn}.`,
    en: `Kannada translation by ${translator.en}, from ${from.en}.`,
  }),
  shortened: { kn: 'ಇದು ಸಂಕ್ಷಿಪ್ತ ಆವೃತ್ತಿ.', en: 'This edition is shortened.' },
  /** @param {number} number */
  episode: (number) => ({ kn: `ಕಂತು ${kannadaNumber(number)}`, en: `Episode ${number}` }),

  backToShelf: { kn: 'ಎಲ್ಲಾ ಕಥೆಗಳು', en: 'All stories' },
  play: { kn: 'ಕಥೆ ಕೇಳು', en: 'Play the story' },
  pause: { kn: 'ನಿಲ್ಲಿಸು', en: 'Pause' },
  listenAgain: { kn: 'ಮತ್ತೆ ಕೇಳು', en: 'Listen again' },
  ajjisWords: { kn: 'ಅಜ್ಜಿಯ ಮಾತು', en: "Ajji's own words" },
  ajjiImagines: { kn: 'ಅಜ್ಜಿಯ ಕಲ್ಪನೆ', en: 'Ajji imagines this' },

  loading: { kn: 'ತಾಳು, ಬರ್ತಿದೆ…', en: 'Wait, it is coming…' },
  notFound: { kn: 'ಈ ಕಥೆ ಇಲ್ಲಿ ಇಲ್ಲ.', en: 'This story is not here.' },
  connectionDropped: { kn: 'ಸಂಪರ್ಕ ಕಡಿದುಹೋಯ್ತು.', en: 'The connection dropped.' },
  tryAgain: { kn: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸು', en: 'Try again' },
};

/** @param {number} number */
export const kannadaNumber = (number) => String(number).replace(/\d/g, (digit) => '೦೧೨೩೪೫೬೭೮೯'[Number(digit)]);
