import { readFile } from 'node:fs/promises';
import { MPEGDecoder } from 'mpg123-decoder';
import { beforeEach, describe, expect, test } from 'vitest';
import { steps } from '../../pipeline/steps.js';
import { approve, edited, EPISODE, linesOf, scripting } from './scripting.js';
import { reviewPage, workshop } from './workshop.js';

/** @type {import('./workshop.js').Workshop} */
let shop;
/** What Sarvam's voice answers. A test may change it. @type {(request: import('../stand-in/index.js').Received) => import('../stand-in/index.js').Answer} */
let voice;
beforeEach(async () => {
  shop = await workshop();
  // Short clips, since a long recording takes long to encode.
  voice = ({ json }) => ({ value: clip({ before: 0.1, sound: 0.2 + [...json.text].length / 200, after: 0.1 }) });
  shop.sarvam.reply('speak', (request) => voice(request), { always: true });
});
const { firstReviewed, secondReviewed, approveActs, review } = scripting(() => shop);

const RATE = 24000;
const record = (more = '') => shop.run(`record life 1 --yes${more}`);
const listen = () => reviewPage(shop, 'listen life 1', 'listen/life/1');
const status = async (/** @type {string} */ step) => new RegExp(`${step} 1 +(.*)`).exec((await shop.run('status life')).said)?.[1];
const spoken = () => shop.sarvam.requests('speak').map((r) => r.json);
const latest = () => shop.json(`${EPISODE}/recording.json`);
const clips = () => shop.files('work/life/clips');
/** @returns {Promise<any[]>} */
const scriptLines = async () => (await (await review()).look()).data.parts.flatMap((/** @type {any} */ p) => p.lines);

/** A WAV clip: silence, a tone, silence. @param {{ before?: number, sound?: number, after?: number, loud?: number }} [of] */
function clip({ before = 0.5, sound = 0.6, after = 0.7, loud = 6000 } = {}) {
  const samples = Int16Array.from({ length: Math.round((before + sound + after) * RATE) }, (_, i) => {
    const at = i / RATE - before;
    return at >= 0 && at < sound ? loud * Math.sin(2 * Math.PI * 300 * at + 1) : 0;
  });
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + samples.byteLength, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  for (const [at, n] of [[20, 1], [22, 1], [32, 2], [34, 16]]) header.writeUInt16LE(n, at);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.write('data', 36);
  header.writeUInt32LE(samples.byteLength, 40);
  return Buffer.concat([header, Buffer.from(samples.buffer)]).toString('base64');
}

/** Where sound really starts and stops in an MP3, and how loud each stretch is. @param {string} path */
async function heard(path) {
  const bytes = await readFile(shop.path(path));
  const decoder = new MPEGDecoder({ enableGapless: false });
  await decoder.ready;
  const { channelData, sampleRate } = decoder.decode(bytes);
  decoder.free();
  const size = RATE / 100;
  const [samples] = channelData;
  const loud = Array.from({ length: Math.floor(samples.length / size) }, (_, i) => samples.subarray(i * size, (i + 1) * size).reduce((most, s) => Math.max(most, Math.abs(s)), 0));
  /** @type {{ start: number, end: number, peak: number }[]} */
  const stretches = [];
  loud.forEach((peak, i) => {
    if (peak < 0.02) return;
    const last = stretches.at(-1);
    if (last && i / 100 - last.end < 0.1) Object.assign(last, { end: (i + 1) / 100, peak: Math.max(last.peak, peak) });
    else stretches.push({ start: i / 100, end: (i + 1) / 100, peak });
  });
  /** Away from its ends, where MP3 swings. @param {{ start: number, end: number }} stretch */
  const loudnessOf = ({ start, end }) => {
    const middle = samples.subarray((start + 0.1) * RATE, (end - 0.1) * RATE);
    return Math.sqrt(middle.reduce((sum, s) => sum + s * s, 0) / middle.length);
  };
  return { stretches: stretches.map((s) => ({ ...s, loudness: loudnessOf(s) })), // The decoder makes two channels of one, but the first frame's header says how many there are.
    isMono: bytes[3] >> 6 === 3, sampleRate, seconds: samples.length / RATE, bytes: bytes.length };
}

