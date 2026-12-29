// All spending together, to compare with Sarvam's own usage page: the pipeline's log, and what the
// preview and the live app wrote in their databases.
import { Refusal } from '../files.js';
import { LIMITS, spendingLog, TOTAL } from '../spending.js';

/** @type {import('../steps.js').Tool} */
export default {
  name: 'spend',
  forBook: false,
  summary: 'Add up what the pipeline, the preview and the live app have spent',
  options: {},

  async run({ print, root, openStorage }) {
    const pipeline = spendingLog(root).total();
    print(`Pipeline  ₹${pipeline.toFixed(2)} of ₹${LIMITS.pipeline}`);
    let total = pipeline;
    let unknown = 0;
    for (const version of /** @type {const} */ (['preview', 'live'])) {
      const name = version === 'preview' ? 'Preview' : 'Live   ';
      try {
        const storage = await openStorage(version);
        const spent = await storage.spent().finally(storage.close);
        total += spent;
        print(`${name}   ₹${spent.toFixed(2)}`);
      } catch (error) {
        if (!(error instanceof Refusal)) throw error;
        unknown++;
        print(`${name}   not known: ${error.message}`);
      }
    }
    print(`Together  ${unknown ? 'at least ' : ''}₹${total.toFixed(2)} of ₹${TOTAL.toLocaleString('en-IN')}${unknown ? ', without what is not known above' : ''}`);
    if (total > TOTAL) print('WARNING: that is over the budget.');
  },
};
