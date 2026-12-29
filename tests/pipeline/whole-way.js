// Takes an invented book the whole way, command by command, from its settings to an episode in the
// preview. Which book it is changes nothing here but what the owner would write about it: its title, its
// woman, its edition, its hook and its content note. The pages are those of the long invented life,
// since the invented books themselves are too short for the pipeline to plan.
//
// It belongs to no test runner, because the browser run uses it too.
import { readFile } from 'node:fs/promises';
import { asAnswer, goodScript } from '../invented-books/long-life-script.js';
import { longLife, modelReplies, usualReplies } from '../invented-books/long-life.js';
import { photoOf } from '../invented-books/photo.js';
import { clip, openReviewPage, scanPdf } from './shop.js';

const PAGES = 45;
/** The printed number of an image. */
const printed = (/** @type {number} */ scan) => scan + 10;

/**
 * @param {import('./shop.js').Workshop} shop @param {import('../invented-books/parts.js').InventedBook} invented
 * @param {'text' | 'scan'} source A typed text with a picture of each page, or one PDF of pictures.
 */
export async function takeTheWholeWay(shop, invented, source) {
  const { book, title, woman, hook, edition, contentNote } = invented;
  /** Every command must succeed. @param {string} command @param {string[]} answers */
  const run = async (command, ...answers) => {
    const { code, said } = await shop.run(command, { answers });
    if (code !== 0) throw new Error(`"${command}" ended with ${code}:\n${said}`);
    return said;
  };
  /** A page of the review page: what is done there, then closed. @param {string} command @param {string} screen @param {(page: Page) => Promise<void>} work */
  const review = async (command, screen, work) => {
    const page = await openReviewPage(shop, command, screen);
    try {
      await work({
        look: page.look,
        async save(action, input) {
          const saved = await page.save(action, input);
          if (saved.status !== 200) throw new Error(`${screen} refused ${action}: ${JSON.stringify(saved).slice(0, 1000)}`);
        },
        /** Approves whatever is not approved yet and has a name like this. */
        async approve(which) {
          for (const [what, { state, print }] of Object.entries((await page.look()).approvals)) if (which.test(what) && state !== 'approved') await this.save('approve', { what, print });
        },
      });
    } finally {
      await page.close();
    }
  };

  shop.sarvam.reply('speak', { value: clip({ before: 0.1, sound: 0.6, after: 0.1 }) }, { always: true });
  const marks = contentNote ? [`CONTENT | 14.2-14.3 | ${contentNote.subjects[0]} | It says so`] : [];
  shop.sarvam.reply('chat', modelReplies({ part: (scans) => [...usualReplies.part(scans), ...(scans.includes(14) ? marks : [])] }), { always: true });

  // What the owner supplies.
  const { settings, text } = longLife(PAGES);
  await shop.put(`books/${book}/settings.json`, { ...settings, title, woman, edition, source });
  if (source === 'scan') {
    const pages = text.split('\f');
    shop.print((scan) => pages[scan - 1]);
    await shop.put(`work/${book}/source/scan.pdf`, await scanPdf(PAGES, (scan) => photoOf(printed(scan))));
  } else {
    await shop.put(`work/${book}/source/book.txt`, text);
    for (let scan = 1; scan <= PAGES; scan++) await shop.put(`work/${book}/source/page-${scan}.jpg`, photoOf(printed(scan)));
  }
  await shop.put('recordings/wording.json', await readFile('recordings/wording.json', 'utf8'));

  // The book.
  await run(`read ${book}${source === 'scan' ? ' --yes' : ''}`);
  await run(`check-pages ${book}`, 'yes');
  await run(`confirm-rights ${book}`, 'yes');
  await run(`map ${book} --yes`);
  await review(`choose ${book}`, `choose/${book}`, async (page) => {
    await page.save('moment', { sentence: '26.4', episode: null });
    const core = { what: 'She takes the oar', before: 'She obeys', after: 'She decides', question: 'Will she cross?' };
    await page.save('core', { episode: 1, core });
    await page.save('content', { episode: 1, note: contentNote });
    await page.save('hook', { hook });
    if (contentNote) await page.save('content-note', { text: contentNote.text });
    await page.approve(/^episode-list$/);
  });

  // The episode's plan and words.
  await shop.run(`plan ${book} 1 --yes`, { stop: AbortSignal.abort(), port: 0 });
  const episodeTitle = invented.episodes[0].title;
  await review('review', `plan/${book}/1`, async (page) => {
    for (const { key, accepted } of (await page.look()).data.notices) if (key && !accepted) await page.save('accept', { key, accepted: true });
    await page.save('titles', { title: episodeTitle, acts: invented.episodes[0].acts.map((act) => act.title) });
    await page.approve(/^plan$/);
  });
  await run(`translate ${book} 1 --yes`);
  const claude = `work/${book}/claude`;
  await run(`prepare-spoken ${book} 1`);
  const ids = (await shop.text(`${claude}/spoken/1/input.txt`)).split('\n').filter(Boolean).map((line) => line.split(' | ')[0]);
  await shop.put(`${claude}/spoken/1/answer.txt`, ids.map((id) => `SPOKEN | ${id} | ಅವತ್ತು ನಾನು ಹೋಗಿ ಮಾತಾಡ್ದೆ, ${id}.`).join('\n'));
  await run(`load-spoken ${book} 1`);
  await run(`prepare-draft ${book} 1`);
  const special = [
    ...(edition.translation ? [{ kind: 'TRANSLATED', part: 'opening', kn: 'ಈ ಪುಸ್ತಕ ಇಂಗ್ಲಿಷಿಂದ ಬಂದದ್ದು, ಸ್ವಲ್ಪ ಚಿಕ್ಕದು ಮಾಡಿದಾರೆ.' }] : []),
    ...(contentNote ? [{ kind: 'HEAVY', part: 'opening', kn: 'ಇವತ್ತಿನ ಕಥೆ ಸ್ವಲ್ಪ ಭಾರ, ನಿಧಾನಕ್ಕೆ ಕೇಳು.' }] : []),
  ];
  const lines = goodScript(await shop.text(`${claude}/draft/1/input.txt`), { special }).map((line) => ({ ...line, kn: line.kn.replace('ಸಾವಂತ್ರಿ', woman.kn.split(' ')[0]) }));
  // Two book lines in every scene are enough.
  const few = lines.filter((line, i) => line.kind !== 'BOOK' || lines.slice(0, i).filter((other) => other.kind === 'BOOK' && other.part === line.part).length < 2);
  await shop.put(`${claude}/draft/1/answer.txt`, asAnswer(few));
  await run(`load-draft ${book} 1`);

  // Both reviews.
  await run(`score ${book} 1 --yes`);
  await review(`script ${book} 1`, `script/${book}/1`, (page) => page.approve(/^act:/));
  await run(`caption ${book} 1 --yes`);
  await run(`prepare-tags ${book} 1`);
  await shop.put(`${claude}/tags/1/answer.txt`, 'DONE | 0');
  await run(`load-tags ${book} 1`);
  await run(`prepare-passages ${book} 1`);
  const cited = [...(await shop.text(`${claude}/passages/1/input.txt`)).matchAll(/^(\d+\.\d+) \| /gm)];
  await shop.put(`${claude}/passages/1/answer.txt`, cited.map(([, id]) => `SAME | ${id}`).join('\n'));
  await run(`load-passages ${book} 1`);
  await review(`second-review ${book} 1`, `second-review/${book}/1`, (page) => page.approve(/^(passages$|page:|captions:)/));

  // Her voice, and what she says in every book.
  await run(`record ${book} 1 --yes`);
  await review(`listen ${book} 1`, `listen/${book}/1`, (page) => page.approve(/^recording$/));
  await review('recordings', 'recordings', (page) => page.approve(/^wording:/));
  await run('voice-recordings --yes');
  await review('recordings', 'recordings', (page) => page.approve(/^voice$/));
  await run('publish-recordings');
  return run(`publish ${book} 1`);
}
/** @typedef {{ look: import('./shop.js').ReviewPage['look'], save: (action: string, input: unknown) => Promise<void>, approve: (which: RegExp) => Promise<void> }} Page */
