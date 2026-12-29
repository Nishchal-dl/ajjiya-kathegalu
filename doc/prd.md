# Ajjiya Kathegalu: product requirements

Ajjiya Kathegalu (ಅಜ್ಜಿಯ ಕಥೆಗಳು, "Grandmother's Stories") is a web app where a fictional Kannada-speaking grandmother, Ajji, tells the true life of a remarkable woman, one episode at a time. The stories come from real autobiographies, and every book fact links to the page it came from.

This document says what to build, using the words defined in the [glossary](../GLOSSARY.md). Points marked **Open** are not decided yet and must be settled before the build spec is written.

## Problem and audience

Many good life stories stay unread because they are old, long or written in literary Kannada. Summaries are quick but forgettable. Ajji keeps the drama, tells it the way people speak at home and sends the listener back to the real pages.

The app is for Kannada speakers who want to read more but rarely finish a book, or who prefer listening to reading. A second audience, hackathon judges, may not read Kannada and follows along through English captions.

## Scope

### In scope

- A shelf of three books, each supplied in Kannada, a listening screen, voice questions, saved progress and replies
- A pipeline that turns a book into finished, voiced episodes
- Reading pages in Kannada and English for every episode
- A results document that compares the harness with a plain model, outside the app

No titles are fixed. The project owner chooses each book and supplies it in Kannada, either written in Kannada or as a Kannada edition. Books named in tickets and prototypes are examples only. Each book has three or more episodes.

### Out of scope

Upload page for new books, phone calls, cloned or custom voices, languages other than Kannada, and full accounts or login.

## Rules that always hold

1. Ajji is the narrator. She never speaks as the woman whose life she tells.
2. Every claim about the book cites a page that supports it. A claim without support is not published.
3. Ajji's asides and any dramatised detail are always marked as such.
4. If the book doesn't say, Ajji says so.
5. The app states plainly that Ajji is an AI character.
6. A person approves the episode list and every Kannada script before it is voiced.

## The listener's experience

### 1. Pick

