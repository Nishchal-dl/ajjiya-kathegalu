# ajjiya-kathegalu
A Kannada grandmother who tells you the true lives of remarkable women, one evening at a time. Built with Sarvam AI.

## Working on it

Needs Node 22.12 or later. Nothing here needs a key: a stand-in answers for Sarvam.

```sh
npm ci
npm run dev                       # the whole app with two invented books, at the address it prints
npm run dev:real                  # the same with the real Sarvam: needs a key and SPENDS CREDITS
npm run seed                      # put the invented books in local storage again

npx playwright install chromium   # once, for the browser run
npm test                          # type check and every group of tests at the same time
npm run test:playback             # or one of: typecheck, test:worker, test:pipeline, test:browser
```

| Folder | Holds |
| --- | --- |
| `app/` | Screens and playback. All Kannada interface text is in `app/text.js` |
| `worker/` | Live requests, the cut-offs that sort questions in `worker/sorting.js`, how answers are written and checked in `worker/answers.js`, which earlier replies she may mention in `worker/mentioning.js`, and the database tables in `worker/migrations/` |
| `pipeline/` | Making episodes. Its steps are listed in `pipeline/steps.js`, and the review page's screens in `pipeline/review/screens.js` |
| `shared/` | The published file formats and their one check, the Sarvam client, and Sarvam's prices and limits |
| `tests/invented-books/` | Made-up books for local use and tests |
| `tests/stand-in/` | The stand-in for Sarvam, and how to make it answer or fail |
| `books/`, `work/` | Real books. Git ignores `work/` |
| `recordings/` | What Ajji says in every book, in `wording.json`, and your approvals of it |

### Making episodes

Paid steps need `SARVAM_API_KEY` in `.env`: see `.env.example`.

1. Write `books/<book>/settings.json`. `node pipeline read <book>` shows an example when there is none. `ranges` says which images are which printed pages, and `skip` lists images to leave out.
2. Put the book in `work/<book>/source/`:
   - **Scan:** one PDF, or JPEG or PNG images with the image number in each name, such as `0046.jpg`.
   - **Text (UTF-8):** one `.txt` with a form feed between pages, or one `.txt` per page with the image number in its name. Empty lines part paragraphs, and `# ` starts a heading.
3. Run the steps:

```sh
node pipeline status [book]           # what is done, waiting for a person, out of date and next
node pipeline read <book>             # makes the page records; asks before spending on a scan
node pipeline check-pages <book>      # you check the page numbers at both ends of each range
node pipeline confirm-rights <book>   # you confirm the rights, and the text moves from work/ to books/
node pipeline map <book>              # lists people, places, events and possible moments, and says whether the book fits
node pipeline choose <book>           # opens the review page, where you choose the moments and approve the list
node pipeline plan <book> <n>           # scores the events, cuts them into acts and scenes, and opens the plan to shape and approve
node pipeline translate <book> <n>      # puts the plan's sentences and the reading pages into English
node pipeline prepare-spoken <book> <n> # writes instructions for Claude Code, which puts the sentences into spoken Kannada
node pipeline load-spoken <book> <n>    # checks what Claude wrote, and loads it
node pipeline prepare-draft <book> <n>  # writes instructions for Claude Code, which writes the script; --only 2.3 for one scene
node pipeline load-draft <book> <n>     # checks the script Claude wrote, and loads it; the same options
node pipeline score <book> <n>           # Prism checks every line against its passages, and every scene
node pipeline prepare-recheck <book> <n> # writes instructions for Claude Code, which compares the flagged lines with the page
node pipeline load-recheck <book> <n>    # checks what Claude said, and loads its fixes; then run score again
node pipeline settle <book> <n>          # opens the lines still flagged, and the dramatised ones, which you rewrite, cut or pass
node pipeline script <book> <n>         # opens the script, which you read, reword and approve one act at a time
node pipeline prepare-passages <book> <n> # writes instructions for Claude Code, which compares every cited sentence with its printed page
node pipeline load-passages <book> <n>    # checks what Claude found, and loads it
node pipeline caption <book> <n>          # writes the English captions, and checks that they add nothing
node pipeline prepare-tags <book> <n>     # writes instructions for Claude Code, which suggests a few emotion tags
node pipeline load-tags <book> <n>        # checks the tags, and loads them
node pipeline second-review <book> <n>    # opens the passages, reading pages, captions and tags, which you approve
node pipeline record <book> <n>           # voices every line that has no clip yet, and joins them; --line <id> for one line again
node pipeline listen <book> <n>           # opens the recording: listen once, mark lines to record again, approve
node pipeline review                  # the same page, for every book
node pipeline publish <book> <n>        # puts the episode in the preview; --live for everybody
node pipeline put-back <book>           # lists the published versions; --version <number> plays an older one again; --live
node pipeline spend                     # adds up the pipeline, the preview and live, against ₹1,000
```