describe('recording', () => {
  test('is refused until the second review is complete, and costs nothing until then', async () => {
    await firstReviewed();
    expect(await record()).toMatchObject({ code: 1, said: expect.stringContaining("record can't start: second-review is") });
    expect(spoken()).toEqual([]);
  });

  test('is refused again once a line has gone back to the first review', async () => {
    await secondReviewed();
    const read = await review();
    const line = linesOf((await read.look()).data, '1.2')[0];
    await read.save('edit', edited(line, { kn: 'ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.' }));
    expect(await record()).toMatchObject({ code: 1, said: expect.stringContaining("record can't start: script is") });
    expect(spoken()).toEqual([]);
  });

  test('sends each line by itself to v4 Pro, with its tag and the settled voice, after saying that Pro has no price', async () => {
    await secondReviewed({ 3: 'happy' });
    const refused = await shop.run('record life 1');
    expect(refused).toMatchObject({ code: 1, said: expect.stringMatching(/Record \d+ lines with v4 Pro: about ₹\d/) });
    expect(refused.said).toMatch(/WARNING: .*v4.?pro/i);
    expect(refused.asked).toHaveLength(1);
    expect(spoken()).toEqual([]);

    expect(await record()).toMatchObject({ code: 0 });
    const lines = await scriptLines();
    const requests = spoken();
    expect(requests).toHaveLength(lines.length);
    expect(requests.map((r) => r.text).sort()).toEqual(lines.map((l, i) => (i === 2 ? `<happy> ${l.kn}` : l.kn)).sort());
    for (const r of requests) expect(r).toMatchObject({ model: 'bulbul:v4-pro', speaker: 'suchitra_kn_narration', pace: 0.85 });
    expect(await clips()).toHaveLength(lines.length);
    expect((await record()).said).toContain('nothing has changed since');
    expect(spoken()).toHaveLength(lines.length);
  });

  test('gives two mono 64 kbps MP3s whose line times are where each line is really heard', async () => {
    await secondReviewed();
    // Clips as uneven as a real voice: other silences, other lengths, other loudness.
    let n = 0;
    voice = () => ({ value: clip({ before: (n % 4) * 0.2, sound: 0.4 + (n % 3) * 0.2, after: (n % 5) * 0.2, loud: [2500, 6000, 15000, 30000][n++ % 4] }) });
    expect(await record()).toMatchObject({ code: 0 });
    const lines = await scriptLines();
    const { main, ending } = await latest();
    expect([...main.times, ...ending.times].map((t) => t.line)).toEqual(lines.map((l) => l.id));
    expect(ending.times).toHaveLength(2);

    for (const half of [main, ending]) {
      const { stretches, isMono, sampleRate, seconds, bytes } = await heard(`work/life/${half.file}`);
      expect([isMono, sampleRate]).toEqual([true, RATE]);
      expect((bytes * 8) / seconds / 1000).toBeCloseTo(64, 0);
      expect(stretches).toHaveLength(half.times.length);
      for (const [i, { start, end }] of half.times.entries()) {
        expect(Math.abs(stretches[i].start - start)).toBeLessThanOrEqual(0.06);
        expect(Math.abs(stretches[i].end - end)).toBeLessThanOrEqual(0.09);
      }
      const loudness = stretches.map((s) => s.loudness);
      expect(Math.max(...loudness) / Math.min(...loudness)).toBeLessThan(1.1);
      expect(Math.max(...stretches.map((s) => s.peak))).toBeLessThan(0.99);
    }

    // 0.4 s between lines, 1 s between scenes, 10 s after each of the two questions inside the episode.
    const pauses = main.times.slice(1).map((/** @type {any} */ t, /** @type {number} */ i) => ({ after: lines[i], seconds: t.start - main.times[i].end }));
    const tens = pauses.filter((/** @type {any} */ p) => p.seconds > 5);
    expect(tens.map((/** @type {any} */ p) => [p.after.job, Math.round(p.seconds * 10) / 10])).toEqual([['act-1', 10], ['before-moment', 10]]);
    const others = new Set(pauses.filter((/** @type {any} */ p) => p.seconds < 5).map((/** @type {any} */ p) => Math.round(p.seconds * 10) / 10));
    expect([...others].sort()).toEqual([0.4, 1]);
  });

  test('refuses lines that are too long with their tag before anything is paid for', async () => {
    await secondReviewed({ 3: 'happy' });
    const file = await shop.json(`${EPISODE}/script.json`);
    const id = (await scriptLines())[2].id;
    for (const part of Object.values(file.parts)) for (const line of /** @type {any} */ (part).lines) if (line.id === id) line.kn = 'ಅ'.repeat(495);
    await shop.put(`${EPISODE}/script.json`, file);
    const tags = await shop.json(`${EPISODE}/tags.json`);
    // Tagged as it now stands, so that only the tag makes it too long.
    const { saveMade } = await import('../../pipeline/made-for-lines.js');
    const { openScript } = await import('../../pipeline/script.js');
    const retag = { name: 'retag', summary: '', needs: [], forEpisode: true, options: {}, status: () => ({ state: /** @type {const} */ ('to do') }), run: async (/** @type {any} */ _, /** @type {any} */ book) => saveMade(book, 1, /** @type {any} */ (await openScript(book, 1)), 'tag', new Map([[id, { tag: 'happy', why: null, by: 'person' }]])) };
    const free = steps.map((s) => (s.name === 'record' ? { ...s, needs: [] } : s));
    expect(await shop.run('retag life 1', { steps: [...free, retag] })).toMatchObject({ code: 0 });
    expect(tags[id].made.tag).toBe('happy');
    expect(await shop.run('record life 1 --yes', { steps: free })).toMatchObject({ code: 1, said: expect.stringContaining(`${id} has 503`) });
    expect(spoken()).toEqual([]);
  });
});