- The shelf shows the three women, each with a one-line hook.
- A translated book says "Kannada translation by" and the translator's name, with the original language, and says if the edition is shortened.
- A book with adult content shows a **content note**: one short line naming the subjects of all its marked episodes, such as "sexual violence". See [Adult content](#adult-content).
- Any published episode can be opened, in any order.
- One written sentence says that Ajji is an AI character and that the stories are true and come from real books.

The first time a listener picks a book, one screen comes before the story:

- Ajji says aloud who she is, that she is an AI character, and asks what to call them. The same written sentence as on the shelf is there too.
- The listener taps the mic and says their name. This is when the phone first asks to allow the microphone.
- She shows the name in Kannada and says it back. They confirm it or say it again. After two wrong tries she settles for "ಮಗು" (child) and the story can start.
- "No name, start the story" is always there. She then calls them "ಮಗು", and the phone asks for the microphone at their first question or reply. The story, or the wait after Ajji's question, pauses while it asks.
- If the name request fails, she says she couldn't hear and offers one retry. If that fails too, she settles for "ಮಗು" and the story can start.
- If the microphone is refused, a short message says how to allow it, with a button to start the story.
- A new listener who opens an episode's address directly gets this screen first, then that episode. If the episode is marked, its content note is shown here too, because they didn't see the shelf.
- The name is asked for once and can't be added or changed later. It belongs to the listener's private code, so only a new listener is asked.

### 2. Listen

- Before a marked episode, the screen with the play button shows its content note and a "choose another episode" link to the shelf. There is no age check and no extra tap to agree.
- Ajji greets the listener by name, if they gave one, and tells an episode of about 20 minutes.
- The Kannada text scrolls with the audio, one whole line at a time. The current line stays in the middle; the lines before and after it are faded.
- The next line is hidden when it is the moment or one of Ajji's questions.
- An English caption sits under the current line. Captions start on, one tap turns them off, and the choice is remembered.
- The top of the screen shows the act's name, the minutes left and a bar for each act.
- Scrolling up makes earlier lines clear without stopping her, and one tap returns to the current line.
- Tapping a line already heard replays from there. There is no skipping ahead.
- She keeps talking when the phone is locked. The lock screen offers play, pause and previous line.
- If the connection drops and the shelf, an episode or its audio won't load, one screen says "The connection dropped", with a "try again" button that reloads the page. The listener returns to the start of the last saved scene. Nothing more is done for weak connections in v1: see [What happens on a weak connection](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/32).

### 3. Check

- Book facts carry a page tag. Tapping it pauses her and shows the source passage in the book's Kannada and in English. Closing it restarts that line.
- For a translated book, the passage names the translator and original language, and says if the edition is shortened. It also shows the **edition note**, if there is one.
- Ajji's own words look different from the book's story.

### 4. Interrupt

- The listener taps the mic and asks a question by voice.
- Ajji finishes her line, answers in a few sentences using only the book, says a bridging line and goes on with the next line. If she is between lines, she stops there.
- A second tap while she finishes her line cancels the question. While listening, the listener can go back to the story without sending anything.
- She returns to the story by herself. Another question can be asked while she answers, and she remembers the one before it until the story resumes.
- Book facts in an answer carry a page tag, and every line has an English caption.
- If the book doesn't say, the answer comes later in the story, or the question is off topic, she says so and goes on.
- If the listener asks for graphic detail, she confirms in plain words what the book says happened and gives no more.
- If the microphone is refused, the screen says how to allow it. If a request fails, she says she couldn't hear and offers one retry. Either way the story can carry on.
- Pausing is different: she stops at once and later restarts that line.

### 5. Reply

- Ajji asks the listener three questions: at the end of the first act, just before the moment, and after the last scene.
- The listener can reply by voice, and she reacts briefly. If they don't, the episode moves on.
- A reaction is one or two asides about what the listener said. It holds no book facts, never says whether a guess about the moment is right, and never mentions Ajji's own past or family. In a test the model invented memories for her and the aside check passed some of them, so check this before launch.
- If the reply is really a question, she answers it as one. If the reaction fails its check, a recorded general one plays.
- If a listener says that they want to die or to hurt themselves, here or when they ask a question, a gentle recorded line plays and the screen shows the free Tele-MANAS helpline, 14416, for the rest of the episode.
- The screen turns maroon, which always means it is the listener's turn to speak.
- She waits 10 seconds, or 20 after the closing question, with no visible countdown. A "carry on" button skips the wait.

### 6. Read

- After the teaser, each episode hands over its reading pages: two or three real pages from the book, in one unbroken stretch that includes the moment's page.
- They open in Kannada. The EN button switches to English, and one tap shows a photo of the printed page, if there is one.
- A label on each page says whether the words are the woman's own or a translation, and whose, beside the book's name, edition and printed page number. Ajji's drawing and her indigo colour stay off these pages.
- Sentences the episode used as passages have a light underline, with no tap action.
- In a marked episode, the content note appears once above the pages. The book's words are never cut or blurred.
- The pages open only after the episode is finished. After that they stay available from the episode on the shelf.
- The last screen has one main button to read these pages, the next episode's name below it, and a small "listen again". After a farewell, the shelf replaces the next episode.
- After an episode marked for suicide or self-harm, the last screen also shows the Tele-MANAS helpline, 14416.

### 7. Return

- Ajji teases the next episode without giving away its moment. A book's last episode has a farewell instead.
- Before a later episode she may mention one thing the listener said in reply to her.
- The same browser remembers the listener once they give a name or start an episode.
- A private link does the same on any device. It opens the last book they listened to, at the start of the scene they had reached, with a play button. No email or password is needed.
- The shelf has a copy icon for the link, with a label only for screen readers. The private code stays in the page address until they move to another screen.
- Whoever opens the link is treated as that listener, even if the browser remembered someone else, and the latest place reached counts. A link that matches nobody opens the shelf, with no message.

## Episodes

An episode is built around one moment, the point where something in the woman shifts. It is not a chapter.

Every episode is the woman's true story, told from the book. Ajji's own life is an occasional touch: at most about 20% of an episode, and none where it doesn't help.

### Structure

An episode aims for about 20 minutes, in this order: general opening, four acts, closing question, optional reply and reaction, teaser or farewell, reading pages. It also stores its moment and page, how the woman is before and after, the big question that keeps the listener wondering, and optionally what it touches in Ajji's life.

| Act | Job | Ends with |
| --- | --- | --- |
| 1 | What she wants | A question to the listener |
| 2 | It gets harder | A hook |
| 3 | Builds to the moment | A question just before the moment, then the moment |
| 4 | What the moment changed | The closing question |

- **Act:** about 5 minutes and four scenes of 10–12 lines. An episode has about 185 lines, or 10,400 Kannada characters. These are targets, not quotas: act 4 can have as few as two scenes. If the book hasn't enough for two, the review page suggests another moment.
- **Scene:** a place and an action supported by the book, told in the present tense. Scenes join with "but" or "so".
- **What gets in:** every scene bears on the episode's big question, or sets up one that does. Act 4 uses only events that show what the moment changed. They can come from much later in the book.
- **Order:** the story opens with the opposite of its ending, as late as it can while still making sense. Events are told in the order they happened, even where the book mentions them in another order, and are never moved in time. The general opening may hint at what is ahead. If the book doesn't say when something happened, Ajji avoids words that claim an order, such as "after that".
- **Wording:** Ajji says everything the way someone would at home, however literary the book's Kannada is.
- **On its own:** the general opening makes sense to someone who skipped the episode before. It mentions what happened there only briefly.
- **Where the book stops:** Ajji stops there too, and the last episode's farewell says so aloud. She adds nothing from outside the book, however well known.
- **Translated books:** the first episode's general opening says once, aloud, that the book is a translation, who made it and from which language, and whether it is shortened.
- **Line:** one spoken sentence of exactly one type, with an English caption, its passages and an optional delivery note. Parts outside the scenes follow the same rules.
- **Passage:** the printed page, the scan page, the book's exact Kannada words, and an English translation.

| Line type | Needs a passage | Limits | Marking |
| --- | --- | --- | --- |
| Book | Always, for the whole line | Quotes are introduced as quotes | Page tag |
| Dramatised | No, and it adds no book fact | One per act; sense or setting only, never events, people, dates, causes, speech, thoughts or feelings | Spoken ("I imagine…") and visual |
| Aside | No, and it adds no book fact or history | All asides in the scenes together stay within about 20% | Visual |

If a line's type is unclear, it is a book line. History that isn't in the book is left out.

Everything is recorded once for everyone except the reaction and an optional **personal opening**, which uses the listener's name or an earlier reply and holds no book facts. It is prepared as soon as she hears their name, while they confirm it, or when they finish an episode. It is skipped if it isn't ready. It plays only the first time an episode is started.

The earlier reply is chosen like this:

- It comes from the last episode they finished in the same book: the reply to the closing question first, then the one at the end of act 1. A guess about the moment is never used.
- Prism skips a reply that is empty, painful or private. Each reply is mentioned at most once.
- The greeting is a fixed line with the listener's name, not written live. After it, Ajji mentions the reply in one or two asides, in her own words. She never mentions her own past or family. Prism checks that these asides add nothing the listener didn't say and hold no book facts.
- If no reply is suitable, or the check fails, she uses only the fixed greeting.

The full decision is in [What Ajji remembers about a listener](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/15).

The full decisions are in [How an episode is structured](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/9), [Does the harness make a good episode?](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/11) and, for what gets in and its order, [Does a full 20-minute episode hold a listener?](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/30).

### Adult content

An episode is marked if it includes sexual content or exploitation, sexual or domestic violence, suicide or self-harm, or graphic violence or death. Child marriage, ordinary deaths, caste insults and poverty don't count on their own. The program suggests, and a person decides when choosing moments. A book is marked if any of its episodes is.

- **What Ajji tells:** plainly that it happened, how it affected the woman and what she did next. She never gives the physical details or the method of a suicide.
- **Nothing essential left out:** if the moment depends on it, she tells it. If a moment only works with graphic detail, a person chooses another.
- **Those scenes** have no dramatised lines or jokes.
- **Content note:** names the subject and never gives away the moment. For suicide or self-harm it also shows the free Tele-MANAS helpline, 14416.
- **Said aloud:** in the general opening of a marked episode, Ajji says in one sentence that this part is heavy. A teaser for a marked episode is just as general.
- **Ajji's questions:** she never asks the listener to guess at suffering or to share a similar experience. She asks about the woman's choice or courage instead.

The full decision is in [What the later books need](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/33).

### Ajji

- **Character:** warm, stubborn and funny, and she argues back.
- **Her life (fiction):** Kaveri, 72, from Nanjangud and living in Mysuru. A retired government high school teacher with a BA and MA, who studied Kannada and English. Her father is never mentioned.
- **Her arc (fiction, optional):** she thinks her own life isn't worth writing down. A book can weaken one of her excuses until she writes a page about herself. The pattern is the same for any book, and an episode works without it.

- **Her voice:** Suchitra (`suchitra_kn_narration`) at pace 0.85 and natural pitch, chosen by ear. Episodes use Bulbul v4 Pro, which takes emotion tags. Anything voiced live uses v4 Flash, which doesn't, so tags are removed first. If Pro is unavailable, episodes use Flash too. Chaitra (`chaitra_kn_narration`) on Flash is the backup if Suchitra can't be used.

The full profile is in [Who Ajji is](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/8), and the voice decision in [Pick Ajji's voice](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/6).

## The book pipeline

One pipeline loads every book. A second book must work without code changes. The episode shape is fixed, so a book that can't fill it is not used: see [What the later books need](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/33).

| Step | What it does | Tool |
| --- | --- | --- |
| 1. Read | Turns the scan into text, or loads text that already exists, keeping printed and image page numbers | Sarvam Vision, program |
| 2. Map | Builds a life map: people, places, timeline and candidate moments, with page references. Then a **fit check** counts the moments with enough scenes around them for four acts. With fewer than three, the review page says the book doesn't fit, and the owner chooses another | Sarvam 105B, program |
| 3. Choose | Lists events and suggests moments and content notes. **A person chooses the moments, decides the content notes and approves the episode list** | Sarvam 105B |
| 4. Plan | Scores every event in the book for how much it bears on the big question, and cuts the ones that do into acts and scenes, in the order they happened. It points out where the book jumps in time and where an event's order is unclear. **A person adds, removes and orders scenes, then approves the plan** | Program, Sarvam 105B |
| 5. Draft | Writes each scene once in spoken Kannada, straight from the approved plan and its source sentences | Claude |
| 6. Score | Runs the checks below | Sarvam Prism, program, a person |
| 7. Recheck | Compares each flagged line with the page and fixes only real errors. **A person then decides on every line still flagged** | Claude |
| 8. Record | Voices each approved script once, line by line, and joins the audio. **A person listens once** | Bulbul |
| 9. Publish | Sends approved episodes and their audio to the live app | Program |

Steps 5–7 are the **Storyworthy harness**, based on ideas from Matthew Dicks' *Storyworthy*.

| Check | Question | Checked by | If it fails |
| --- | --- | --- | --- |
| One moment | Does the episode build to one clear change? | Program: the moment's page is cited. A person judges the rest | Redraft |
| Opposite start | Does the opening contrast with the ending? | Prism | Rewrite the opening |
| Stakes | Does the listener know what could be lost? | A person | Add the risk early |
| Scene | Does each scene have a place and an action? | Prism | Rewrite that scene |
| Order | Are events told in the order they happened? | A person, when approving the plan | Reorder the scenes |
| Links | Are scenes joined by "but" or "so", not "and then"? | A person | Rewrite the joins |
| True to the page | Does the cited passage support this claim? | Prism, twice: the whole line, then word by word | Claude rechecks the line, then a person decides |
| Not copied | Is the line in Ajji's words, not the book's? | Program | Reword the line, unless it is a quote |
| Clear labels | Are Ajji's asides and dramatised details marked? | Prism, and a person for every dramatised line | Add the label |
| Adult content | Does the episode keep to the limits under [Adult content](#adult-content)? | A person | Rewrite the line, or choose another moment |

- The pass mark is 0.8. For the word-by-word check it is 0.3 for the weakest word. That number was chosen after seeing one small test, so check it again on the first full episode.
- "True to the page" gives Prism the lines just before the claim, and never assumes the claim is about the woman herself. Otherwise it fails many true lines.
- A line is flagged if either "true to the page" check fails, and it is never rewritten automatically. The checks flag many true lines in natural spoken Kannada, so automatic rewriting would push the script back towards the book's language.
- The review page shows each flagged line beside its passage, with the doubtful word highlighted. A person can pass it after checking the page. They still read every book line, because a check can miss a false one.
- The program flags a line that repeats a long run of the book's own words. Without this, "true to the page" rewards copying.
- Emotion tags are added after a script passes, on at most one line in five. A person reviews each one.
- A person reads the whole script for wording, because the checks miss clumsy or wrong Kannada. They reword anything that sounds translated or bookish, asking "would someone at home say this?" An everyday English word can be the homely one: "ನರ್ಸ್", not "ದಾದಿ"; "ಮ್ಯಾಥ್ಸ್" (Maths), not "ಲೆಕ್ಕ"; "ಸೈನ್ಸ್" (science), not "ವಿಜ್ಞಾನ". "ಮಗು" never comes straight after a name.
- **Word list:** those corrections go into one list for all books, which Claude is given each time it writes. The live answers use it too.
- **Good enough to voice** means no false line is left, no scene needs rewriting from scratch, and the person rewords at most 1 line in 10. Reading and fixing a script should take them at most 45 minutes. The first full episode records the real numbers, and if it misses them this decision is looked at again.
- Every draft and score is kept, so the results document can show how an episode improved. The app shows no scores.

The full decision is in [How a script gets good enough to voice](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/35).

### Running it

- **Commands:** one per step, run on a laptop. Any step can be rerun alone, and none starts if an earlier approval is missing.
- **Claude's steps:** Claude writes and rechecks scripts, and prepares the spoken source sentences, in Claude Code on the laptop, not through an Anthropic key. One command prepares the material for a scene, Claude writes the script file, and the next command loads and checks it.
- **Review page:** a person chooses moments, checks plans and approves scripts on a page that runs only on the laptop. Scripts are read one act at a time. Captions, emotion tags and passage checks come in a second pass, and nothing is voiced until both are approved.
- **Books:** the project owner supplies each book's file. It is always in Kannada. Its settings say whether it was written in Kannada or translated, by whom and from which language, whether the edition is shortened, and whether it is a scan or text. No step assumes a particular book or fetches text from the web.
- **Translations:** the supplied Kannada edition is the only source, so "true to the page" means true to that edition. The pipeline never compares it with the original. If the owner learns of a difference, they cut the lines that rely on it or keep them with an edition note. Ajji never quietly corrects the book.
- **Rights:** the owner confirms once per book that its text and page photos may be published. A translated edition needs this for the translation as well as the original. Until then publishing is refused and its text stays out of the public repo.
- **Page numbers:** each book's settings list which images match which printed pages, and which pages to skip.
- **Passages:** Claude compares each cited passage with its page image, and a person confirms any correction.
- **Edits:** a rerun never overwrites a person's edit or approval unless told to. Changing a line cancels its approval and marks its score, caption, tag and recording out of date.
- **Failures:** a service error is retried three times, and a rerun continues without paying twice. A line still flagged after Claude's recheck is rewritten, cut, or passed by a person with a reason.
- **Publishing:** only approved, up-to-date episodes go live. Audio is uploaded first and the book file replaced last, so text and audio always match.

The full decision is in [How the pipeline runs](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/12).

### Reading pages

The Kannada view is the book's own text. The English view is a machine translation.

- **Choosing:** the program suggests a stretch that starts and ends on a full sentence. A person accepts or moves it when checking the plan, and can avoid the most graphic part as long as the moment's page stays in.
- **English:** the machine translation already made for the episode's source sentences.
- **Approval:** a person checks the typed Kannada against the page photo in the second review, and an episode can't be published without it. Nobody checks the English.
- **Labels:** "Her own words" for a book written in Kannada, or "Kannada translation by" and the translator's name. The English says "Translated from Kannada by machine".

The full decision is in [How reading pages work](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/16).

### Material for live answers

- Every episode also publishes all the source sentences its plan uses, not only the passages its script cites, with machine-made English translations. A person has not checked these, and the passage says so.
- Claude puts each of these sentences into spoken Kannada, for Ajji to answer from. A person doesn't have to read them all. They are never shown to the listener.
- **Shared recordings** are written, approved and voiced once for every book, with three or four versions of each: thinking, not in the book, coming later, off topic, couldn't hear, not sure, "I won't go into that", "I am an AI character", and general reactions. The words of the name screen are shared recordings too, in one version each: her introduction and "ಮಗು it is". There are about eight bridging lines, and the same one never plays twice in a row.

### Recording

- Each line is recorded on its own and its clip is kept, so one line can be redone alone.
- The pipeline trims silence, evens out the volume and adds pauses: about 0.4 seconds between lines and 1 second between scenes, adjustable on any line.
- After each question inside the episode it adds 10 seconds of silence, so the story can carry on by itself when the phone is locked. **Open:** test this on real phones.
- It joins the clips into two files per episode: general opening to closing question, and teaser or farewell. Each has a list of line start and end times, which the text, captions and stopping points follow.
- The personal opening is also recorded line by line, but saved as separate clips played in order.

The full decision is in [How audio is split and followed by the text](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/10).

## Live answers

1. **Hear:** Saaras turns the question into text. A short recorded "wait, child" covers the wait.
2. **Sort:** Prism decides what the question is about, and whether the book's sentences answer it before or after the listener's place in the story.
3. **Respond:** if the book doesn't answer it, a shared recording plays. Otherwise Sarvam's conversational 105B model writes three short answers at once, each of two to four book lines, with no asides.
4. **Check:** Prism checks that each book line is supported, that the lines answer the question, and that none gives graphic detail. The program also counts copied runs and bookish words. It keeps the best of the three answers and drops any line that failed. If none are left, she says she isn't sure enough to say, or, if the listener only wanted graphic detail, that she won't go into it.
5. **Speak:** Bulbul voices the lines that passed, and a bridging line leads back to the story.

- **What she answers from:** the spoken version of this episode's source sentences and the book's life map, up to the listener's place. Her lines are checked against the book's own words, which are also what a page tag shows. The writer is never given anything later, so it can't give it away.
- **Homely wording:** the model is given homely examples and the word list. Her character comes through in the shared recordings and bridging lines, because her own remarks in live answers sometimes made no sense.
- **Questions about Ajji** are answered from her profile and checked against it. These are the only live answers made of asides.
- **Waiting:** after 10 seconds she apologises and goes on.

The full decisions are in [How asking Ajji a question works](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/14) and [How Ajji's live answers sound spoken, not bookish](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/41).

## Showing that it works

One English document in the repo, `doc/harness-results.md`, compares the harness version of an episode with a plain version. It is also the source for presentations. Nothing about it appears in the app.

- **Episode:** the project owner picks any approved episode of any book before its plain version is made, and keeps that choice whatever the result. If more than one comparison is run, the document lists them all.
- **Plain version:** also written by Claude, with the same source sentences, voice, pace and requested length, but one simple prompt and one attempt. It has no plan, checks, fixes, emotion tags or human edits, and is used at whatever length it comes out. It may contain unsupported claims, so it is always labelled as the plain version and never appears in the app.
- **Command:** `pipeline compare <book> <episode>` makes the plain version, does the counts and writes the numbers and tables. A person writes the explanation, and a rerun never overwrites it.
- **Recordings:** the document links to both full versions, and to a matching pair of clips of about a minute each, which the owner picks. Their Kannada text and English captions are printed in the document.

Supported claims are counted again for both finished scripts, in the same way and apart from the pipeline's own scores:

1. Prism marks every line that says something about the woman, her life or her times. Each is a claim, whatever its line type.
2. Prism checks each claim against all of the episode's source sentences, with the pass mark of 0.8.
3. A person checks every claim that failed, without being told which version it came from.
4. The document gives both counts: by Prism, and after a person checked.

It also shows:

- That Claude wrote both scripts, and what Sarvam did: reading pages, planning, checking and the voice.
- How many lines were flagged in the first draft, how many of those Claude fixed, and how many a person changed.
- Three real lines before and after a fix, each with its passage and what was wrong. If there are fewer than three, it shows those there are.
- Every check, and whether Prism, the program or a person judged it.
- Each version's length, and that a person edited the harness version but not the plain one.
- That one episode is an example, not proof. If the plain version does as well or better on a count, the document says so.

It gives no overall quality score and no raw decimals. It links to the drafts and scores in the repo.

The document also has two parts that people fill in by hand. `pipeline compare` leaves blanks for them, a rerun never overwrites them, and only real results are added.

**The owner's comparison.** For now the project owner is the only listener. They hear the plain version in full, then the harness version, and answer the same five questions for each:

1. At what times did your attention drift?
2. Which moment stayed with you?
3. Which lines sounded translated or unnatural?
4. Did anything sound untrue to the book?
5. Would you play the next episode?

They then say which version they prefer, and why. This is not a blind test: the owner approved and edited the harness script. The document says so and gives the preference as an opinion, not evidence. It also says that no next-day recall check or fact check was run. Those wait until other people listen.

**Trying the app.** Three people other than the owner each open the preview on their own phone, listen to one episode and ask Ajji one question. The document gives, without names, how many took part and for each: the phone and browser, whether they finished, whether they needed help, whether their question got an answer, and where they got stuck. This is kept apart from the comparison.

The full decisions are in [How harness scores and the side-by-side appear](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/17) and [What the listening tests need](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/34).

## Technical shape

- **Stack:** JavaScript on Cloudflare: Workers, D1 and R2. The app is one page built with Preact and Vite, with types written in comments and checked automatically. The review page uses the same tools.
- **Playback logic:** what happens next (finish the line, listen, answer, carry on) lives in its own module with no screen code, so it can be tested alone.
- **Made ahead:** the pipeline runs on a laptop. Episode playback uses saved files and makes no live Sarvam calls. The personal opening is voiced beforehand and saved.
- **Live:** only the listener's name, questions, replies and the personal opening call Sarvam: Saaras (speech to text), Prism (sorting and checking), Sarvam 105B's conversational model (answers, reactions and openings), Bulbul (voice). These are ordinary requests, not WebSockets.
- **Audio:** mono MP3 at a constant 64 kbps, about 10 MB per episode, sent from R2 through the Worker. Line clips stay as WAV until they are joined.
- **API key:** a Worker secret when deployed and a git-ignored `.env` file locally. It never reaches the browser or the repo.
- **Limits:** there is no limit per listener or per day. The Sarvam credits are the only cap. When they run out, the mic dims with a short note, and episodes still play.
- **Budget:** ₹1,000 of Sarvam credit for the whole project. Whole books are not translated, and scripts are final before they are voiced. The pipeline stops at ₹60 per episode and ₹700 overall, and ₹200 is kept for live use and testing. Every paid command shows its estimate first. An episode is estimated at ₹15–30: about ₹11 for the voice (₹1 per 1,000 characters), about ₹2 for checking, a little for planning and captions, and up to ₹14 for reading scanned pages. Claude's writing uses no Sarvam credit, but it does use the project owner's Claude plan.

### Repo layout

One package. The pipeline and the live answers share the same Prism checks and prices.

| Folder | Holds |
| --- | --- |
| `app/` | Screens and playback |
| `worker/` | Live requests |
| `pipeline/` | Commands and the review page |
| `shared/` | Book file format, Sarvam client, Prism checks, prices |
| `books/<book>/` | `settings.json`, `pages/`, `life-map.json`, `episodes.json` (chosen moments) |
| `books/<book>/episodes/<n>/` | `plan.json`, `script.json`, `reading-pages.json`, `approvals.json`, `drafts/`, `scores/` |
| `books/word-list.json` | Homely words to use in place of bookish ones, for every book |
| `books/spending.jsonl` | Every paid pipeline call |
| `recordings/` | Scripts of the shared recordings |
| `work/<book>/` (ignored by git) | Scan, page images, raw Sarvam responses, WAV clips |

The repo is public. Until a book's rights are confirmed, everything except its settings stays in `work/`. `pipeline confirm-rights <book>` then moves it to `books/`.

### Addresses and requests

| Address | Shows |
| --- | --- |
| `/` | Shelf |
| `/<book>/<episode>` | Listening screen |
| `/<book>/<episode>/pages` | Reading pages, once the episode is finished |
| `/l/<code>` | Private link: the last book, at the scene reached, with a play button |

| Request | Does |
| --- | --- |
| `GET /api/books`, `GET /api/books/<book>` | Shelf and book file |
| `GET /files/...` | Episode files, audio and page photos, including jumps within audio. It can't reach answer files, clip backups or personal openings |
| `POST /api/name` | Takes the recording; returns only the name, in Kannada, and Ajji's voice saying it back. Saves nothing |
| `GET /api/me`, `PUT /api/me` | Name, places and private link; saves a confirmed name, once |
| `PUT /api/progress` | Saves the place, or that the episode is finished |
| `GET /api/opening/<book>/<episode>` | Personal opening, if ready |
| `POST /api/question` | Takes the recording, the place and the previous exchange; returns the lines, captions, passages and voice together |
| `POST /api/reply` | The same, but saves the words and returns a reaction |

- **Listener:** one long random code is both the listener's ID and the private link. The Worker keeps it in a cookie, because Safari deletes data saved by page scripts after 7 days without a visit. The code is never logged or passed to other sites.
- **Another question:** the browser holds the previous question and answer; the server stores neither.
- **Place:** saved at each new scene, on pause and when the page is hidden. Scenes and lines have permanent random IDs. If a saved scene no longer exists, the listener restarts at the beginning of that act, or of the episode if the act is gone too.
- **Personal opening:** prepared in the background once a name is heard or an episode is finished. If the listener says the name was wrong, it is thrown away. Cloudflare allows 30 seconds for this.

### Stored data

A published book is a small book file plus two files per episode, so a phone never downloads later episodes and the Worker reads only what a question needs.

| File | Read by | Contents |
| --- | --- | --- |
| Book file | App, Worker | Book details and edition, episode names and content notes, links to the current episode files |
| Episode file | App | Acts, scenes and their lines (type, Kannada, caption, passages), Ajji's questions, content note, edition notes, teaser or farewell, audio links, line times, reading pages with their Kannada and English text and photo links |
| Answer file | Worker only | The episode's source sentences with their spoken versions and translations, and the life map |

| R2 path | Holds |
| --- | --- |
| `live/` | List of books, each book file, list of shared recordings. Replaced last |
| `public/<book>/<episode>/` | Episode file, two joined MP3s, photos of the reading pages |
| `public/recordings/`, `public/compare/` | Shared recordings, and the recordings linked from the results document |
| `private/<book>/<episode>/` | Answer file |
| `openings/<random id>/` | Personal opening clips |
| `backup/<book>/<episode>/` | One archive of all line clips per recording run |

Only files in `live/` are ever replaced. Everything else gets a new name each time and old versions are kept, so republishing doesn't cut off someone listening. Uploads use the owner's Cloudflare login, and a listener's code never appears in a file name.

| D1 table | One row per | Contents |
| --- | --- | --- |
| `listeners` | Listener | Code, name, date created |
| `progress` | Listener, book, episode | Current scene, furthest line heard, finished, opening played, last heard |
| `replies` | Listener, book, episode, Ajji's question | The exact transcribed words, date, whether already mentioned |
| `openings` | Listener, book, episode | Ready or failed, lines, captions, clip names |
| `spending` | Day, service | Calls, failures, amount used, estimated rupees |

Listeners' voice recordings and questions are never stored. Sarvam must stay set to no retention, because by default it keeps data indefinitely.

A new reply to the same question replaces the old one. Otherwise, listener data is kept with no expiry and no way for a listener to delete it.

### Deploying

- One live version and one shared preview, each with its own D1 database and R2 bucket, deployed by a command from the laptop.
- Phones are tested on the preview, because the microphone needs a secure address. The preview is public and its questions spend real credits.
- `pipeline publish` goes to the preview unless given `--live`.
- GitHub runs the automatic tests on each pull request and holds no Cloudflare or Sarvam keys.

### Testing

- Automatic tests never call Sarvam. A stand-in returns saved responses and can fake failures such as empty credits and timeouts. Local development uses it too unless it is switched off.
- **Automatic:** playback logic, line timing, scene cutting, approvals, spending limits, the Worker with a local D1 and R2, and one full listen-and-ask run in a browser. They use two tiny invented Kannada books, one written in Kannada and one marked as a translation.
- **By hand:** a small paid check of the real services, and a phone checklist covering the locked screen, silent gaps, the switch to the teaser and iPhone recording.

### Logs and spending

- For each Sarvam call the Worker logs the service, time taken, result, amount used and estimated rupees, and adds them to the `spending` table. It never logs names, questions, replies or private codes, and Cloudflare's automatic request logs, which include addresses, are turned off.
- `pipeline spend` shows pipeline, live and preview spending together against ₹1,000, to compare with Sarvam's usage page.
- Sarvam answers with code 402 when credits are empty. Only that dims the mic.

The full decision is in [How the app is put together](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/18).

### Service limits to confirm

The first draft of this document noted these from Sarvam's documentation. Check them again before relying on them.

- [Speech input](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/overview.md): 30 seconds per request, so recording stops at 25. iPhone recording formats need testing.
- [Document parsing](https://docs.sarvam.ai/doc-ai/getting-started/overview.md): 20 pages per request.
- [Translation](https://docs.sarvam.ai/api/api-guides-tutorials/text-processing/overview.md): 2,000 characters per request with Sarvam Translate, 1,000 with Mayura.

## Design

Clean, minimal and traditional: a plain cotton-white page, a saree-border pattern and large Kannada text. The four main screens are in [Ajjiya Kathegalu app screens](https://claude.ai/artifact/RPs757Fee3rH7LF9msJ7Qw) (private to the project owner).

| Element | Choice | Use |
| --- | --- | --- |
| Background | Cotton white `#F6F7F4` | Every screen except Ajji's questions, the name screen and her own words |
| Main accent | Maroon `#7A1F2B` | Buttons, page tags, and the whole screen for Ajji's questions, the replies and the name screen |
| Text | Dark indigo `#1E2440` | Book story and headings |
| Ajji's own words | Indigo `#34406F` on `#E4E7EF` | Fills the screen during asides and dramatised lines, to keep them separate from the book |
| Story font | Tiro Kannada | Titles, story text, buttons |
| Small text font | Noto Sans Kannada | Labels and English captions |
| Pattern | Diamond border inspired by Kasuti embroidery | At most once per screen |
| Ajji | Simple flat drawing, two expressions | Same size and place while she tells the story, listens, thinks and answers |

- One main action per screen, with large touch targets.
- No gradients, shadows or decorative motion.
- Phones come first.

The full decisions are in [How the listening screen behaves](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/13) and, for the name screen, [How a first-time listener arrives](https://github.com/Nishchal-dl/ajjiya-kathegalu/issues/31).

## Books and rights

The project owner confirms the rights for each book before anything from it is published.

Indian copyright generally lasts for [the author's life plus 60 years](https://copyright.gov.in/Copyright_Act_1957/chapter_v.html), so older original texts are generally free to use in India. A Kannada translation has its own term, counted from its translator's death: modern translations, introductions and notes may still be protected. Other countries' terms differ, and this is not legal advice.

## Open

- Which Kannada books go on the shelf, and in what order

## Done when

- All three books are on the shelf with at least three episodes each, and every episode has its reading pages.
- Every published book claim opens a passage that supports it.
- A listener can finish an episode on a phone without help.
- A listener can interrupt Ajji, close the page, return by private link, and find that she remembers.
- The second and third books went through the pipeline without code changes. Any manual fixes are written down.
- The results document compares the harness and plain versions of one episode, and both can be played from it.
