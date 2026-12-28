/** One thing a screen can save. @template {import('valibot').GenericSchema} S @param {S} input @param {import('./screens.js').Action<S>['run']} run @returns {import('./screens.js').Action<S>} */
export const action = (input, run) => ({ input, run });
