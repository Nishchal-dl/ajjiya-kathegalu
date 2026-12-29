// An invented book, "written in Kannada". Nobody in it ever lived, and no line comes from a real book.
import { aside, bookLine, dramatised } from './parts.js';

/** @type {import('./parts.js').InventedBook} */
export default {
  book: 'holeya-dari',
  title: { kn: 'ಹೊಳೆಯ ದಾರಿ', en: 'The River Road' },
  woman: { kn: 'ತುಂಗವ್ವ ಹೊಳೆಕೊಪ್ಪ', en: 'Tungavva Holekoppa' },
  hook: { kn: 'ಹುಟ್ಟು ಹಿಡೀಬೇಡ ಅಂದ್ರು, ಊರನ್ನೇ ದಾಟಿಸಿದಳು', en: 'Told never to touch an oar, she rowed a whole village across' },
  edition: {
    name: { kn: 'ಮೊದಲ ಮುದ್ರಣ', en: 'First printing' },
    author: { kn: 'ತುಂಗವ್ವ ಹೊಳೆಕೊಪ್ಪ', en: 'Tungavva Holekoppa' },
    translation: null,
    shortened: false,
  },
  contentNote: null,
  scanOffset: 6,
  photos: true,
  episodes: [
    {
      episode: 1,
      title: { kn: 'ಮೊದಲ ದೋಣಿ', en: 'The First Boat' },
      contentNote: null,
      sentences: [
        { number: 1, page: 12, from: [1, 1], kn: 'ನಮ್ಮ ಊರಿಗೂ ಪೇಟೆಗೂ ನಡುವೆ ಒಂದು ಹೊಳೆಯಿತ್ತು; ಸೇತುವೆ ಇರಲಿಲ್ಲ.', spoken: 'ನಮ್ಮೂರಿಗೂ ಪೇಟೆಗೂ ಮಧ್ಯ ಒಂದು ಹೊಳೆ ಇತ್ತು, ಸೇತುವೆ ಇರ್ಲಿಲ್ಲ.', en: 'A river lay between our village and the town; there was no bridge.' },
        { number: 2, page: 12, from: [1, 1], kn: 'ದೋಣಿಯ ಹುಟ್ಟು ಹಿಡಿಯಬೇಕೆಂಬುದು ನನ್ನ ಬಾಲ್ಯದ ಆಸೆಯಾಗಿತ್ತು.', spoken: 'ದೋಣಿ ಹುಟ್ಟು ಹಿಡೀಬೇಕು ಅಂತ ನನಗೆ ಚಿಕ್ಕಂದಿನಿಂದ ಆಸೆ.', en: 'To hold the oar of the boat was the wish of my childhood.' },
        { number: 3, page: 13, from: [1, 2], kn: 'ಹೆಣ್ಣುಮಕ್ಕಳು ಹುಟ್ಟು ಹಿಡಿಯಬಾರದೆಂದು ಮಾವ ಹೇಳಿದರು.', spoken: 'ಹುಡುಗೀರು ಹುಟ್ಟು ಹಿಡೀಬಾರ್ದು ಅಂತ ಮಾವ ಅಂದ್ರು.', en: 'My uncle said that girls must not hold the oar.' },
        { number: 4, page: 14, from: [2, 1], kn: 'ಆದರೂ ನಾನು ಪ್ರತಿದಿನ ಬೆಳಗ್ಗೆ ದಡದಲ್ಲಿ ಕುಳಿತು ಅವರ ಕೈಗಳನ್ನು ಗಮನಿಸುತ್ತಿದ್ದೆ.', spoken: 'ಆದ್ರೂ ನಾನು ದಿನಾ ಬೆಳಗ್ಗೆ ದಡದಲ್ಲಿ ಕೂತು ಅವರ ಕೈ ನೋಡ್ತಿದ್ದೆ.', en: 'Even so, every morning I sat on the bank and watched his hands.' },
        { number: 5, page: 15, from: [2, 2], kn: 'ಆ ವರ್ಷ ಮಳೆ ಹೆಚ್ಚಾಗಿ ಹೊಳೆ ಉಕ್ಕಿ ಹರಿಯಿತು.', spoken: 'ಆ ವರ್ಷ ಮಳೆ ಜಾಸ್ತಿ ಆಗಿ ಹೊಳೆ ಉಕ್ಕಿ ಬಂತು.', en: 'That year the rains were heavy and the river overflowed.' },
        { number: 6, page: 15, from: [2, 2], kn: 'ಮಾವನ ಕೈಗೆ ಪೆಟ್ಟಾಗಿ ದೋಣಿ ದಡದಲ್ಲೇ ನಿಂತಿತು.', spoken: 'ಮಾವನ ಕೈಗೆ ಏಟಾಯ್ತು, ದೋಣಿ ದಡದಲ್ಲೇ ನಿಂತ್ಬಿಡ್ತು.', en: "My uncle's hand was hurt and the boat stayed on the bank." },
        { number: 7, page: 16, from: [3, 1], kn: 'ಆ ರಾತ್ರಿ ಸೂಲಗಿತ್ತಿಯನ್ನು ಆಚೆ ದಡದಿಂದ ಕರೆತರಬೇಕಾಗಿತ್ತು.', spoken: 'ಆ ರಾತ್ರಿ ಸೂಲಗಿತ್ತೀನ ಆಚೆ ದಡದಿಂದ ಕರ್ಕೊಂಡು ಬರ್ಬೇಕಿತ್ತು.', en: 'That night the midwife had to be brought from the far bank.' },
        { number: 8, page: 17, from: [3, 1], kn: 'ಯಾರೂ ಮುಂದೆ ಬರಲಿಲ್ಲ.', spoken: 'ಯಾರೂ ಮುಂದೆ ಬರ್ಲಿಲ್ಲ.', en: 'Nobody came forward.' },
        { number: 9, page: 17, from: [3, 1], kn: 'ಹೊಳೆಯ ಸದ್ದು ಮಾತ್ರ ಕೇಳಿಸುತ್ತಿತ್ತು.', spoken: 'ಹೊಳೆ ಸದ್ದು ಮಾತ್ರ ಕೇಳ್ತಿತ್ತು.', en: 'Only the sound of the river could be heard.' },
        { number: 10, page: 17, from: [3, 1], kn: 'ನಾನು ಹುಟ್ಟನ್ನು ಕೈಗೆತ್ತಿಕೊಂಡೆ.', spoken: 'ನಾನು ಹುಟ್ಟು ಕೈಗೆ ತಗೊಂಡೆ.', en: 'I took the oar in my hands.' },
        { number: 11, page: 18, from: [4, 1], kn: 'ಮಾವ ಮೌನವಾಗಿ ತಮ್ಮ ಹುಟ್ಟನ್ನು ನನಗೇ ಬಿಟ್ಟುಕೊಟ್ಟರು.', spoken: 'ಮಾವ ಏನೂ ಮಾತಾಡ್ದೆ ತಮ್ಮ ಹುಟ್ಟು ನನಗೇ ಬಿಟ್ಕೊಟ್ರು.', en: 'Without a word my uncle gave up his oar to me.' },
        { number: 12, page: 18, from: [4, 1], kn: 'ಮರುದಿನದಿಂದ ಜನರು ಅದನ್ನು ತುಂಗವ್ವನ ದೋಣಿ ಎಂದು ಕರೆಯತೊಡಗಿದರು.', spoken: 'ಮಾರನೇ ದಿನದಿಂದ ಜನ ಅದನ್ನ ತುಂಗವ್ವನ ದೋಣಿ ಅನ್ನೋಕೆ ಶುರು ಮಾಡಿದ್ರು.', en: "From the next day people began to call it Tungavva's boat." },
      ],
      opening: [
        aside('5nd0j3fwni8m', 'ಬಾ ಮಗು, ಕೂತ್ಕೋ. ಇವತ್ತು ಒಂದು ಹೊಳೆ ಕಥೆ.', 'Come, child, sit. Today, the story of a river.'),
        bookLine('c4sgd688mr9h', 'ತುಂಗವ್ವನ ಊರಿಗೂ ಪೇಟೆಗೂ ಮಧ್ಯ ಹೊಳೆ, ದಾಟೋಕೆ ಸೇತುವೆ ಇಲ್ಲ.', "Between Tungavva's village and the town runs a river, with no bridge to cross it.", [1]),
      ],
      acts: [
        {
          id: 'a707bzmqfav8',
          title: { kn: 'ಆಸೆ', en: 'The wish' },
          scenes: [
            { id: 'vauh0j9wfb58', lines: [
              bookLine('n5ibzvu06fh7', 'ಅವಳಿಗೆ ಚಿಕ್ಕಂದಿನಿಂದ ಒಂದೇ ಆಸೆ, ಹುಟ್ಟು ಹಿಡೀಬೇಕು.', 'Since she was small she has one wish: to hold the oar.', [2]),
              dramatised('m03qcf6lse4a', 'ನನಗನ್ಸುತ್ತೆ, ದಡದ ಮಣ್ಣು ಆಗ ತಣ್ಣಗಿತ್ತೇನೋ.', 'I imagine the mud on the bank was cool just then.'),
            ] },
            { id: 'czquj4nlmxij', lines: [
              bookLine('anix0o2yv21p', 'ಆದ್ರೆ ಮಾವ ಹೇಳ್ತಾರೆ, ಹುಡುಗೀರು ಹುಟ್ಟು ಮುಟ್ಟೋ ಹಾಗಿಲ್ಲ ಅಂತ.', 'But her uncle says girls are not to touch the oar.', [3]),
              aside('a5scngnndsgy', 'ನಿನಗೂ ಯಾರಾದ್ರೂ ಹಾಗೆ ಬೇಡ ಅಂದಿದ್ರಾ, ಮಗು?', 'Did anyone ever tell you no like that, child?', 'act-1'),
            ] },
          ],
        },
        {
          id: 'qunt3ra1r0mh',
          title: { kn: 'ಉಕ್ಕಿದ ಹೊಳೆ', en: 'The river rises' },
          scenes: [
            { id: 'eh820x9diu02', lines: [
              bookLine('8r128uue9j5v', 'ಆದ್ರೂ ದಿನಾ ಬೆಳಗ್ಗೆ ದಡದಲ್ಲಿ ಕೂತು ಮಾವನ ಕೈ ನೋಡ್ತಾಳೆ.', "Still, every morning she sits on the bank and watches her uncle's hands.", [4]),
              aside('n6dvl90xv2ww', 'ನೋಡಿ ಕಲಿಯೋರು ಇದಾರಲ್ಲ, ಅವರೇ ನನಗಿಷ್ಟ.', 'People who learn by watching are my favourite kind.'),
            ] },
            { id: '8k3qds6an79s', lines: [
              bookLine('megd37jm2n44', 'ಆದ್ರೆ ಆ ವರ್ಷ ಹೊಳೆ ಉಕ್ಕುತ್ತೆ, ಮಾವನ ಕೈಗೂ ಏಟಾಗುತ್ತೆ.', "But that year the river overflows, and her uncle's hand is hurt too.", [5, 6]),
              bookLine('7b70rv9qk4yn', 'ದೋಣಿ ದಡ ಬಿಟ್ಟು ಅಲ್ಲಾಡೋದಿಲ್ಲ.', 'The boat does not stir from the bank.', [6]),
            ] },
          ],
        },
        {
          id: '0kzdib2gujv9',
          title: { kn: 'ಆ ರಾತ್ರಿ', en: 'That night' },
          scenes: [
            { id: 'sp5ic402ydyj', lines: [
              bookLine('0tbobh9h3vy0', 'ಅದೇ ರಾತ್ರಿ ಆಚೆ ದಡದಿಂದ ಸೂಲಗಿತ್ತೀನ ಕರ್ಕೊಂಡು ಬರ್ಬೇಕು.', 'That very night the midwife must be fetched from the far bank.', [7]),
              bookLine('ihm3f3u29bfm', 'ಒಬ್ರೂ ಮುಂದೆ ಬರಲ್ಲ.', 'Not one person steps forward.', [8]),
              aside('fduix9nbwy5n', 'ತುಂಗವ್ವ ಏನು ಮಾಡ್ತಾಳೆ ಅಂತೀಯ?', 'What do you say Tungavva will do?', 'before-moment'),
              bookLine('ai74bs7oclct', 'ಅವಳೇ ಹುಟ್ಟು ಕೈಗೆ ತಗೋತಾಳೆ.', 'She takes the oar in her own hands.', [10], 'moment'),
            ] },
          ],
        },
        {
          id: 'gteh2wl3oq3n',
          title: { kn: 'ತುಂಗವ್ವನ ದೋಣಿ', en: "Tungavva's boat" },
          scenes: [
            { id: 'fm23w6ua4trz', lines: [
              bookLine('tskntsn8emqw', 'ಮಾವ ಒಂದು ಮಾತೂ ಆಡ್ದೆ ತಮ್ಮ ಹುಟ್ಟು ಅವಳಿಗೇ ಬಿಡ್ತಾರೆ.', 'Her uncle leaves his oar to her without a word.', [11]),
              bookLine('8g82c9ro8ptu', 'ಮಾರನೇ ದಿನದಿಂದ ಊರಿನ ಬಾಯಲ್ಲಿ ಅದು ತುಂಗವ್ವನ ದೋಣಿ.', "From the next day, the village calls it Tungavva's boat.", [12]),
            ] },
          ],
        },
      ],
      closing: [aside('vjp1ym4mrlor', 'ನೀನು ಯಾವ ಹುಟ್ಟು ಹಿಡೀಬೇಕು ಅಂತಿದೀಯ, ಮಗು?', 'Which oar are you waiting to pick up, child?', 'closing')],
      ending: {
        kind: 'teaser',
        lines: [
          aside('zdc0mspof2zd', 'ನಾಳೆ ಬಾ. ದೋಣಿ ಇದೆ, ಆದ್ರೆ ದೀಪ ಇಲ್ಲ.', 'Come tomorrow. She has the boat, but no lamp.'),
          aside('lqv950ocv91g', 'ಅದು ಇನ್ನೊಂದು ಕಥೆ.', 'That is another story.'),
        ],
      },
      readingPages: [
        { page: 17, paragraphs: [[8, 9, 10]] },
        { page: 18, paragraphs: [[11], [12]] },
      ],
      lifeMap: {
        people: [{ kn: 'ಮಾವ, ಊರಿನ ದೋಣಿ ನಡೆಸುವವರು', en: 'Her uncle, who runs the village boat', pages: [13, 15, 18], from: [1, 2] }],
        places: [{ kn: 'ಹೊಳೆಕೊಪ್ಪ, ಹೊಳೆಯ ಈಚೆ ದಡದ ಊರು', en: 'Holekoppa, the village on the near bank', pages: [12], from: [1, 1] }],
        timeline: [
          { kn: 'ಮಳೆ ಹೆಚ್ಚಾದ ವರ್ಷ ಹೊಳೆ ಉಕ್ಕಿತು', en: 'The river overflowed in the year of heavy rain', pages: [15], from: [2, 2] },
          { kn: 'ಮುಂದೆ ದಡದಲ್ಲಿ ದೀಪ ಇಟ್ಟಳು', en: 'Later she put a lamp on the bank', pages: [25], from: null, isComing: true },
          { kn: 'ವಯಸ್ಸಾದ ಮೇಲೆ ಪೇಟೆಗೆ ಹೋದಳು', en: 'In old age she moved to the town and sold her loom', pages: [90], from: null },
        ],
        moments: [
          { kn: 'ತುಂಗವ್ವ ಮೊದಲ ಸಲ ಹುಟ್ಟು ಹಿಡಿದದ್ದು', en: 'Tungavva takes the oar for the first time', pages: [17], from: [3, 1] },
          { kn: 'ದಡದಲ್ಲಿ ದೀಪ ಇಟ್ಟದ್ದು', en: 'She puts a lamp on the bank', pages: [25], from: null, isComing: true },
        ],
      },
    },
    {
      episode: 2,
      title: { kn: 'ದಡದ ದೀಪ', en: 'The Lamp on the Bank' },
      contentNote: null,
      sentences: [
        { number: 21, page: 22, from: [1, 1], kn: 'ಕತ್ತಲಾದ ಮೇಲೆ ದಡ ಕಾಣುತ್ತಿರಲಿಲ್ಲ.', spoken: 'ಕತ್ತಲಾದ್ಮೇಲೆ ದಡ ಕಾಣ್ತಿರ್ಲಿಲ್ಲ.', en: 'After dark the bank could not be seen.' },
        { number: 22, page: 22, from: [1, 1], kn: 'ದಡದಲ್ಲಿ ಒಂದು ದೀಪವಿರಬೇಕೆಂದು ನಾನು ಪಂಚಾಯಿತಿಯನ್ನು ಕೇಳಿದೆ.', spoken: 'ದಡದಲ್ಲಿ ಒಂದು ದೀಪ ಬೇಕು ಅಂತ ಪಂಚಾಯಿತೀನ ಕೇಳ್ದೆ.', en: 'I asked the village council for a lamp on the bank.' },
        { number: 23, page: 23, from: [2, 1], kn: 'ಎಣ್ಣೆಗೆ ಹಣವಿಲ್ಲವೆಂದು ಅವರು ಮೂರು ಸಲ ಹಿಂದೆ ಕಳುಹಿಸಿದರು.', spoken: 'ಎಣ್ಣೆಗೆ ದುಡ್ಡಿಲ್ಲ ಅಂತ ಮೂರು ಸಲ ವಾಪಸ್ ಕಳಿಸಿದ್ರು.', en: 'Three times they sent me back, saying there was no money for oil.' },
        { number: 24, page: 24, from: [3, 1], kn: 'ಆಗ ನನ್ನ ಮೊದಲ ತಿಂಗಳ ಸಂಪಾದನೆ ಎಂಟು ರೂಪಾಯಿ.', spoken: 'ಆಗ ನನ್ನ ಮೊದಲನೇ ತಿಂಗಳ ಸಂಪಾದನೆ ಎಂಟು ರೂಪಾಯಿ.', en: "At that time my first month's earnings were eight rupees." },
        { number: 25, page: 25, from: [3, 1], kn: 'ಆ ಹಣದಿಂದ ನಾನೇ ದೀಪ ತಂದು ದಡದಲ್ಲಿ ಹಚ್ಚಿಟ್ಟೆ.', spoken: 'ಆ ದುಡ್ಡಲ್ಲಿ ನಾನೇ ದೀಪ ತಂದು ದಡದಲ್ಲಿ ಹಚ್ಚಿಟ್ಟೆ.', en: 'With that money I bought a lamp myself and lit it on the bank.' },
        { number: 26, page: 26, from: [4, 1], kn: 'ಮುಂದಿನ ಅಮಾವಾಸ್ಯೆಗೆ ಯಾರೋ ಎಣ್ಣೆಯ ಗಿಂಡಿಯನ್ನು ಅಲ್ಲಿಟ್ಟು ಹೋಗಿದ್ದರು.', spoken: 'ಮುಂದಿನ ಅಮಾವಾಸ್ಯೆಗೆ ಯಾರೋ ಅಲ್ಲಿ ಎಣ್ಣೆ ಗಿಂಡಿ ಇಟ್ಟು ಹೋಗಿದ್ರು.', en: 'By the next new moon someone had left a jug of oil there.' },
      ],
      opening: [
        aside('jv24712o42tz', 'ಬಂದ್ಯಾ ಮಗು? ಇವತ್ತು ದೀಪದ ಕಥೆ.', 'You came, child? Today, the story of a lamp.'),
        bookLine('bwq2czntictb', 'ದೋಣಿ ನಡೆಸೋ ತುಂಗವ್ವನಿಗೆ ಕತ್ತಲಾದ್ರೆ ದಡಾನೇ ಕಾಣಲ್ಲ.', 'Tungavva rows the boat, but after dark she cannot even see the bank.', [21]),
      ],
      acts: [
        { id: 'wvscmkunevw9', title: { kn: 'ಕತ್ತಲು', en: 'The dark' }, scenes: [{ id: 'muk88cop8p22', lines: [
          bookLine('mab6nk34kwro', 'ದಡದಲ್ಲಿ ಒಂದು ದೀಪ ಕೊಡಿ ಅಂತ ಪಂಚಾಯಿತೀನ ಕೇಳ್ತಾಳೆ.', 'She asks the council to give the bank a lamp.', [22]),
          aside('5t8wcd34y07g', 'ನೀನಾಗಿದ್ರೆ ಯಾರನ್ನ ಕೇಳ್ತಿದ್ದೆ?', 'Whom would you have asked?', 'act-1'),
        ] }] },
        { id: 'ojz2tcsreca8', title: { kn: 'ಮೂರು ಸಲ', en: 'Three times' }, scenes: [{ id: 'ku65xy4wyqqn', lines: [
          bookLine('xguukb8bjp8z', 'ಆದ್ರೆ ಎಣ್ಣೆಗೆ ದುಡ್ಡಿಲ್ಲ ಅಂತ ಮೂರು ಸಲ ಅವಳನ್ನ ವಾಪಸ್ ಕಳಿಸ್ತಾರೆ.', 'But three times they send her back: no money for oil.', [23]),
          aside('gpbq9icue7lb', 'ಮೂರು ಸಲ! ನಾನಾಗಿದ್ರೆ ಅಲ್ಲೇ ಕೂತ್ಬಿಡ್ತಿದ್ದೆ.', 'Three times! I would have sat right down there.'),
        ] }] },
        { id: 'jxctp8uy7m43', title: { kn: 'ಎಂಟು ರೂಪಾಯಿ', en: 'Eight rupees' }, scenes: [{ id: 'z8wbkg7bjii5', lines: [
          bookLine('srqx5ckshgkw', 'ಅವಳ ಕೈಲಿ ಈಗ ಮೊದಲನೇ ತಿಂಗಳ ಸಂಪಾದನೆ, ಎಂಟು ರೂಪಾಯಿ.', "In her hand now is her first month's pay, eight rupees.", [24]),
          aside('dftiewe3f7tc', 'ಆ ದುಡ್ಡಲ್ಲಿ ಏನು ತರ್ತಾಳೆ, ಹೇಳು ನೋಡೋಣ?', 'What will she buy with it? Go on, tell me.', 'before-moment'),
          bookLine('1nb8mpknwepi', 'ಅವಳೇ ದೀಪ ತಂದು ದಡದಲ್ಲಿ ಹಚ್ಚಿಡ್ತಾಳೆ.', 'She buys the lamp herself and lights it on the bank.', [25], 'moment'),
        ] }] },
        { id: 'uksetzxjenl0', title: { kn: 'ಎಣ್ಣೆ ಗಿಂಡಿ', en: 'The jug of oil' }, scenes: [{ id: 'd8baprtbsc5c', lines: [
          bookLine('cqdayggwjbak', 'ಮುಂದಿನ ಅಮಾವಾಸ್ಯೆಗೆ ನೋಡಿದ್ರೆ, ಯಾರೋ ಅಲ್ಲಿ ಎಣ್ಣೆ ಇಟ್ಟು ಹೋಗಿದಾರೆ.', 'Come the next new moon, somebody has left oil there.', [26]),
        ] }] },
      ],
      closing: [aside('3xstqrvrdwik', 'ನೀನು ಯಾರಿಗಾದ್ರೂ ದೀಪ ಹಚ್ಚಿಟ್ಟಿದ್ಯಾ, ಮಗು?', 'Have you ever lit a lamp for someone, child?', 'closing')],
      ending: {
        kind: 'farewell',
        lines: [
          aside('xg8tgxtez9hy', 'ತುಂಗವ್ವನ ಪುಸ್ತಕ ಇಲ್ಲಿಗೇ ನಿಲ್ಲುತ್ತೆ, ನಾನೂ ಇಲ್ಲೇ ನಿಲ್ಲಿಸ್ತೀನಿ.', "Tungavva's book stops here, and so do I."),
          aside('wydchecnb4rs', 'ಹೋಗಿ ಬಾ ಮಗು.', 'Go well, child, and come again.'),
        ],
      },
      readingPages: [
        { page: 24, paragraphs: [[24]] },
        { page: 25, paragraphs: [[25]] },
        { page: 26, paragraphs: [[26]] },
      ],
      lifeMap: {
        people: [{ kn: 'ಪಂಚಾಯಿತಿಯವರು', en: 'The village council', pages: [22, 23], from: [1, 1] }],
        places: [{ kn: 'ಹೊಳೆಯ ದಡ', en: 'The river bank', pages: [22, 25], from: [1, 1] }],
        timeline: [{ kn: 'ಮೊದಲ ತಿಂಗಳ ಸಂಪಾದನೆ', en: "Her first month's earnings", pages: [24], from: [3, 1] }],
        moments: [{ kn: 'ದಡದಲ್ಲಿ ದೀಪ ಇಟ್ಟದ್ದು', en: 'She puts a lamp on the bank', pages: [25], from: [3, 1] }],
      },
    },
  ],
};