describe('when v4 Pro fails', () => {
  test.each([
    ['is not found', 404, 'Model bulbul:v4-pro not found'],
    // What the real service says of a model that doesn't exist.
    ['is no longer a choice', 400, "Validation Error(s):\n- model: Input should be 'bulbul:v3' or 'bulbul:v4-flash'"],
  ])('because it %s, the rest is voiced with Flash without tags, and the record says so', async (_, http, message) => {
    await secondReviewed({ 3: 'happy' });
    const usual = voice;
    voice = (request) => (request.json.model === 'bulbul:v4-pro' ? { status: http, body: { error: { code: 'invalid_request_error', message } } } : usual(request));
    const { code, said } = await record();
    expect(code).toBe(0);
    expect(said).toContain('v4 Pro is not available');
    const flash = spoken().filter((r) => r.model === 'bulbul:v4-flash');
    const lines = await scriptLines();
    expect(flash.map((r) => r.text).sort()).toEqual(lines.map((l) => l.kn).sort());
    expect(spoken().length - flash.length).toBeLessThanOrEqual(3);
    expect((await latest()).clips.every((/** @type {any} */ c) => c.model === 'bulbul:v4-flash')).toBe(true);
    expect(await status('record')).toContain('voiced with v4 Flash');
  });

  test('because it refuses a text, her voice is not changed', async () => {
    await secondReviewed();
    const usual = voice;
    voice = (request) => (request.json.model === 'bulbul:v4-pro' ? { status: 400, body: { error: { code: 'invalid_request_error', message: 'Validation Error(s):\n- text: Too long for model bulbul:v4-pro' } } } : usual(request));
    expect((await record()).code).toBe(1);
    expect(spoken().filter((r) => r.model === 'bulbul:v4-flash')).toEqual([]);
  });

  test.each([['busy', 'busy'], ['down', 'error'], ['without credits', 'no-credits'], ['refusing the key', 'bad-key']])('because it is %s, her voice is not changed, and what was paid for is kept', async (_, fault) => {
    await secondReviewed();
    voice = () => ({ fault: /** @type {any} */ (fault) });
    expect(await record()).toMatchObject({ code: 1 });
    expect(new Set(spoken().map((r) => r.model))).toEqual(new Set(['bulbul:v4-pro']));
    expect(await clips()).toEqual([]);
  });

  test('the owner can choose Flash for a while', async () => {
    await secondReviewed({ 3: 'happy' });
    expect((await record(' --flash')).said).toMatch(/with v4 Flash, without emotion tags: about/);
    expect(new Set(spoken().map((r) => r.model))).toEqual(new Set(['bulbul:v4-flash']));
    expect(spoken().some((r) => r.text.includes('<'))).toBe(false);
  });

  test('a clip that holds only silence is not taken', async () => {
    await secondReviewed();
    const usual = voice;
    const [silent, ...others] = await scriptLines();
    voice = (request) => (request.json.text === silent.kn ? { value: clip({ sound: 0 }) } : usual(request));
    expect(await record()).toMatchObject({ code: 1, said: expect.stringContaining('sent only silence') });
    expect(await clips()).toHaveLength(spoken().length - 1);
    voice = usual;
    expect(await record()).toMatchObject({ code: 0 });
    // Only the silent one was asked for twice.
    expect(spoken()).toHaveLength(others.length + 2);
  });
});

