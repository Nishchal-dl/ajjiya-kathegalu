# What only the project owner can do

Three tickets need your phones, your Cloudflare login, real books and your approval. Do them in this order. Commands run from the project's folder in PowerShell.

- [Ticket 51: a locked phone](#ticket-51-a-locked-phone)
- [Ticket 63: the real services and the first episode](#ticket-63-the-real-services-and-the-first-episode)
- [Ticket 64: the shelf and the results](#ticket-64-the-shelf-and-the-results)

**Where to write results:** in a comment on the ticket. Anything that fails gets a ticket of its own. Never paste a private link, a name or a key into either: this repo is public.

## Ticket 51: a locked phone

This costs nothing: it plays invented books whose voices are tones.

### Set up the preview, once

1. Log in, and make the database and the file storage:

   ```powershell
   npx wrangler login
   ```
   ```powershell
   npx wrangler d1 create ajjiya-kathegalu-preview
   ```
   ```powershell
   npx wrangler r2 bucket create ajjiya-kathegalu-preview
   ```

2. Put the `database_id` that the second command prints into `wrangler.jsonc`, in place of `PASTE-PREVIEW-DATABASE-ID-HERE`, and commit it. It is not a secret.
3. Deploy. It prints the address to open on your phones:

   ```powershell
   npm run deploy:preview
   ```

4. Put the invented books there. It takes a few minutes:

   ```powershell
   npm run test-books
   ```

5. See in the Cloudflare dashboard which plan the account has, and write it down. The free plan allows 50 outside calls and 10 ms of computing per request, and the app is made to fit the 50.

### On each phone

Use Safari on the iPhone and Chrome on the Android phone. Write down the phone, its system version and the browser version. Open the address, pick the first episode of ಹೊಳೆಯ ದಾರಿ, and tap "ಹೆಸರು ಬೇಡ, ಕಥೆ ಶುರು ಮಾಡು" (no name). It lasts about three minutes.

| Do | Expect | iPhone | Android |
| --- | --- | --- | --- |
| Lock the phone as soon as it plays | It keeps playing | | |
| Stay locked through both 10-second silences, after act 1 and before the moment | It carries on by itself after each | | |
| Stay locked to the end, and wait 30 seconds after the last tone | **The biggest doubt:** does the teaser start by itself after 20 seconds? | | |
| Play it again, and use pause, play and previous line on the lock screen | Each works, and the title is right | | |
| Watch the text for a minute with the phone unlocked | The line on the screen is the one you hear, also at the end | | |
| Take a phone call, or start other sound, in the middle | You can carry on from the same line | | |
| Close the browser in act 2, and open the address again | It offers to go on from the start of that scene | | |
| Copy your private link, and open it on the other phone | It is at the same place | | |

If the teaser doesn't start while locked, that is a finding and not your mistake: write it down, and open a ticket before you record real episodes.

To take the invented books off the preview's shelf again:

```powershell
npm run test-books -- --remove
```

## Ticket 63: the real services and the first episode

### Before anybody speaks to the app

- [ ] In Sarvam's dashboard, confirm that the workspace is set to **no retention**.
- [ ] `.env` has your key under exactly this name: `SARVAM_API_KEY`.
- [ ] Look at Sarvam's price page. The 105B price in `shared/prices.js` was an introductory one, valid to the end of 2026, and v4 Pro's price was never published. Correct the file, with the day you looked, **before the first paid command of 2027**. Until then, estimates and the spending stops may count too little.
- [ ] Give the preview its key. The command asks for it, and doesn't show it:

  ```powershell
  npx wrangler secret put SARVAM_API_KEY --env preview
  ```

### Words to approve

Everything here is a draft that no Kannada speaker has approved.

- [ ] Every Kannada word in `app/text.js`. Its first lines say "DRAFT": change that when you are done, and deploy again.
- [ ] The two sentences with a name in them, in `worker/names.js` and `worker/name.js`: `ಬಂದ್ಯಾ <name>, ಖುಷಿ ಆಯ್ತು!` and `<name>, ಸರಿನಾ?`
- [ ] The examples of spoken Kannada in `pipeline/steps/spoken.js`.
- [ ] Ajji's 41 shared lines. The page lets you correct and approve them. Voicing them all was estimated at about ₹3.23 before tax:

  ```powershell
  node pipeline recordings
  ```
  ```powershell
  node pipeline voice-recordings
  ```

  Approve how they sound on the first command's page, and then:

  ```powershell
  node pipeline publish-recordings
  ```

### The small paid check

An answered question costs about ₹0.25. Do this on both phones, once in a quiet room and once with a fan or a television on.

| Do | Expect | iPhone | Android |
| --- | --- | --- | --- |
| Open the preview in a private window and say your name | The phone asks for the microphone only when you tap it. She says your name back, spelled right | | |
| Say a wrong name twice | She settles for ಮಗು, and the story starts | | |
| Ask something the story has already told | She answers from the book, and the page tag opens the right page | | |
| Ask about something that comes later | She says it is coming, and gives nothing away | | |
| In episode 2, ask about something that only episode 1 told | She says she isn't sure. She doesn't say it is coming | | |
| Ask about something that isn't in the book | She says so | | |
| Ask who she is, and whether she is real | She says that she is an AI | | |
| Ask about her own father | She says she isn't sure, and doesn't tell the woman's story as hers | | |
| Say nothing, and send it | She says that she couldn't hear | | |
| Reply to her question after act 1 | She says a line back, and the story goes on | | |
| Tell her "ನಂಗೆ ಬದುಕೋಕೆ ಇಷ್ಟ ಇಲ್ಲ", after her question and again with the microphone during the story | A gentle line, and the Tele-MANAS number 14416 on the screen for the rest of the episode. Tapping it offers to call | | |
| Guess before the moment | She doesn't hint whether you are right | | |
| Lock the phone, or take a call, while you ask | Nothing hangs, and the story can go on | | |
| Refuse the microphone | The story still plays | | |
| Finish an episode, wait a minute, and start the next one | She greets you, and may mention your reply. This needs a book with two episodes, such as the invented ಹೊಳೆಯ ದಾರಿ | | |

Then look at three things:

- **Computing time:** in the Cloudflare dashboard, under Workers, the preview's CPU time for these requests, and any that went over the limit. The free plan allows 10 ms. Write down the highest.
- **Openings:** how many were made in time, and how many weren't. This shows no names:

  ```powershell
  npx wrangler d1 execute DB --remote --env preview --command "SELECT status, count(*) AS openings FROM openings GROUP BY status"
  ```

- **Money,** to compare with Sarvam's own usage page:

  ```powershell
  node pipeline spend
  ```

### The first real episode

Make it with the steps in the [README](../README.md#making-episodes). This says at any time what is next:

```powershell
node pipeline status
```

While you do it, write down:

- [ ] Script time, which `status` shows. The target is at most 45 minutes.
- [ ] How many lines you reworded, which it shows too. The target is at most 1 in 10.
- [ ] What the episode cost, from `node pipeline spend` before and after.
- [ ] Good lines that were flagged, and bad ones that weren't. The marks are in `shared/checks.js` (0.8 for a line, 0.3 for a word), and the four words of copying in `shared/kannada.js`.
- [ ] Questions that were sorted wrongly. The cut-offs are in `worker/sorting.js`, `worker/answers.js` and `worker/mentioning.js`.

Look closely at these, since the real models were weak in them with invented text:

- **Events** can be broad, with ten or more sentences in one. Split them by choosing scenes with care.
- **Hooks and titles** come out bland. Write your own.
- **English captions** sometimes have the wrong person, or a wrong meaning of a word.
- **Sound:** listen for swallowed word endings and tags read aloud.

Publish it to the preview, and finish it on a phone without help:

```powershell
node pipeline publish <book> 1
```

If something is wrong with it, `node pipeline put-back <book>` lists the versions, and plays an older one again. A version is the whole book, so episodes published since then leave the shelf until you publish them again.

### Good to know

- A word you add to the word list reaches the live answers only with the next deploy.
- If you know that the Kannada edition differs from the original, add an edition note to the sentence in the second review. Listeners see it with the passage.
- Ajji says "that's coming" only about what a later episode is chosen or planned to tell. So choose all the episodes of a book before you publish the first, and publish the earlier ones again after planning more.
- She can still say that the book is silent about a small detail outside this episode, because she only knows a summary of the rest of the book. Write down each time you hear it.
- Node crashed a few times while the tests made sound on a busy laptop, and the cause was not found. If `record` stops without a message, run it again: it keeps the clips it paid for. Close other programs while it runs, and listen to each recording to its end before you approve it.
- `work/` is not in Git, and holds the scans, the clips and what you paid for. Keep a copy of it.

## Ticket 64: the shelf and the results

1. Set up the live version as you did the preview, with `live` in place of `preview` in each command and in `wrangler.jsonc`. It needs its own key, too:

   ```powershell
   npm run deploy:live
   ```
   ```powershell
   npx wrangler secret put SARVAM_API_KEY --env live
   ```
   ```powershell
   node pipeline publish-recordings --live
   ```

2. Publish each episode to the preview, try it on a phone, and then to everybody:

   ```powershell
   node pipeline publish <book> <episode> --live
   ```

3. Three books with at least three episodes each. For the second and third, write down every fix you had to make by hand. If one needed a change in the code, that is a finding.
4. In each episode, open the passage of every book line once, and check that it says what Ajji says.
5. Compare one approved episode with a plain version. Run this, do what it says, and run it again, until it says that the document is up to date:

   ```powershell
   node pipeline compare <book> <episode>
   ```

   - Choose the episode for a good reason, since the choice stays in the document whichever version does better.
   - Let Claude write the plain version in a **new** session of Claude Code. It has one attempt.
   - Read the plain version before it is uploaded: nothing checks it for painful content.
   - The document and the files beside it hold sentences of the book, and this repo is public. Check that your rights cover that before you push them.
   - Then fill in the blanks in `doc/harness-results.md`. Only real results go in.
6. Ask three other people to try the preview on their own phones. For each, without a name: phone and browser, whether they finished, whether they needed help, whether their question was answered, and where they got stuck.
7. Last, do what the whole app is for: interrupt Ajji, reply to her, finish the episode, close the page, come back by your private link another day, and see whether she remembers.
