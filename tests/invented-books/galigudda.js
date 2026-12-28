// An invented book, marked as a shortened Kannada translation, with one marked episode. Nobody in it
// ever lived, there is no original, and no line comes from a real book.
import { aside, bookLine, dramatised } from './parts.js';

/** @type {import('../../shared/published.js').ContentNote} */
const contentNote = {
  text: { kn: 'ಈ ಕಥೆಯಲ್ಲಿ ಆತ್ಮಹತ್ಯೆಯ ವಿಷಯ ಇದೆ', en: 'This story mentions suicide' },
  subjects: ['self-harm'],
};

/** @type {import('./parts.js').InventedBook} */
export default {
  book: 'galigudda',
  title: { kn: 'ಗಾಳಿಗುಡ್ಡದ ಶಾಲೆ', en: 'The School on Windy Hill' },
  woman: { kn: 'ಎಲಿನಾ ಮಾರ್ವಿಕ್', en: 'Elina Marvik' },
  hook: { kn: 'ಮುಚ್ಚಿದ ಶಾಲೆಯ ಬಾಗಿಲನ್ನ ಮತ್ತೆ ತೆಗೆದಳು', en: 'She opened the door of a school that had closed' },
  edition: {
    name: { kn: 'ಕನ್ನಡ ಆವೃತ್ತಿ', en: 'Kannada edition' },
    author: { kn: 'ಎಲಿನಾ ಮಾರ್ವಿಕ್', en: 'Elina Marvik' },
    translation: { translator: { kn: 'ವನಮಾಲಾ ಕಡಲೂರು', en: 'Vanamala Kadaluru' }, from: { kn: 'ಇಂಗ್ಲಿಷ್', en: 'English' } },
    shortened: true,
  },
  contentNote,
  scanOffset: 2,
  photos: false,
  episodes: [
    {
      episode: 1,
      title: { kn: 'ತೆರೆದ ಬಾಗಿಲು', en: 'The Open Door' },
      contentNote,
      sentences: [
        { number: 1, page: 40, from: [1, 1], kn: 'ಗುಡ್ಡದ ಮೇಲಿನ ಶಾಲೆಯಲ್ಲಿ ನಾನು ಮತ್ತು ನನ್ನ ಗೆಳತಿ ರೂತ್ ಪಾಠ ಹೇಳುತ್ತಿದ್ದೆವು.', spoken: 'ಗುಡ್ಡದ ಮೇಲಿನ ಸ್ಕೂಲಲ್ಲಿ ನಾನೂ ನನ್ನ ಗೆಳತಿ ರೂತೂ ಪಾಠ ಮಾಡ್ತಿದ್ವಿ.', en: 'My friend Ruth and I taught at the school on the hill.' },
        { number: 2, page: 40, from: [1, 1], kn: 'ಆ ಶಾಲೆಯೇ ನಮ್ಮಿಬ್ಬರ ಕನಸಾಗಿತ್ತು.', spoken: 'ಆ ಸ್ಕೂಲೇ ನಮ್ಮಿಬ್ರ ಕನಸು.', en: 'That school was the dream of us both.' },
        { number: 3, page: 41, from: [2, 1], kn: 'ಆ ಚಳಿಗಾಲದಲ್ಲಿ ರೂತ್ ತನ್ನ ಜೀವವನ್ನು ತಾನೇ ಕೊನೆಗೊಳಿಸಿಕೊಂಡಳು.', spoken: 'ಆ ಚಳಿಗಾಲದಲ್ಲಿ ರೂತ್ ತನ್ನ ಜೀವ ತಾನೇ ಕಳ್ಕೊಂಡ್ಳು.', en: 'That winter Ruth ended her own life.' },
        { number: 4, page: 42, from: [2, 1], kn: 'ಶಾಲೆಯ ಬಾಗಿಲು ಮುಚ್ಚಿತು; ನಾನು ಆ ದಾರಿಯಲ್ಲಿ ಹೋಗುವುದನ್ನೇ ಬಿಟ್ಟೆ.', spoken: 'ಸ್ಕೂಲ್ ಬಾಗಿಲು ಮುಚ್ತು, ನಾನು ಆ ದಾರೀಲಿ ಹೋಗೋದೇ ಬಿಟ್ಟೆ.', en: 'The school closed, and I stopped walking that way at all.' },
        { number: 5, page: 43, from: [3, 1], kn: 'ವಸಂತ ಬಂದಾಗ ಮೂವರು ಮಕ್ಕಳು ನನ್ನ ಮನೆಯ ಮುಂದೆ ನಿಂತಿದ್ದರು.', spoken: 'ವಸಂತ ಬಂದಾಗ ಮೂರು ಮಕ್ಕಳು ನನ್ನ ಮನೆ ಮುಂದೆ ನಿಂತಿದ್ರು.', en: 'When spring came, three children stood before my house.', editionNote: { kn: 'ಮೂಲದಲ್ಲಿ ನಾಲ್ವರು ಮಕ್ಕಳು ಎಂದಿದೆ.', en: 'The original says four children.' } },
        { number: 6, page: 44, from: [3, 1], kn: 'ನಾನು ಬೀಗದ ಕೈಯನ್ನು ತೆಗೆದುಕೊಂಡು ಗುಡ್ಡ ಹತ್ತಿ ಬಾಗಿಲು ತೆರೆದೆ.', spoken: 'ನಾನು ಬೀಗದ ಕೈ ತಗೊಂಡು ಗುಡ್ಡ ಹತ್ತಿ ಬಾಗಿಲು ತೆಗ್ದೆ.', en: 'I took the key, climbed the hill and opened the door.' },
        { number: 7, page: 45, from: [4, 1], kn: 'ಮೊದಲ ಪಾಠವನ್ನು ರೂತಳ ಪುಸ್ತಕದಿಂದಲೇ ಓದಿದೆ.', spoken: 'ಮೊದಲನೇ ಪಾಠ ರೂತಳ ಪುಸ್ತಕದಿಂದ್ಲೇ ಓದ್ದೆ.', en: "I read the first lesson from Ruth's own book." },
        { number: 8, page: 45, from: [4, 1], kn: 'ಕಿಟಕಿಗಳನ್ನೆಲ್ಲ ತೆರೆದಿಟ್ಟೆ.', spoken: 'ಕಿಟಕಿ ಎಲ್ಲಾ ತೆಗೆದಿಟ್ಟೆ.', en: 'I left all the windows open.' },
      ],
      opening: [
        aside('xiu6kwzhjtb6', 'ಬಾ ಮಗು. ಇವತ್ತಿನ ಕಥೆ ಸ್ವಲ್ಪ ಭಾರ, ನಿಧಾನಕ್ಕೆ ಕೇಳು.', "Come, child. Today's story is a little heavy; listen gently."),
        aside('3fkcc58v0cnm', 'ಈ ಪುಸ್ತಕ ಇಂಗ್ಲಿಷಿಂದ ಬಂದದ್ದು, ವನಮಾಲಾ ಕಡಲೂರು ಕನ್ನಡಕ್ಕೆ ತಂದು, ಸ್ವಲ್ಪ ಚಿಕ್ಕದು ಮಾಡಿದಾರೆ.', 'This book comes from English; Vanamala Kadaluru brought it into Kannada and shortened it a little.'),
      ],
      acts: [
        { id: 'a8iow20qk73j', title: { kn: 'ಗುಡ್ಡದ ಮೇಲೆ', en: 'On the hill' }, scenes: [{ id: '2s7011619j3z', lines: [
          bookLine('q66zr9pi8zen', 'ಎಲಿನಾನೂ ಗೆಳತಿ ರೂತೂ ಗುಡ್ಡದ ಮೇಲಿನ ಸ್ಕೂಲಲ್ಲಿ ಪಾಠ ಮಾಡ್ತಾರೆ.', 'Elina and her friend Ruth teach at the school on the hill.', [1]),
          dramatised('n1w7kxvv4rf6', 'ನನಗನ್ಸುತ್ತೆ, ಅಲ್ಲಿ ಗಾಳಿ ಸುಯ್ ಅಂತ ಬೀಸ್ತಿತ್ತೇನೋ.', 'I imagine the wind went whistling by up there.'),
          bookLine('jsfhcrde49kv', 'ಇಬ್ರಿಗೂ ಅದೇ ಕನಸು, ಆ ಸ್ಕೂಲು.', 'It is the dream of them both, that school.', [2]),
          aside('0he441vom3sh', 'ನಿನಗೆ ಇಷ್ಟವಾದ ಟೀಚರ್ ಯಾರು, ಮಗು?', 'Which teacher did you like best, child?', 'act-1'),
        ] }] },
        { id: 'ksabwk0b92zt', title: { kn: 'ಚಳಿಗಾಲ', en: 'Winter' }, scenes: [{ id: 'y4cv46x2dn02', lines: [
          bookLine('6abljcafbjso', 'ಆದ್ರೆ ಆ ಚಳಿಗಾಲ ರೂತ್ ತನ್ನ ಜೀವ ತಾನೇ ಕಳ್ಕೋತಾಳೆ.', 'But that winter Ruth takes her own life.', [3]),
          bookLine('sa0lagmdaw21', 'ಸ್ಕೂಲು ಮುಚ್ಚುತ್ತೆ, ಎಲಿನಾ ಆ ದಾರಿ ಕಡೆ ಹೋಗೋದೇ ಇಲ್ಲ.', 'The school closes, and Elina never goes near that road.', [4]),
        ] }] },
        { id: '3m5mvupgllou', title: { kn: 'ಮೂರು ಮಕ್ಕಳು', en: 'Three children' }, scenes: [{ id: 'aftajqnq6syk', lines: [
          bookLine('b9lca2w7q9zr', 'ವಸಂತ ಬಂದಾಗ ಮೂರು ಮಕ್ಕಳು ಅವಳ ಮನೆ ಮುಂದೆ ಬಂದು ನಿಲ್ತಾರೆ.', 'When spring comes, three children come and stand outside her house.', [5]),
          aside('smzmsdm53cev', 'ಈಗ ಧೈರ್ಯ ಅಂದ್ರೆ ಏನು ಮಾಡೋದು ಅಂತೀಯ?', 'What would courage look like now, do you think?', 'before-moment'),
          bookLine('jcy79hwz1fw3', 'ಅವಳು ಬೀಗದ ಕೈ ತಗೊಂಡು, ಗುಡ್ಡ ಹತ್ತಿ, ಬಾಗಿಲು ತೆಗೀತಾಳೆ.', 'She takes the key, climbs the hill and opens the door.', [6], 'moment'),
        ] }] },
        { id: 'cjexx8hih733', title: { kn: 'ಮೊದಲನೇ ಪಾಠ', en: 'The first lesson' }, scenes: [{ id: 'ztmibighmy9s', lines: [
          bookLine('owr9wyk80ncy', 'ಮೊದಲನೇ ಪಾಠಾನ ರೂತಳ ಪುಸ್ತಕದಿಂದಲೇ ಓದ್ತಾಳೆ.', "She reads the first lesson from Ruth's own book.", [7]),
        ] }] },
      ],
      closing: [aside('v88b1efx07uy', 'ಎಲಿನಾ ಧೈರ್ಯದಲ್ಲಿ ನಿನಗೆ ಏನು ಇಷ್ಟ ಆಯ್ತು?', "What did you like about Elina's courage?", 'closing')],
      ending: {
        kind: 'farewell',
        lines: [
          aside('1mjg05d1usst', 'ಎಲಿನಾ ಪುಸ್ತಕ ಇಲ್ಲಿಗೇ ಮುಗಿಯುತ್ತೆ, ಮಗು.', "Elina's book ends here, child."),
          aside('z2r0wppxocps', 'ಹೋಗಿ ಬಾ.', 'Go well, and come again.'),
        ],
      },
      readingPages: [
        { page: 44, paragraphs: [[6]] },
        { page: 45, paragraphs: [[7, 8]] },
      ],
      lifeMap: {
        people: [{ kn: 'ರೂತ್, ಜೊತೆಗೆ ಪಾಠ ಹೇಳಿದ ಗೆಳತಿ', en: 'Ruth, the friend who taught beside her', pages: [40, 41, 45], from: [1, 1] }],
        places: [{ kn: 'ಗಾಳಿಗುಡ್ಡದ ಶಾಲೆ', en: 'The school on Windy Hill', pages: [40, 44], from: [1, 1] }],
        timeline: [{ kn: 'ಚಳಿಗಾಲದಲ್ಲಿ ಶಾಲೆ ಮುಚ್ಚಿತು', en: 'The school closed in winter', pages: [42], from: [2, 1] }],
        moments: [{ kn: 'ಶಾಲೆಯ ಬಾಗಿಲು ಮತ್ತೆ ತೆರೆದದ್ದು', en: 'She opens the school again', pages: [44], from: [3, 1] }],
      },
    },
  ],
};
