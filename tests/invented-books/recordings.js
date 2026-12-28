// Test words for the shared recordings, until the real ones are written, approved and voiced.

/** Each version in Kannada, then its caption. @type {Record<import('../../shared/published.js').RecordingKind, [kn: string, en: string][]>} */
export const recordings = {
  thinking: [
    ['ಹ್ಮ್… ತಡಿ ಮಗು.', 'Hmm… wait, child.'],
    ['ತಾಳು, ಯೋಚ್ನೆ ಮಾಡ್ತೀನಿ.', 'Wait, let me think.'],
    ['ಹಾಂ… ಇರು, ನೋಡೋಣ.', "Ah… hold on, let's see."],
  ],
  'not-in-book': [
    ['ಅದು ಪುಸ್ತಕದಲ್ಲಿ ಇಲ್ಲ ಮಗು. ಗೊತ್ತಿಲ್ಲದ್ದನ್ನ ಗೊತ್ತು ಅಂತ ನಾನು ಹೇಳೋಲ್ಲ.', "That isn't in the book, child. I won't claim to know what I don't."],
    ['ಪುಸ್ತಕ ಅದನ್ನ ಹೇಳೋದೇ ಇಲ್ಲ ಮಗು.', 'The book never says that, child.'],
    ['ಅದನ್ನ ಅವರು ಬರ್ದಿಲ್ಲ. ನಾನು ಊಹೆ ಮಾಡಿ ಹೇಳೋಲ್ಲ.', "She didn't write that. I won't guess."],
  ],
  'coming-later': [
    ['ತಾಳು ಮಗು, ಅದು ಮುಂದೆ ಬರುತ್ತೆ.', 'Wait, child, that is coming.'],
    ['ಅದನ್ನ ಈಗ್ಲೇ ಹೇಳಿದ್ರೆ ಕಥೆ ರುಚಿ ಹೋಗುತ್ತೆ. ಸ್ವಲ್ಪ ಕಾಯಿ.', 'If I told you now, the story would lose its taste. Wait a little.'],
    ['ಆ ಮಾತು ಬರ್ತಿದೆ. ಅವಸರ ಬೇಡ ಮಗು.', "We're coming to that. No hurry, child."],
  ],
  'off-topic': [
    ['ಅದನ್ನ ಇನ್ನೊಂದು ದಿನ ಮಾತಾಡೋಣ. ಈಗ ಕಥೆ ಕೇಳು.', "Let's talk about that another day. Now listen to the story."],
    ['ಎಲ್ಲಿಂದ ಎಲ್ಲಿಗೆ ಹೋದೆ ಮಗು! ಕಥೆಗೆ ಬಾ.', 'How far you have wandered, child! Come back to the story.'],
    ['ಅದಕ್ಕೆ ನನ್ನ ಹತ್ರ ಉತ್ತರ ಇಲ್ಲ, ಕಥೆ ಇದೆ.', 'I have no answer for that, but I have a story.'],
  ],
  'not-heard': [
    ['ಸರಿಯಾಗಿ ಕೇಳಿಸ್ಲಿಲ್ಲ ಮಗು. ಇನ್ನೊಂದ್ಸಲ ಹೇಳು.', "I couldn't hear that properly, child. Say it once more."],
    ['ಏನಂದೆ? ಮತ್ತೆ ಹೇಳು.', 'What did you say? Tell me again.'],
    ['ಕಿವಿಗೆ ಬೀಳ್ಲಿಲ್ಲ ಮಗು, ಸ್ವಲ್ಪ ಜೋರಾಗಿ ಹೇಳು.', "I didn't catch it, child. Say it a little louder."],
  ],
  'not-sure': [
    ['ಅದನ್ನ ಖಚಿತವಾಗಿ ಹೇಳೋಕೆ ಆಗ್ತಿಲ್ಲ ಮಗು.', "I can't say that for certain, child."],
    ['ಅದ್ರ ಬಗ್ಗೆ ನನಗೆ ಅಷ್ಟು ಖಾತ್ರಿ ಇಲ್ಲ.', "I'm not that sure about it."],
    ['ತಪ್ಪು ಹೇಳೋದಕ್ಕಿಂತ ಸುಮ್ನಿರೋದೇ ವಾಸಿ ಮಗು.', 'Better to stay quiet than to say it wrong, child.'],
  ],
  'wont-say': [
    ['ಆ ವಿವರಕ್ಕೆ ನಾನು ಹೋಗೋಲ್ಲ ಮಗು.', "I won't go into that detail, child."],
    ['ಅದನ್ನ ಅಷ್ಟಕ್ಕೇ ಬಿಡೋಣ.', "Let's leave it at that."],
    ['ಅಷ್ಟು ವಿವರ ಬೇಡ ಮಗು.', "We don't need that much detail, child."],
  ],
  'ai-character': [
    ['ನಾನು ಒಂದು AI ಪಾತ್ರ ಮಗು, ನಿಜವಾದ ಅಜ್ಜಿ ಅಲ್ಲ. ಆದ್ರೆ ಕಥೆಗಳು ನಿಜ.', 'I am an AI character, child, not a real grandmother. But the stories are true.'],
    ['ನಿಜ ಹೇಳ್ಬೇಕಂದ್ರೆ ನಾನು AI ಪಾತ್ರ. ಕಥೆ ಮಾತ್ರ ನಿಜವಾದ ಪುಸ್ತಕದ್ದು.', 'To tell the truth, I am an AI character. The story comes from a real book.'],
    ['ನಾನು ಮನುಷ್ಯಳಲ್ಲ ಮಗು, AI ಪಾತ್ರ.', 'I am not a human being, child. I am an AI character.'],
  ],
  apology: [
    ['ಕ್ಷಮಿಸು ಮಗು, ಈಗ ಹೇಳೋಕೆ ಆಗ್ತಿಲ್ಲ. ಕಥೆ ಮುಂದುವರಿಸ್ತೀನಿ.', "Sorry, child, I can't answer just now. I'll go on with the story."],
    ['ಯಾಕೋ ಈಗ ಆಗ್ತಿಲ್ಲ, ಬೇಜಾರಾಗ್ಬೇಡ. ಕಥೆಗೆ ಹೋಗೋಣ.', "It isn't working just now, don't be upset. Let's go to the story."],
    ['ತಪ್ಪು ತಿಳ್ಕೋಬೇಡ ಮಗು, ಈಗ ಉತ್ತರ ಹೇಳೋಕೆ ಆಗ್ಲಿಲ್ಲ. ಕಥೆ ಕೇಳು.', "Don't take it badly, child, I couldn't answer now. Listen to the story."],
  ],
  reaction: [
    ['ಹೌದಾ ಮಗು! ಹೇಳಿದ್ದು ಒಳ್ಳೇದಾಯ್ತು.', "Is that so, child! I'm glad you told me."],
    ['ಹಾಗಾ! ಸರಿ, ಸರಿ.', 'Is it like that! Right, right.'],
    ['ನಿನ್ನ ಮಾತು ಕೇಳೋಕೆ ಖುಷಿ ಆಗುತ್ತೆ ಮಗು.', 'It makes me happy to hear you talk, child.'],
  ],
  bridging: [
    ['ಸರಿ, ಎಲ್ಲಿ ನಿಲ್ಲಿಸಿದ್ದೆ? ಹಾಂ…', 'Right, where did I stop? Ah yes…'],
    ['ಬಾ, ಕಥೆಗೆ ವಾಪಸ್ ಹೋಗೋಣ.', "Come, let's go back to the story."],
    ['ಹಾಂ, ಆಮೇಲೆ ಕೇಳು…', 'Yes, now hear what comes next…'],
    ['ಸರಿ ಮಗು, ಮುಂದೆ ಕೇಳು.', 'All right, child, listen on.'],
    ['ಈಗ ಕಥೆ ಎಲ್ಲಿತ್ತು? ಇಲ್ಲೇ ಇತ್ತು.', 'Now where was the story? Right here.'],
    ['ಆಯ್ತಾ? ಹಾಗಾದ್ರೆ ಮುಂದಕ್ಕೆ ಹೋಗೋಣ.', "All done? Then let's go on."],
    ['ಕೇಳು ಕೇಳು, ಕಥೆ ಕಾಯ್ತಿದೆ.', 'Listen, listen, the story is waiting.'],
    ['ಮಾತಾಡ್ತಾ ಕಥೆ ಮರೀಬಾರ್ದು. ಬಾ.', "We mustn't forget the story while we talk. Come."],
  ],
  introduction: [['ನಾನು ಅಜ್ಜಿ, ಕಥೆ ಹೇಳೋ AI ಪಾತ್ರ. ನಿನ್ನನ್ನ ಏನಂತ ಕರೀಲಿ?', 'I am Ajji, an AI character who tells stories. What shall I call you?']],
  'settling-on-child': [['ಸರಿ, ನಾನು ನಿನ್ನನ್ನ ಮಗು ಅಂತಾನೇ ಕರೀತೀನಿ.', "All right, I'll just call you child."]],
};
