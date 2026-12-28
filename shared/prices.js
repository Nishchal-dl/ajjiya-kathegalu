// What Sarvam charges and allows, for the pipeline and the live answers. The only place either is set.
//
// Checked on 28 December 2026 against Sarvam's documentation and with small real calls:
//   https://docs.sarvam.ai/api/getting-started/pricing
//   https://docs.sarvam.ai/doc-ai/resources/pricing
//   https://docs.sarvam.ai/doc-ai/parse/overview
//   https://docs.sarvam.ai/api/getting-started/rate-limits
// The pricing page leaves out Saaras v4 (its price here is from elsewhere in the documentation) and v4 Pro.
// Prices are rupees without GST, on the pay-as-you-go plan. When you check them again, change `checked`.

/**
 * How much of a service was used. Input tokens include the cached ones.
 * @typedef {{ inputTokens?: number, cachedTokens?: number, outputTokens?: number, characters?: number, seconds?: number, pages?: number }} Usage
 */
/** @typedef {keyof typeof services} Service */
/**
 * @typedef {object} Price
 * @property {Usage} rupees For one of each unit.
 * @property {string} checked
 * @property {string | null} validUntil The last day Sarvam has promised this price for, if it named one.
 * @property {string | null} unconfirmed Why the price is a guess. Null when Sarvam publishes it.
 */

const checked = '2026-12-28';
const published = { checked, validUntil: null, unconfirmed: null };
/** The introductory price. What follows it had not been published. @type {Price} */
const price105b = {
  rupees: { inputTokens: 10 / 1e6, cachedTokens: 0.25 / 1e6, outputTokens: 25 / 1e6 },
  checked,
  validUntil: '2026-12-31',
  unconfirmed: null,
};

/** `together` names services that share one limit of requests per minute. */
export const services = {
  'sarvam-105b': { price: price105b, together: 'chat', perMinute: 60 },
  'sarvam-105b-conversations': { price: price105b, together: 'chat', perMinute: 60 },
  'sarvam-prism': { price: /** @type {Price} */ ({ rupees: { inputTokens: 4 / 1e6 }, ...published }), together: 'prism', perMinute: 120 },
  'bulbul:v4-flash': { price: /** @type {Price} */ ({ rupees: { characters: 2 / 1000 }, ...published }), together: 'speech', perMinute: 150 },
  'bulbul:v4-pro': {
    price: /** @type {Price} */ ({
      rupees: { characters: 2 / 1000 },
      checked,
      validUntil: null,
      unconfirmed: "Sarvam publishes no price for it, so this uses v4 Flash's",
    }),
    together: 'speech',
    perMinute: 150,
  },
  'saaras:v4': { price: /** @type {Price} */ ({ rupees: { seconds: 0.49 / 60 }, ...published }), together: 'hearing', perMinute: 150 },
  'vision-parse': { price: /** @type {Price} */ ({ rupees: { pages: 0.5 }, ...published }), together: 'parse', perMinute: 200 },
};

/** The most one request may hold. */
export const limits = {
  parsePages: 20,
  parseBytes: 100 * 1024 * 1024,
  hearSeconds: 30,
  /** Emotion tags count. */
  speakCharacters: { 'bulbul:v4-flash': 2500, 'bulbul:v4-pro': 500 },
};

/** @param {Service} service @param {Usage} usage @returns {number} Rupees */
export function cost(service, usage) {
  const { inputTokens = 0, cachedTokens = 0, outputTokens = 0, characters = 0, seconds = 0, pages = 0 } = services[service].price.rupees;
  return round(
    ((usage.inputTokens ?? 0) - (usage.cachedTokens ?? 0)) * inputTokens +
      (usage.cachedTokens ?? 0) * cachedTokens +
      (usage.outputTokens ?? 0) * outputTokens +
      (usage.characters ?? 0) * characters +
      (usage.seconds ?? 0) * seconds +
      (usage.pages ?? 0) * pages,
  );
}

/** To a millionth of a rupee, so sums don't drift. @param {number} rupees */
export const round = (rupees) => Math.round(rupees * 1e6) / 1e6;

/**
 * What to say beside an estimate when a price it uses can't be trusted.
 * @param {Iterable<Service>} used @param {number} now Milliseconds
 */
export function priceWarnings(used, now) {
  const today = new Date(now).toISOString().slice(0, 10);
  return [...new Set(used)].flatMap((service) => {
    const { validUntil, unconfirmed, checked: on } = services[service].price;
    const warnings = [];
    if (unconfirmed) warnings.push(`the price of ${service} is NOT CONFIRMED: ${unconfirmed}.`);
    if (validUntil && today > validUntil) {
      warnings.push(`the price of ${service} ENDED on ${validUntil} and may be higher now. Check it and correct shared/prices.js (last checked ${on}).`);
    }
    return warnings;
  });
}