To show what all this changes, compare an approved episode with a plain version of the same story:

```sh
node pipeline compare <book> <n>        # run it again after each part: it does what comes next, and says what that is
```

What Ajji says in every book is made once:

```sh
node pipeline recordings                # opens her words, and later their sound, to approve
node pipeline voice-recordings          # voices what is approved and has no clip; --again thinking-2 for one again
node pipeline publish-recordings        # makes the preview use them; --live for everybody
```

- **Fit check:** a book fits if three moments each have 12 scenes up to them, not shared with another counted moment, and 2 after. A scene is an event, or a few in a row, told in at least 8 sentences. The numbers and reasons are in `pipeline/fit.js`.
- **Review time:** counted only while the script's page is in front, an act still needs approving, and you moved, scrolled or typed in the last two minutes.
- **Review page:** it runs only on your laptop, at the address the command prints, and saves into the book's files. An approval covers exactly what you saw, so changing anything cancels it.
- **Plan:** a scene whose place or action has no source sentence, or an act 4 with fewer than two scenes, must be put right. Jumps in time and unclear order can be put right or accepted.
- **Claude's work:** a `prepare-` command prints one line to give Claude Code. Claude writes `answer.txt`, and the `load-` command loads it only when all of it is right. A new pair of commands describes its work once: see `pipeline/claude-work.js`.
- **Script:** `episodes/<n>/script.json` holds every line by its permanent ID, `script-changes.json` who changed what, and `drafts/` everything Claude answered, unedited.
  - **Refused when loading, and stops approval:** letters of another script, a citation the plan doesn't have, a missing or misplaced question, moment or spoken note, a second dramatised line in an act, one in a scene with adult content, and asides over 22% of the scenes.
  - **Loaded, but waits until you reword or accept it:** four or more of the book's words in a row outside an introduced quote, gendered address, ಮಗು straight after a name, a book line that speaks as the woman ("I saw"), and Ajji mentioning her father.
  - **Only pointed out:** bookish words, asides in scenes with adult content, and Ajji's questions in a marked episode.
- **Checks:** `score` asks only about what has changed since it last ran: the changed lines, and the three after each, since those were checked with the lines before them. It never changes a line. The pass marks are in `shared/checks.js`.
  - **Flagged:** a book line under 0.8 as a whole or with a word under 0.3, and an aside or dramatised line under 0.8 for holding no book fact.
  - **Yours to decide:** every line still flagged after Claude's recheck, and every dramatised line. Passing one keeps your reason, and lasts until its words, type or passages change. A line you rewrite is checked again.
  - **Only pointed out:** a scene without a place or an action, an opening that doesn't contrast with the ending, and a scene where more than a third of the lines fail.
  - **Kept in `episodes/<n>/`:** `scores/` and `rechecks/` hold everything each run and each answer of Claude's said, and `passes.json` your reasons.
- **First review:** complete when every act is approved, every line has been checked as it now stands, and none waits for a decision. Then `status` shows `script` as done, and later steps that need it can start. An act can't be approved while a line in it waits. What you settled isn't asked again there, and passing a line doesn't cancel its act's approval.
- **Second review:** everything approved after the script is final. Its page says what is left, in the best order. Do the passages first, since a page that says something else sends lines back.
  - **Passages:** Claude only reports differences, and you decide on each. A book that came as text without pictures has nothing to compare with, so you confirm its text yourself.
  - **Correcting a page:** `page-corrections.json` keeps what it said before. If only the spelling changes, every approval and score stays. If the meaning changes, the lines that cite the sentence lose their score and approval, in every episode: run `translate` and `score`, then approve those lines again.
  - **Captions:** Prism is asked whether each adds something, or gets something wrong. Those it doubts, a book line's caption that says "I" or "we" outside quotes, and "only" for a word that mostly means "alone", are left out of the button that approves an act's captions, so you decide on each.
  - **Emotion tags:** at most one line in five, and only the four in `pipeline/tags.js`. v4 Pro reads any other tag aloud.
