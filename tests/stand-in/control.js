// Controls a running stand-in through its web address, for code that can't start one itself: Worker
// tests and the browser run. It has the same `reply`, `requests` and `reset` as `startStandIn()` gives.

/** @typedef {import('./index.js').Received} Received */
/** @typedef {import('./index.js').StandInService} StandInService */

/** @param {string} address */
export function standInAt(address) {
  /** @param {string} action @param {unknown} [body] */
  const control = async (action, body = {}) => {
    const response = await fetch(`${address}/stand-in/${action}`, { method: 'POST', body: JSON.stringify(body) });
    if (!response.ok) throw new Error(`The stand-in refused ${action}: ${await response.text()}`);
    return response.json();
  };
  return {
    address,
    /** @param {StandInService} service @param {import('./index.js').Answer} answer @param {import('./index.js').When} [when] */
    reply: async (service, answer, when) => void (await control('reply', { service, answer, when })),
    /** @param {StandInService} [service] @returns {Promise<Received[]>} */
    requests: async (service) => /** @type {Received[]} */ (await control('requests')).filter((r) => !service || r.service === service),
    reset: async () => void (await control('reset')),
    /** A separate stand-in at an address of its own. @param {string} name */
    room: (name) => standInAt(`${address}/room/${name}`),
  };
}
