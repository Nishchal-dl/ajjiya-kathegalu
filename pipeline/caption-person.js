// Who speaks in a caption. The book says "I" for the woman, and Ajji says "she". Given the book's "I", the
// real 105B captioned Ajji's lines as if the woman spoke, and given no source it mistook words that mean
// two things. So it is shown the book's English with "she", and a caption that still says "I" is flagged.
const SHE = new Map(Object.entries({ i: 'she', me: 'her', my: 'her', mine: 'hers', myself: 'herself', "i'm": 'she is', "i've": 'she has', "i'd": 'she would', "i'll": 'she will', am: 'is', we: 'they', us: 'them', our: 'their', ours: 'theirs', ourselves: 'themselves' }));

/** The book's English with "she" for "I", except in quotes. @param {string} en */
export const asShe = (en) => en.replace(/[“"][^”"]*[”"]|\b(I['’](m|ve|d|ll)|I|me|my|mine|myself|am|we|us|our|ours|ourselves)\b/giu, (word) => SHE.get(word.toLowerCase().replace('’', "'")) ?? word);

/** Whether a caption says "I" or "we" outside quotes, which in a book line makes Ajji speak as the woman. @param {string} en */
export const saysI = (en) => /\b(I|me|my|mine|myself|we|us|our|ours|ourselves)\b/iu.test(en.replace(/[“"][^”"]*[”"]/gu, ''));
