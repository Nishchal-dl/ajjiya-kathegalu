// What Prism is asked about a line of Ajji's, for scripts and for live answers. Each question goes with
// the `state` it is about. They only ask: what to do about a score is the caller's decision.

/** @typedef {import('./sarvam.js').PrismQuestion} PrismQuestion */

/** A line is true to the page from these scores up: the whole line, and its weakest word. */
export const PASS = { whole: 0.8, word: 0.3 };

/**
 * Is everything in a line supported by its passages? It never says whom the line is about, because
 * then a line about somebody else fails.
 * State: `claim`, the line; `before`, the lines just before it; `passages`, the book's own words.
 * @type {PrismQuestion}
 */
export const wholeLine = {
  type: 'noul',
  instructions:
    '`claim` is one sentence of a story told aloud in spoken Kannada. `before` holds the sentences told just before it and only shows who or what its pronouns mean. `passages` are from the book, in literary Kannada. Do the passages support EVERYTHING the claim says?',
  criteria: {
    true: 'Every detail in the claim is stated in, or directly follows from, the passages',
    false: 'Any detail (person, object, place, time, number, feeling, reason, speech) is missing from or contradicts them',
  },
};

/**
 * Does one word of a line agree with its passages? This catches a single wrong word that the
 * whole-line question lets through. State: `claim` and `passages`, as for the whole line.
 * @param {string} word @returns {PrismQuestion}
 */
export const oneWord = (word) => ({
  type: 'noul',
  instructions: `Look only at the word "${word}" in \`claim\` (spoken Kannada). Does the idea it expresses there agree with \`passages\` (literary Kannada)? Different wording for the same thing is fine.`,
  criteria: {
    true: 'The passages say the same thing in other words, or the word is only grammar or a linking word',
    false: 'The passages say something different, or never mention it: another person, thing, place, number, time or action',
  },
});

/**
 * Is an aside only Ajji's own talk, with no fact of the book in it? State: `line`.
 * @type {PrismQuestion}
 */
export const onlyHerOwn = {
  type: 'noul',
  instructions: '`line` is spoken by a storytelling grandmother, Ajji. Is it ONLY her own reaction, opinion, question, joke or talk to the listener?',
  criteria: {
    true: 'It is only Ajji talking for herself or to the listener',
    false: 'It states a new fact about the woman in the story, her family, her life or how people lived in history',
  },
};
