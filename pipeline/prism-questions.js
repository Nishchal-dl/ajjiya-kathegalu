// What only the pipeline asks Prism about a script. The questions about one line that live answers need
// too are in `shared/checks.js`, with the pass marks. On a few invented lines, the
// real service told right from wrong with each, except that an opening with only a greeting in it passed
// as a contrast (0.82).

/** @typedef {import('../shared/sarvam.js').PrismQuestion} PrismQuestion */

/**
 * Is a dramatised line only what it may be? State: `line`.
 * @type {PrismQuestion}
 */
export const onlyImagined = {
  type: 'noul',
  instructions:
    '`line` is spoken by a storytelling grandmother, Ajji, in the middle of a true story. Is it ONLY one small detail of sense or setting, such as light, weather, a smell or a sound, that she says aloud she is imagining?',
  criteria: {
    true: 'She makes it plain that she is imagining, with words such as "I think" or "just imagine", and imagines nothing but how the place looked, sounded, smelled or felt',
    false: 'It tells the detail as if it were known, or it adds an event, a person, a date, a number, a reason, speech, a thought or a feeling of somebody in the story',
  },
};

/**
 * Is there somewhere to be, and something to watch? Both are asked together about one scene.
 * State: `scene`, its lines in order.
 */
export const sceneQuestions = {
  place: /** @type {PrismQuestion} */ ({
    type: 'noul',
    instructions: '`scene` holds the lines of one scene of a story told aloud in spoken Kannada. Could a listener say WHERE it happens?',
    criteria: {
      true: 'The lines put the people of the story in a definite place, such as a room, a road, a school or a river bank, even if it is named only once',
      false: 'No place is given, or only a whole country or period, or the lines only sum up what happened over a long time',
    },
  }),
  action: /** @type {PrismQuestion} */ ({
    type: 'noul',
    instructions: '`scene` holds the lines of one scene of a story told aloud in spoken Kannada. Could a listener say WHAT somebody in the story DOES in it?',
    criteria: {
      true: 'Somebody in the story does or says something particular that could be watched as it happens',
      false: "The lines only describe, explain or give opinions, or only the storyteller herself does something",
    },
  }),
};

/**
 * Is the woman at the start the opposite of how she ends? State: `opening`, the lines before the story
 * begins; `ending`, the lines of its last scene.
 * @type {PrismQuestion}
 */
export const contrast = {
  type: 'noul',
  instructions:
    '`opening` and `ending` are the first and the last lines of one true story about a woman, told aloud in spoken Kannada. Is she clearly different at the end from how she was at the start?',
  criteria: {
    true: 'What she does, wants, believes or dares in `ending` is the opposite of, or a clear change from, how `opening` shows her',
    false: '`opening` does not show how she was, or shows her much as she is in `ending`, or the two have nothing to do with each other',
  },
};

/**
 * Does a caption add nothing, and does it say what the line says? Both are asked together about one
 * caption. State: `line`, in Kannada; `caption`; `before`, the lines just before it; `speaker`, who "I"
 * is. Not measured on the real service yet.
 */
export const captionQuestions = {
  added: /** @type {PrismQuestion} */ ({
    type: 'noul',
    instructions:
      '`caption` is the English of `line`, one sentence of a story told aloud in spoken Kannada. `before` holds the sentences told just before it and only shows who or what its pronouns mean. Does the caption say NOTHING that the line does not say?',
    criteria: {
      true: 'Everything in the caption is in the line, in other words or as a name in place of a pronoun',
      false: 'The caption adds something: a detail, a reason, a feeling, an explanation, or a fact that the line does not hold',
    },
  }),
  same: /** @type {PrismQuestion} */ ({
    type: 'noul',
    instructions:
      '`caption` is the English of `line`, one sentence of a story told aloud in spoken Kannada. `before` holds the sentences told just before it and only shows who or what its pronouns mean. Where the line says "I", outside quoted words, it is `speaker`. Does the caption mean the SAME as the line?',
    criteria: {
      true: 'A listener who reads only the caption understands the same thing: who, what, when, how many, and whether it is so',
      false: 'The caption changes the meaning or leaves out something that matters, such as "I live alone" turned into "I am the only one"',
    },
  }),
};
