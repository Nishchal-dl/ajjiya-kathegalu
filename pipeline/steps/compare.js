// Compares an approved episode with a plain version of the same story. One command, run again after each
// part that Claude or a person does: it goes on with whatever comes next, and says what that is.
//
//   1. The owner chooses the episode, which is written down with its time.
//   2. Claude writes the plain version, in one attempt.
//   3. Prism finds and checks the claims of both, and the plain version is voiced.
//   4. A person checks the failed claims, without being told which version each came from.
//   5. The owner picks a matching pair of clips, which are captioned, uploaded and linked.
import { existsSync } from 'node:fs';
import { prepareWork, stateOf } from '../claude-work.js';
import { chooseEpisode } from '../comparison/choose.js';
import { countClaims, isChecked, VERSIONS } from '../comparison/claims.js';
import { checkDocument, writeDocument } from '../comparison/document.js';
import { allComparisons, chosen, openComparison } from '../comparison/files.js';
import { loadPlain, plainWork } from '../comparison/plain-version.js';
import { captionPlain, isUploaded, uploadSound, voicePlain } from '../comparison/sound.js';
import { Refusal } from '../files.js';
import { saysYes } from '../paid.js';
import { openReview } from '../review/server.js';

/** @typedef {import('../run.js').Context} Context */

/** @type {import('../steps.js').Tool} */
export default {
  name: 'compare',
  forBook: true,
  forEpisode: true,
  needs: ['confirm-rights', 'script', 'second-review', 'record', 'listen'],
  summary: 'Compare an approved episode with a plain version of the same story, for doc/harness-results.md. Run it again after each part: it says what comes next. Paid for',
  options: {
    yes: 'Spend the estimates without asking',
    flash: 'Voice the plain version with v4 Flash while v4 Pro is unavailable',
    live: 'Put the recordings in the live version, and not the preview',
  },
  values: { site: 'The web address of that version, for the links. Asked for once, and remembered' },

  async run(context, theBook, number, ready) {
    const { print, root, flags, clock } = context;
    const [book, episode] = [/** @type {import('../books.js').Book} */ (theBook), /** @type {number} */ (number)];
    const again = `node pipeline compare ${book.name} ${episode}`;
    const look = async () => chosen(await openComparison(book, episode));
    // Before anything is chosen, paid for or changed.
    await checkDocument(root);

    if (!(await openComparison(book, episode)).choice) {
      await ready();
      print(`This chooses episode ${episode} of ${book.settings.title.en} for a comparison, before anybody has seen a plain version of it.`);
      print("The choice and its time are written into doc/harness-results.md and stay there, whichever version does better. Another episode can be added later, and can't take its place.");
      if (!saysYes(await context.ask('Type "yes" to choose it: '))) throw new Refusal('Nothing was chosen, and nothing was written.');
      await chooseEpisode(book, episode, new Date(clock.now()).toISOString());
      print(`Chosen, and written into ${await writeDocument(context)}.`);
    }

    let open = await look();
    const work = plainWork(open);
    if (!open.plain) {
      // The choice may stand without its place in the document, if the command was stopped just then.
      if (!open.document) await writeDocument(context);
      const { isPrepared, isAnswered } = await stateOf(book, work);
      if (!isAnswered) {
        if (!isPrepared) await prepareWork(context, book, work);
        else print(`Claude has not written the plain version yet. Tell Claude Code: Follow ${book.work('claude', 'story', String(episode), 'instructions.md')}`);
        print('Do that in a new session of Claude Code, so that nothing it did for the episode reaches the plain version. It has one attempt.');
        return print(`Next, load what it wrote: ${again}`);
      }
      await loadPlain(context, open);
      await writeDocument(context);
      return print(`Next, count the claims of both versions and voice the plain one, which is paid for: ${again}`);
    }

    if (existsSync((await stateOf(book, work)).answer)) {
      throw new Refusal(`The plain version has one attempt, and it is already loaded. Nothing was read from ${(await stateOf(book, work)).answer}. Delete that file, then run this again.`);
    }
    if (!open.claims) {
      await countClaims(context, open);
      open = await look();
    }
    if (!open.audio) {
      await voicePlain(context, open);
      open = await look();
    }
    await writeDocument(context);

    const page = `compare/${book.name}/${episode}`;
    if (!isChecked(open)) {
      print(`Prism has checked both versions. Now decide on the ${open.claims?.items.length} claims it failed. The page doesn't say which version each is from, and the counts come afterwards. Don't look in ${open.folder} before you have finished.`);
      print(`When you have finished, pick the clips on the same page. Then: ${again}`);
      return openReview(context, page);
    }
    if (VERSIONS.some((version) => !open.clips.clips[version])) {
      print('The counts are in doc/harness-results.md. Now pick a clip of about a minute from each version, where both tell the same part.');
      print(`Then caption and upload them: ${again}`);
      return openReview(context, page);
    }

    const version = flags.live ? 'live' : 'preview';
    if (!isUploaded(open, version)) {
      const address = await addressOf(context, version);
      await captionPlain(context, open);
      open = await look();
      await uploadSound(context, open, version, address);
    } else await captionPlain(context, open);
    print(`${await writeDocument(context)} is up to date.`);
    print('Next, write in it what only you can say: your own words, the five questions about each version, which you prefer, and how trying the app went. This command never changes what you write there.');
    print(`To change a clip or a caption, open the page with node pipeline review, then run this again.${version === 'preview' ? ` To link to the live version: ${again} --live` : ''}`);
  },
};

/** Where that version is on the web. @param {Context} context @param {import('../storage.js').Version} version */
async function addressOf({ root, values, ask }, version) {
  const known = (await allComparisons(root)).findLast((c) => c.uploads[version])?.uploads[version]?.address;
  const given = values.site ?? known ?? (await ask(`The web address of the ${version === 'live' ? 'live version' : 'preview'}, such as https://….workers.dev: `));
  const url = URL.parse(given.trim());
  if (url?.protocol !== 'https:' || url.username || url.pathname !== '/' || url.search || url.hash) throw new Refusal(`"${given}" is no web address of the site. Give it with --site https://…`);
  return url.origin;
}
