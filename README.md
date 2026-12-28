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
| `worker/` | Live requests, the cut-offs that sort questions in `worker/sorting.js`, and the database tables in `worker/migrations/` |
| `pipeline/` | Making episodes. Its steps are listed in `pipeline/steps.js`, and the review page's screens in `pipeline/review/screens.js` |
| `shared/` | The published file formats and their one check, the Sarvam client, and Sarvam's prices and limits |
| `tests/invented-books/` | Made-up books for local use and tests |
| `tests/stand-in/` | The stand-in for Sarvam, and how to make it answer or fail |
| `books/`, `work/` | Real books. Git ignores `work/` |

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
node pipeline review                  # the same page, for every book
```

- **Fit check:** a book fits if three moments each have 12 scenes up to them, not shared with another counted moment, and 2 after. A scene is an event, or a few in a row, told in at least 8 sentences. The numbers and reasons are in `pipeline/fit.js`.
- **Review page:** it runs only on your laptop, at the address the command prints, and saves into the book's files. An approval covers exactly what you saw, so changing anything cancels it.
- **Plan:** a scene whose place or action has no source sentence, or an act 4 with fewer than two scenes, must be put right. Jumps in time and unclear order can be put right or accepted.
- **Claude's work:** a `prepare-` command prints one line to give Claude Code. Claude writes `answer.txt`, and the `load-` command loads it only when all of it is right. A new pair of commands describes its work once: see `pipeline/claude-work.js`.
- **Word list:** `books/word-list.json` holds Ajji's everyday words, for all books.
- **Running a step again** keeps your edits, choices and approvals. `--replace` starts them afresh, and keeps the old ones in `work/<book>/replaced/`.

- A paid step shows its estimate and waits for `yes`, or takes `--yes`. It stops before ₹60 for an episode or ₹700 in all. Every paid request is in `books/spending.jsonl`.
- If a step stops, run it again: it goes on from there without paying twice. Keep `work/<book>/raw/`, which is what makes that possible.
- To try the steps without spending, run `npm run stand-in` and follow what it prints.

### Deploying

There is a preview version and a live version, each with its own database and files. Both are deployed from a laptop with the project owner's Cloudflare login:

```sh
npm run deploy:preview
npm run deploy:live
```

Until a version has a database, its command explains how to create one and stops.
