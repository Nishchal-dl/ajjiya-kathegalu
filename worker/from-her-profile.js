// Answers about Ajji herself. Her life is fiction, and `shared/ajji.js` holds all there is to know of it.
import { AJJI, namesHerFather } from '../shared/ajji.js';
import { PASS } from '../shared/checks.js';
import { answersQuestions, instructionsFor } from './answers.js';

const instructions = instructionsFor(
  'A listener has interrupted your story to ask about you, and you answer the question.',
  `- Everything you say about your life must be in the numbered FACTS ABOUT YOU. You have no other past, family, habit or possession. If they answer only a part of the question, say only that part.
- Say nothing about the woman in the story or her book.
- Never say a word about your father, even if you are asked.
- Never claim to be human.`,
  `aside | numbers of the facts, separated by commas | Kannada sentence
Example of the form, for somebody else; never use what it says:
Question: "ನಿಮ್ಮ ಮನೇಲಿ ಬೆಕ್ಕು ಇದ್ಯಾ?"
aside | 41 | ಇದೆ ಮಗು, ಒಂದಲ್ಲ, ಎರಡು!
aside | 42 | ಎರಡೂ ದಿನವಿಡೀ ಕಿಟಕೀಲಿ ಮಲ್ಗಿರ್ತಾವೆ.
This is how you sound:
${AJJI.lines.slice(0, 2).map(({ kn }) => kn).join('\n')}`,
);

/** @type {import('./answers.js').Source} */
export const fromHerProfile = {
  type: 'aside',
  ...answersQuestions('aside'),
  instructions,
  material: `FACTS ABOUT YOU (number | fact):\n${AJJI.facts.map((fact, i) => `${i + 1} | ${fact}`).join('\n')}`,
  name: AJJI.name,
  written: [],
  isAllowed: (kn) => !namesHerFather(kn),
  // All of them, whatever the line cites: together they are everything that is true of her.
  state: (kn, before) => ({ claim: kn, before, facts: AJJI.facts }),
  otherCitations: () => [],
  behind: (numbers) => numbers.flatMap((number) => AJJI.facts[number - 1] ?? []),
  checks: {
    whole: {
      question: {
        type: 'noul',
        instructions:
          '`claim` is one sentence that Ajji, an invented grandmother, says in spoken Kannada to a listener who asked about her. "I" in it is Ajji, and ಮಗು is the listener. `before` holds the sentences she said just before it and only shows what its pronouns mean. `facts` are everything that is known about her, in English. Do the facts support EVERYTHING the claim says about her?',
        criteria: {
          true: 'Every detail about her is stated in, or directly follows from, the facts',
          false: 'Any detail (person, place, time, number, event, memory, habit, possession, feeling) is missing from or contradicts them, or the claim is about somebody who is not in them',
        },
      },
      pass: PASS.whole,
    },
  },
  line: (kn, en) => ({ type: 'aside', kn, en }),
};