- **Recording:** starts only when both reviews are complete. Each line is one request to v4 Pro.
  - **Too long:** a line over 500 characters, tag included, stops the command before anything is paid for.
  - **v4 Flash:** used, without tags, only when Sarvam says that v4 Pro itself is not available. If Pro is only busy or down, the command stops, and `--flash` is your own choice. `recording.json` says which model voiced each line.
  - **Pauses:** 0.4 seconds after a line, 1 after a scene, and 10 after each of the two questions inside the episode. You can change any on the listening page, which costs nothing.
  - **Kept:** every clip in `work/<book>/clips/<n>/`, and every joined recording in `work/<book>/recordings/<n>/<run>/`, with a `recording.json` that lists its clips and the time of each line. Your approval is for exactly those two MP3s.
- **Publishing:** refused until everything is approved and up to date, and the command lists what is left. New files go up first, under new names, and the files that point to them are replaced last. So a run that stops halfway changes nothing for listeners: run it again.
  - **Needs:** the preview, or live, set up as under Deploying, and `npx wrangler login`. The command says what is missing.
  - **Older versions:** no file is ever deleted, and `books/<book>/published.json` lists every version. Keep that file in Git.
  - **Photos of the reading pages:** taken from the images or the PDF in `source/`. For a page without one, put `<image number>.jpg` or `.png` in `work/<book>/photos/`, then publish again. Everything in the file but the picture is left out, such as where it was taken.
  - **Private:** the book's sentences, spoken Kannada and life map go only into a file that no address leads to. So does the backup of each recording run's clips, as one `.tar`.
  - **Shared recordings:** until yours are published, the test ones stay, or listeners can't ask anything. `publish` says so.
- **Comparison:** `compare` writes `doc/harness-results.md`. It is refused until the episode's recording is approved.
  1. You choose the episode. The choice, its time and the harness version as it is then are kept in `episodes/<n>/comparison/`, before the plain version is asked for. A choice can't be taken back: another episode is added below it.
  2. Claude writes the plain version from the same sentences, with one simple prompt in one attempt. Use a new session of Claude Code. It is refused only when it has no Kannada or a line too long to voice, and then only its line breaks may change.
  3. Prism finds the claims in both, whatever the kind of line, and checks each against all of the episode's source sentences. The plain version is voiced. This is paid for, and counts towards the episode's ₹60.
  4. You decide on the claims that failed, mixed and without being told which version each came from. The counts come only when you have finished.
  5. You pick a clip of about a minute from each version. `compare` captions the plain one, uploads both clips and both recordings to the preview, or with `--live` to the live version, and links to them. It asks for the site's address once, or takes `--site`. No file of the app points to them.
  - **Yours:** everything outside the markers in the document. If a marker, or what is between two of them, was changed by hand, the command stops and changes nothing. `work/harness-results-last.md` is the document as the command last left it.
- **Word list:** `books/word-list.json` holds Ajji's everyday words, for all books. The script's page adds to it. It is built into the Worker, so the live answers use a new word only after the next deploy.
- **Running a step again** keeps your edits, choices and approvals. `--replace` starts them afresh, and keeps the old ones in `work/<book>/replaced/`.

- A paid step shows its estimate and waits for `yes`, or takes `--yes`. It stops before ₹60 for an episode or ₹700 in all. Every paid request is in `books/spending.jsonl`.
- If a step stops, run it again: it goes on from there without paying twice. Keep `work/<book>/raw/`, which is what makes that possible.
- To try the steps without spending, run `npm run stand-in` and follow what it prints. In any folder but this project, `publish` writes to `storage/preview/` or `storage/live/` in that folder, never to Cloudflare.

### Deploying

There is a preview version and a live version, each with its own database and files. Both are deployed from a laptop with the project owner's Cloudflare login:

```sh
npm run deploy:preview
npm run deploy:live
```

Until a version has a database, its command explains how to create one and stops.

`npm run test-books` puts the invented books on the preview, with the pauses of a real episode, to try a phone. `npm run test-books -- --remove` takes them off its shelf.

[docs/owner-guide.md](docs/owner-guide.md) lists what only the project owner can do: the phone checks, the real services and the first episodes.
