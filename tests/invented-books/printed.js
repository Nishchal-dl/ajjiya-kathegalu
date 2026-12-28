// A few printed pages of an invented book, for the pipeline to read. No line comes from a real book.
// Each page is given twice: as Vision would return its blocks, and as a typed text of the same page.
//
// The page numbers shift: two front pages have none, and the count jumps to 104 at a plate, image 6.

/** @type {any} */
export const settings = {
  title: { kn: 'ಹೊಳೆಯ ದಾರಿ', en: 'The Way of the River' },
  woman: { kn: 'ತುಂಗವ್ವ ಹೊಳೆಕೊಪ್ಪ', en: 'Tungavva Holekoppa' },
  source: 'scan',
  edition: { name: { kn: 'ಮೊದಲ ಮುದ್ರಣ', en: 'First printing' }, author: { kn: 'ತುಂಗವ್ವ ಹೊಳೆಕೊಪ್ಪ', en: 'Tungavva Holekoppa' }, translation: null, shortened: false },
  ranges: [
    { images: [3, 5], pages: [1, 3] },
    { images: [6, 9], pages: [104, 107] },
  ],
  skip: [6],
};

/** @param {string} tag @param {string} text @param {number} [height] */
const block = (tag, text, height = 0.03) => ({ layout_tag: tag, text, bbox_norm: [0.1, 0.05, 0.8, 0.05 + height] });
/** @param {string} text */
const body = (text) => block('paragraph', text);

/** By image number. */
export const pages = {
  3: {
    blocks: [
      block('header', 'ಮೊದಲ ದೋಣಿ', 0.1),
      body('ನಮ್ಮ ಊರು ಹೊಳೆಯ ದಡದಲ್ಲಿತ್ತು. ಅಲ್ಲಿಗೆ ಸೇತು-\nವೆ ಇರಲಿಲ್ಲ. ತಂದೆ ಮತ್ತು ತಾಯಿ ದೋಣಿ ನಡೆಸು-\nತ್ತಿದ್ದರು.'),
      body('ನನ್ನ ತಂದೆ-\nತಾಯಿ ಓದಿದವರಲ್ಲ.'),
      block('footer', '೧'),
    ],
    text: '# ಮೊದಲ ದೋಣಿ\n\nನಮ್ಮ ಊರು ಹೊಳೆಯ ದಡದಲ್ಲಿತ್ತು. ಅಲ್ಲಿಗೆ ಸೇತುವೆ ಇರಲಿಲ್ಲ.\nತಂದೆ ಮತ್ತು ತಾಯಿ ದೋಣಿ ನಡೆಸುತ್ತಿದ್ದರು.\n\nನನ್ನ ತಂದೆ-ತಾಯಿ ಓದಿದವರಲ್ಲ.\n\n೧\n',
  },
  4: {
    blocks: [
      block('header', '೨ ಮೊದಲ ದೋಣಿ'),
      body('"ನೀನು ಹುಟ್ಟು ಹಿಡಿಯಬೇಡ!" ಎಂದು ಡಾ. ಕೆ. ರಾಯರು ಹೇಳಿದರು. ನಾನು\nಕೇಳಲಿಲ್ಲ. ೧೯೪೨ರ ಮಳೆಗಾಲದಲ್ಲಿ'),
    ],
    text: '"ನೀನು ಹುಟ್ಟು ಹಿಡಿಯಬೇಡ!" ಎಂದು ಡಾ. ಕೆ. ರಾಯರು ಹೇಳಿದರು. ನಾನು ಕೇಳಲಿಲ್ಲ. ೧೯೪೨ರ ಮಳೆಗಾಲದಲ್ಲಿ\n೨',
  },
  5: {
    blocks: [
      block('header', 'ಮೊದಲ ದೋಣಿ ೩'),
      body('ನಾನೇ ದೋಣಿ ತೆಗೆದೆ. ಹೊಳೆ ತುಂಬಿತ್ತು…ಭಯವಾಗಲಿಲ್ಲವೇ? ಇಲ್ಲ.'),
      block('image', 'A drawing of a boat on a river'),
    ],
    text: 'ನಾನೇ ದೋಣಿ ತೆಗೆದೆ. ಹೊಳೆ ತುಂಬಿತ್ತು…ಭಯವಾಗಲಿಲ್ಲವೇ? ಇಲ್ಲ.\n\n೩',
  },
  7: { blocks: [body('ಆ ವರ್ಷ ಊರಿನವರು ನನ್ನನ್ನು ಕರೆದರು.'), block('footer', '105')], text: 'ಆ ವರ್ಷ ಊರಿನವರು ನನ್ನನ್ನು ಕರೆದರು.\n105' },
  8: { blocks: [body('ಬಾ. ನಮ್ಮನ್ನು ದಾಟಿಸು.')], text: 'ಬಾ. ನಮ್ಮನ್ನು ದಾಟಿಸು.' },
  9: { blocks: [body('ನಾನು ದಾಟಿಸಿದೆ.'), block('page-number', '೧೦೭')], text: 'ನಾನು ದಾಟಿಸಿದೆ.\n\n೧೦೭' },
};
