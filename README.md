# ajjiya-kathegalu
A Kannada grandmother who tells you the true lives of remarkable women, one evening at a time. Built with Sarvam AI.

## Working on it

Needs Node 22.12 or later. Nothing here needs a key.

```sh
npm ci
npm run dev                       # the whole app with two invented books, at the address it prints
npm run seed                      # put the invented books in local storage again

npx playwright install chromium   # once, for the browser run
npm test                          # type check and every group of tests at the same time
npm run test:playback             # or one of: typecheck, test:worker, test:pipeline, test:browser
```

| Folder | Holds |
| --- | --- |
| `app/` | Screens and playback. All Kannada interface text is in `app/text.js` |
| `worker/` | Live requests, and the database tables in `worker/migrations/` |
| `pipeline/` | Making episodes |
| `shared/` | The published file formats and their one check |
| `tests/invented-books/` | Two made-up books for local use and tests |

### Deploying

There is a preview version and a live version, each with its own database and files. Both are deployed from a laptop with the project owner's Cloudflare login:

```sh
npm run deploy:preview
npm run deploy:live
```

Until a version has a database, its command explains how to create one and stops.
