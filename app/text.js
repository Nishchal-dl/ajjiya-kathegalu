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
  carryOn: { kn: 'ಮುಂದುವರಿಸು', en: 'Carry on' },
  previousLine: { kn: 'ಹಿಂದಿನ ಮಾತು', en: 'Previous line' },
  nextLine: { kn: 'ಮುಂದಿನ ಮಾತು', en: 'Next line' },
  replayFromHere: { kn: 'ಇಲ್ಲಿಂದ ಮತ್ತೆ ಕೇಳು', en: 'Listen again from here' },
  backToAjji: { kn: 'ಅಜ್ಜಿ ಇರುವಲ್ಲಿಗೆ', en: 'To where Ajji is' },
  captions: { kn: 'EN: ಇಂಗ್ಲಿಷ್ ಅನುವಾದ', en: 'English captions' },
  ajji: { kn: 'ಅಜ್ಜಿ', en: 'Ajji' },
  /** @param {number} number */
  act: (number) => ({ kn: `ಭಾಗ ${kannadaNumber(number)} / ೪`, en: `Act ${number} of 4` }),
  /** @param {number} minutes */
  minutesLeft: (minutes) => ({ kn: `ಇನ್ನು ${kannadaNumber(minutes)} ನಿಮಿಷ`, en: `${minutes} min left` }),
  ajjisWords: { kn: 'ಅಜ್ಜಿಯ ಮಾತು', en: "Ajji's own words" },
  ajjiImagines: { kn: 'ಅಜ್ಜಿಯ ಕಲ್ಪನೆ', en: 'Ajji imagines this' },

  hearAjji: { kn: 'ಅಜ್ಜಿ ಮಾತು ಕೇಳು', en: 'Hear Ajji' },
  sayName: { kn: 'ಹೆಸರು ಹೇಳು', en: 'Say your name' },
  noName: { kn: 'ಹೆಸರು ಬೇಡ, ಕಥೆ ಶುರು ಮಾಡು', en: 'No name, start the story' },
  understandingName: { kn: 'ತಾಳು ಮಗು, ನೋಡ್ತೀನಿ…', en: 'Wait, child, let me see…' },
  yesStartStory: { kn: 'ಹೌದು, ಕಥೆ ಶುರು ಮಾಡು', en: 'Yes, start the story' },
  wrongName: { kn: 'ಅಲ್ಲ, ಮತ್ತೆ ಹೇಳ್ತೀನಿ', en: "No, I'll say it again" },
  startStory: { kn: 'ಕಥೆ ಶುರು ಮಾಡು', en: 'Start the story' },

  askAjji: { kn: 'ಅಜ್ಜಿಯನ್ನ ಕೇಳು', en: 'Ask Ajji' },
  finishingLine: { kn: 'ಈ ಮಾತು ಮುಗಿಸ್ತೀನಿ…', en: 'Let me finish this line…' },
  tapToCancel: { kn: 'ಬೇಡ ಅಂದ್ರೆ ಮತ್ತೆ ಮುಟ್ಟು', en: 'Tap again to cancel' },
  openingMicrophone: { kn: 'ತಾಳು, ಮೈಕ್ ತೆರೀತಿದೆ…', en: 'Wait, the microphone is opening…' },
  allowIfAsked: { kn: 'ಫೋನ್ ಕೇಳಿದ್ರೆ ಅನುಮತಿ ಕೊಡು.', en: 'If the phone asks, allow it.' },
  listening: { kn: 'ಕೇಳು ಮಗು…', en: 'Go on, child, ask…' },
  tapWhenDone: { kn: 'ಕೇಳಿ ಆದ್ಮೇಲೆ ಕೆಳಗೆ ಮುಟ್ಟು.', en: 'Tap below when you have asked.' },
  tellAjji: { kn: 'ಅಜ್ಜಿಗೆ ಹೇಳು', en: 'Tell Ajji' },
  listeningToReply: { kn: 'ಹೇಳು ಮಗು…', en: 'Go on, child, tell me…' },
  tapWhenSaid: { kn: 'ಹೇಳಿ ಆದ್ಮೇಲೆ ಕೆಳಗೆ ಮುಟ್ಟು.', en: 'Tap below when you have said it.' },
  doneAsking: { kn: 'ಆಯ್ತು, ಕಳಿಸು', en: 'Done, send it' },
  noCarryOn: { kn: 'ಬೇಡ, ಕಥೆ ಮುಂದುವರಿಸು', en: 'No, carry on with the story' },
  carryOnStory: { kn: 'ಕಥೆ ಮುಂದುವರಿಸು', en: 'Carry on with the story' },
  anotherQuestion: { kn: 'ಇನ್ನೊಂದು ಪ್ರಶ್ನೆ', en: 'Another question' },
  sayAgain: { kn: 'ಮತ್ತೆ ಹೇಳ್ತೀನಿ', en: "I'll say it again" },
  microphoneRefused: { kn: 'ಮೈಕ್‌ಗೆ ಅನುಮತಿ ಇಲ್ಲ.', en: 'The microphone is not allowed.' },
  howToAllow: {
    kn: 'ಅಜ್ಜಿಯನ್ನ ಕೇಳ್ಬೇಕಂದ್ರೆ, ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ ಈ ಸೈಟ್‌ಗೆ ಮೈಕ್ ಅನುಮತಿ ಕೊಡು.',
    en: "To ask Ajji something, allow the microphone for this site in your browser's settings.",
  },
  noMicrophone: { kn: 'ಮೈಕ್ ಸಿಗ್ತಿಲ್ಲ.', en: 'No microphone was found.' },
  storyStillPlays: { kn: 'ಈ ಫೋನ್ ಅಥವಾ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಪ್ರಶ್ನೆ ಕೇಳೋಕೆ ಆಗಲ್ಲ. ಕಥೆ ಕೇಳ್ಬಹುದು.', en: "Questions can't be asked on this phone or browser. You can still listen." },
  noCredits: { kn: 'ಸದ್ಯಕ್ಕೆ ಪ್ರಶ್ನೆ ಕೇಳೋಕೆ ಆಗಲ್ಲ. ಕಥೆ ಕೇಳ್ಬಹುದು.', en: "Questions can't be asked for now. You can still listen." },

  chooseAnother: { kn: 'ಬೇರೆ ಕಂತು ಆರಿಸು', en: 'Choose another episode' },
  helpline: { kn: 'ಟೆಲಿ-ಮಾನಸ್ ಸಹಾಯವಾಣಿ, ಉಚಿತ: 14416', en: 'Tele-MANAS, free helpline: 14416' },
  readPages: { kn: 'ಪುಸ್ತಕದ ಪುಟಗಳನ್ನ ಓದು', en: 'Read the real pages' },
  nextEpisode: { kn: 'ಮುಂದಿನ ಕಂತು', en: 'Next episode' },

  /** @param {number[]} pages */
  pages: (pages) => ({ kn: `ಪುಟ ${pages.map(kannadaNumber).join(', ')}`, en: `Page ${pages.join(', ')}` }),
  /** @param {number[]} pages */
  seeInBook: (pages) => ({ kn: `ಪುಸ್ತಕದಲ್ಲಿ ನೋಡು, ಪುಟ ${pages.map(kannadaNumber).join(', ')}`, en: `See it in the book, page ${pages.join(', ')}` }),
  inTheBook: { kn: 'ಪುಸ್ತಕದಲ್ಲಿ ಹೀಗಿದೆ', en: 'In the book' },
  editionNote: { kn: 'ಈ ಆವೃತ್ತಿಯಲ್ಲಿ ವ್ಯತ್ಯಾಸ ಇದೆ', en: 'This edition differs here' },
  translationUnchecked: { kn: 'ಈ ಇಂಗ್ಲಿಷ್ ಅನುವಾದ ಯಂತ್ರ ಮಾಡಿದ್ದು, ಯಾರೂ ಪರಿಶೀಲಿಸಿಲ್ಲ.', en: 'Translated by machine. Nobody has checked this translation.' },
  close: { kn: 'ಮುಚ್ಚು', en: 'Close' },

  copyLink: { kn: 'ನಿನ್ನ ಖಾಸಗಿ ಲಿಂಕ್ ನಕಲು ಮಾಡು', en: 'Copy your private link' },
  linkCopied: { kn: 'ಲಿಂಕ್ ನಕಲಾಯ್ತು', en: 'The link is copied' },
  linkNotCopied: { kn: 'ಲಿಂಕ್ ನಕಲು ಮಾಡೋಕೆ ಆಗ್ಲಿಲ್ಲ', en: 'The link could not be copied' },

  herOwnWords: { kn: 'ಅವರದೇ ಮಾತುಗಳು', en: 'Her own words' },
  translatedByMachine: { kn: 'ಕನ್ನಡದಿಂದ ಯಂತ್ರ ಮಾಡಿದ ಅನುವಾದ', en: 'Translated from Kannada by machine' },
  inEnglish: { kn: 'EN: ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಓದು', en: 'Read in English' },
  showPhoto: { kn: 'ಪುಟದ ಫೋಟೋ ನೋಡು', en: 'See a photo of the page' },
  showWords: { kn: 'ಅಕ್ಷರದಲ್ಲಿ ಓದು', en: 'Read it as text' },
  pagePhoto: { kn: 'ಮುದ್ರಿತ ಪುಟದ ಫೋಟೋ', en: 'Photo of the printed page' },

  loading: { kn: 'ತಾಳು, ಬರ್ತಿದೆ…', en: 'Wait, it is coming…' },
  notFound: { kn: 'ಈ ಕಥೆ ಇಲ್ಲಿ ಇಲ್ಲ.', en: 'This story is not here.' },
  connectionDropped: { kn: 'ಸಂಪರ್ಕ ಕಡಿದುಹೋಯ್ತು.', en: 'The connection dropped.' },
  tryAgain: { kn: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸು', en: 'Try again' },
};

/** @param {number} number */
export const kannadaNumber = (number) => String(number).replace(/\d/g, (digit) => '೦೧೨೩೪೫೬೭೮೯'[Number(digit)]);
