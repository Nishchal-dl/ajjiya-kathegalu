// The shared Sarvam client in the Worker's own runtime, against the stand-in the Worker tests use.
import { env } from 'cloudflare:workers';
import { expect, test } from 'vitest';
import { bytesOf, createSarvam } from '../../shared/sarvam.js';
import { standInAt } from '../stand-in/control.js';

/** Each test gets a stand-in of its own. @param {string} room @param {Partial<Parameters<typeof createSarvam>[0]>} [options] */
function client(room, options) {
  const standIn = standInAt(/** @type {string} */ (env.SARVAM_ADDRESS)).room(room);
  /** @type {import('../../shared/sarvam.js').PaidResult[]} */
  const calls = [];
  const meter = { after: (/** @type {import('../../shared/sarvam.js').PaidResult} */ call) => void calls.push(call) };
  return { standIn, calls, sarvam: createSarvam({ key: 'test-key', address: standIn.address, meter, retryWaits: [], ...options }) };
}

const messages = [{ role: /** @type {const} */ ('user'), content: 'ಮಳೆ ಬಗ್ಗೆ ಹೇಳು' }];

test('every live service answers, and its cost is reported', async () => {
  const { standIn, calls, sarvam } = client('services');
  await standIn.reply('chat', { value: 'ಮಳೆ ಬಂತು, ಮಗು.' });
  await standIn.reply('prism', { value: { about: 'ajji', true: 0.2 } });

  expect(await sarvam.chat({ model: 'sarvam-105b-conversations', messages, maxTokens: 100 })).toBe('ಮಳೆ ಬಂತು, ಮಗು.');
  expect(await sarvam.chat({ messages, maxTokens: 100 })).toBeTruthy();
  const answers = await sarvam.prism({
    state: { question: 'ನೀನು ಯಾರು?' },
    questions: {
      about: { type: 'choice', instructions: 'What is it about?', criteria: { story: 'The story', ajji: 'Ajji' } },
      true: { type: 'noul', instructions: 'Is it true?' },
    },
  });
  expect(answers).toMatchObject({ about: { choice: 'ajji' }, true: { noul: 0.2 } });
  const text = 'ಬಾ ಮಗು, ಕೂತ್ಕೋ.';
  const sound = bytesOf(await sarvam.speak({ model: 'bulbul:v4-flash', text, speaker: 'suchitra_kn_narration', pace: 0.85 }));
  expect(new TextDecoder().decode(sound.slice(0, 4))).toBe('RIFF');
  expect(await sarvam.hear({ recording: new Blob([sound]), name: 'q.wav', seconds: 30 })).toBeTruthy();

  expect(calls.map((c) => [c.service, c.result])).toEqual([
    ['sarvam-105b-conversations', 'ok'],
    ['sarvam-105b', 'ok'],
    ['sarvam-prism', 'ok'],
    ['bulbul:v4-flash', 'ok'],
    ['saaras:v4', 'ok'],
  ]);
  expect(calls[3]).toMatchObject({ usage: { characters: 15 }, rupees: 0.03 });
  expect(calls[4].rupees).toBe(0.245);
});

test('empty credits are told apart from every other failure', async () => {
  const { standIn, sarvam } = client('faults', { timeouts: { chat: 300 } });
  const kinds = { 'no-credits': 'no-credits', busy: 'busy', error: 'service', overloaded: 'service', 'bad-key': 'bad-key', timeout: 'timeout', drop: 'network' };
  for (const [fault, kind] of Object.entries(kinds)) {
    await standIn.reply('chat', { fault: /** @type {import('../stand-in/index.js').Fault} */ (fault) });
    await expect(sarvam.chat({ messages, maxTokens: 100 })).rejects.toMatchObject({ kind });
  }
});

test('an answer that is empty or cut off is a failure that was charged', async () => {
  const { standIn, calls, sarvam } = client('unusable', { retryWaits: [1, 1, 1] });
  await standIn.reply('chat', { value: ' ' });
  await expect(sarvam.chat({ messages, maxTokens: 100 })).rejects.toMatchObject({ kind: 'unusable' });
  expect(calls).toMatchObject([{ result: 'unusable', charged: 'yes' }]);
  expect(await standIn.requests('chat')).toHaveLength(1);
});

test('the caller can give up on a slow reply', async () => {
  const { standIn, sarvam } = client('slow');
  await standIn.reply('prism', { delay: 5_000 });
  const asked = sarvam.prism({ state: '', questions: { a: { type: 'noul', instructions: '' } }, signal: AbortSignal.timeout(50) });
  await expect(asked).rejects.toMatchObject({ kind: 'cancelled' });
});

test('the stand-in can answer by what a request says, and keeps a log of what it was sent', async () => {
  const { standIn, sarvam } = client('script');
  await standIn.reply('chat', { value: 'ಹೊಳೆ' }, { when: 'river', always: true });
  const ask = (/** @type {string} */ content) => sarvam.chat({ messages: [{ role: 'user', content }], maxTokens: 10 });
  expect(await Promise.all([ask('rain'), ask('the river'), ask('river again')])).toEqual([expect.not.stringMatching(/^ಹೊಳೆ$/), 'ಹೊಳೆ', 'ಹೊಳೆ']);
  expect((await standIn.requests('chat')).map((r) => r.json.messages[0].content).sort()).toEqual(['rain', 'river again', 'the river']);
  await standIn.reset();
  expect(await standIn.requests()).toEqual([]);
});