describe('listening', () => {
  test('a person marks a line, only that line is paid for again, its first clip is kept, and the recording is approved', async () => {
    await secondReviewed();
    await record();
    const before = await clips();
    const page = await listen();
    let now = await page.look();
    const line = now.data.lines[4];
    now = await page.save('mark', { line: line.id, why: 'She says the name wrongly' });
    expect(now.data).toMatchObject({ marked: 1, isJoined: false });
    expect(now.approvals.recording.problems).toHaveLength(1);
    expect(await approve(page, 'recording')).toMatchObject({ status: 409 });
    expect(await status('record')).toBe('to do: 1 line to record, 1 of them again because you marked it');

    const { length } = spoken();
    const { said } = await record();
    expect(spoken().slice(length).map((r) => r.text)).toEqual([line.kn]);
    expect(said).toContain('This is recording 2');
    const after = await clips();
    expect(after).toHaveLength(before.length + 1);
    expect(after).toEqual(expect.arrayContaining(before));
    now = await approve(page, 'recording');
    expect(now.approvals.recording.state).toBe('approved');
    expect(await status('listen')).toMatch(/^done: recording 2/);
  });

  test('one line can be recorded again by its ID, which cancels the approval', async () => {
    await secondReviewed();
    await record();
    const page = await listen();
    const { data } = await approve(page, 'recording');
    const { length } = spoken();
    expect(await record(` --line ${data.lines[4].id}`)).toMatchObject({ code: 0 });
    expect(spoken()).toHaveLength(length + 1);
    // The stand-in says the same thing the same way, so the files are the same, and so is the approval.
    expect((await latest()).clips[4].file).toMatch(/-2\.wav$/);
    voice = () => ({ value: clip() });
    expect(await record(` --line ${data.lines[4].id}`)).toMatchObject({ code: 0 });
    expect((await page.look()).approvals.recording.state).toBe('changed');
    expect(await record(' --line nobody')).toMatchObject({ code: 1, said: expect.stringContaining('has no line nobody') });
  });

  test('a pause can be changed on any line for nothing, but a question keeps its ten seconds', async () => {
    await secondReviewed();
    await record();
    const { length } = spoken();
    const page = await listen();
    const { data } = await page.look();
    const [first, next] = data.lines;
    expect(first.pause).toBe(0.4);
    let now = await page.save('pause', { line: first.id, seconds: 2.5 });
    expect(now.data.isJoined).toBe(false);
    now = await page.save('join', {});
    expect(now.data).toMatchObject({ isJoined: true, run: 2 });
    const gap = now.data.lines[1].time.start - now.data.lines[0].time.end;
    expect(gap - (next.time.start - first.time.end)).toBeCloseTo(2.1, 1);
    const question = data.lines.find((/** @type {any} */ l) => l.isQuestion);
    expect(await page.save('pause', { line: question.id, seconds: 3 })).toMatchObject({ status: 409, error: expect.stringContaining('at least 10 seconds') });
    expect((await page.save('pause', { line: question.id, seconds: 12 })).status).toBe(200);
    expect(spoken()).toHaveLength(length);
  });

  test('a line that is reworded is the only one recorded again', async () => {
    await secondReviewed();
    await record();
    const read = await review();
    const line = linesOf((await read.look()).data, '1.2')[0];
    await read.save('edit', edited(line, { kn: 'ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.' }));
    await shop.run('score life 1 --yes');
    await approveActs();
    await shop.run('caption life 1 --yes');
    await shop.run('prepare-tags life 1');
    await shop.put('work/life/claude/tags/1/answer.txt', 'DONE | 0');
    await shop.run('load-tags life 1');
    const second = await reviewPage(shop, 'second-review life 1', 'second-review/life/1');
    for (const { id } of (await second.look()).data.acts) await approve(second, `captions:${id}`);
    const { length } = spoken();
    expect(await record()).toMatchObject({ code: 0 });
    expect(spoken().slice(length).map((r) => r.text)).toEqual(['ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.']);
  });

  test('the page is given any part of a recording, so that a click on a line can jump to it', async () => {
    await secondReviewed();
    await record();
    const page = await listen();
    const { data } = await page.look();
    const address = `${page.address}/files/listen/life/1/${data.halves[0].name}`;
    const all = Buffer.from(await (await fetch(address)).arrayBuffer());
    const part = await fetch(address, { headers: { Range: 'bytes=1000-1999' } });
    expect([part.status, part.headers.get('content-range')]).toEqual([206, `bytes 1000-1999/${all.length}`]);
    expect(Buffer.from(await part.arrayBuffer()).equals(all.subarray(1000, 2000))).toBe(true);
    expect((await fetch(address, { headers: { Range: `bytes=${all.length}-` } })).status).toBe(416);
    expect((await fetch(`${page.address}/files/listen/life/1/1/recording.json`)).status).toBe(404);
  });
});
