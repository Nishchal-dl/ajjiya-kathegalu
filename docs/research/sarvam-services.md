# What the Sarvam services can and can't do

Research for issue 4, checked on 25 December 2026 against Sarvam's public docs and the `sarvamai` npm package 1.1.25. No Sarvam model was run, so nothing here says how good the Kannada is. "Not documented" means the pages linked here don't say.

## Direct answers

| Question | Answer |
| --- | --- |
| Does Bulbul return word or sentence timing? | **No.** The response holds only a request ID and audio ([reference](https://docs.sarvam.ai/api-reference/text-to-speech/convert.md)). |
| Kannada voices | 11 Kannada personas on `bulbul:v4-flash`, four of them narration voices. The 37 `bulbul:v3` speakers also speak Kannada. |
| Bulbul characters per request | 2,500 on REST, 3,500 on HTTP stream ([overview](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/overview.md)). |
| Does Saaras accept iPhone Safari recordings? | **Yes on paper.** It lists MP4/M4A and AAC. Safari's own files are not mentioned, so test one. |
| Sarvam 105B | 128K-token context, JSON Schema output, ₹10 in and ₹25 out per million tokens. That price is introductory **through the end of 2026**. |
| Prism | Send evidence as `state` and typed `questions`. A yes/no answer is the probability of yes. 32,768 tokens per question, ₹4 per million input tokens. |
| Document parsing | Supports Bengali. Returns Markdown, HTML or JSON. Page numbers are kept in the JSON results. |
| Bengali to Kannada | One request, in Sarvam Translate. Whether the model goes through English inside is not documented. |
| Pay-as-you-go rate limits | 60 requests a minute for 105B and Translate, 120 for Prism, 150 for voice and speech to text. |
| JavaScript SDK on Cloudflare Workers | Listed as supported in its README. Needs Node.js compatibility and an explicit key. |
| 13 episodes, voice and translation only | **₹208** with Bulbul v4 Flash or **₹253.50** with v3, before GST. |

Two findings need a decision soon:

1. **Sarvam keeps Model API data indefinitely by default.** An Owner must set a retention period. "No retention" is available for Model APIs, and a change is not retroactive ([data retention](https://docs.sarvam.ai/api/platform/data-retention.md)). Set it before any listener speaks to the app.
2. **The 105B price may change on 1 January 2027.** The later price is not documented ([pricing](https://docs.sarvam.ai/api/getting-started/pricing.md)).

## Contradictions with the PRD

| PRD says | Docs say |
| --- | --- |
| "Listeners' voice recordings are never stored", and "forget me" deletes everything | Sarvam retains workspace data indefinitely until a retention period is set ([source](https://docs.sarvam.ai/api/platform/data-retention.md)). The promise fails without that setting. |
| Text scrolls with the audio and the current part is highlighted | Not a direct conflict, but Bulbul gives no timing. The pipeline must create it. See [Getting timing](#getting-timing). |
| Starting pass mark of 0.8 for every check | Allowed, but Sarvam's published guidance and accuracy figures are for 0.9. In Indian languages only about 38.4% of answers reach 0.9 ([Prism](https://docs.sarvam.ai/api/token-factory/models/sarvam-prism.md)). Expect many correct lines to fail a high mark. |

The PRD's three service limits are correct: 30 seconds of speech per request, 20 pages per parse request, and 2,000 or 1,000 characters for translation.

The sizes used below (3,500 characters voiced and 4,500 translated per episode) came with the research request. They are not in the current `doc/prd.md`.

## Bulbul (voice)

**Models.** Use `bulbul:v4-flash` for new work. Set it explicitly, because the API falls back to `bulbul:v3` ([overview](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/overview.md)).

**Kannada voices on v4 Flash** ([API spec](https://docs.sarvam.ai/openapi/apis.json)):

- Narration: `suchitra_kn_narration`, `hamsa_kn_narration`, `chaitra_kn_narration`, `prajwal_kn_narration`
- Conversation: `chaitra_kn_conversation`, `chetan_kn_conversation`
- Customer care, sales and phone menus: `darshan_kn_customer`, `sahana_kn_customer`, `spoorthi_kn_customer`, `yashas_kn_sales`, `manjunath_kn_ivr`

Seven of the 11 arrived on 23 December ([changelog](https://docs.sarvam.ai/changelog/2026/12/23.md)). SDK 1.1.25, the latest stable release, has types for only four, so TypeScript will reject the others until 1.1.26 ([voices](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/voices.md)).

**On v3**, Sarvam recommends `neha` and `ishita` as female Kannada voices ([v3 guide](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/bulbul-v3-best-practices.md)). No voice is documented as elderly.

**Controls** ([v4 guide](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/best-practices.md)):

| Control | Range | Note |
| --- | --- | --- |
| `pace` | 0.5 to 2.0 | Sarvam suggests 0.8 to 0.9 for relaxed speech |
| `pitch` | -0.5 to 0.5 | |
| `loudness` | 0.1 to 2.5 | |
| `temperature` | 0.01 to 1.0, default 0.6 | Expressiveness. High values can add glitches ([spec](https://docs.sarvam.ai/openapi/apis.json)) |

- There is no emotion setting and no SSML. Emotion comes from the persona, `temperature`, punctuation and sentence breaks.
- A [pronunciation dictionary](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/pronunciation-dictionary.md) fixes misread words: 100 entries per language, one dictionary per request. The Node SDK's upload call is rejected, so use `fetch` as that page shows.

**Output formats:** WAV, MP3, AAC, FLAC, Opus, linear16, mu-law and A-law. REST returns base64 inside JSON; HTTP stream returns raw audio. REST goes up to 48 kHz and streaming up to 24 kHz ([overview](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/overview.md)).

**Rights:** exported audio may be used in shipped products, and free credits count. The page names Bulbul v3 and the Text-to-Speech API but not v4 Flash ([licensing](https://docs.sarvam.ai/api/getting-started/commercial-licensing.md)).

### Getting timing

Two routes follow from the docs. Neither has been tested.

1. **Voice one sentence per request** and measure each clip's length. This gives exact sentence timing and clean stopping points for the "finish her sentence" rule. Sarvam advises splitting at sentence ends, because splits inside a sentence are audible ([v4 guide](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/best-practices.md)).
2. **Run the finished audio through Saaras** with `timestamp_granularity=word`. It returns start and end times per word, though some can be `null` ([word timestamps](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/how-to/word-level-timestamps.md)). The words are Saaras's transcript, so they must be matched back to the script.

Route 1 is the simpler fit. Add route 2 only if word highlighting is needed.

## Saaras (speech to text)

- **Model:** `saaras:v4`. Version 3 is legacy ([REST guide](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api.md)).
- **Length:** 30 seconds per REST request. The Batch API takes up to 2 hours per file ([overview](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/overview.md)).
- **Formats:** WAV, MP3, AAC, AIFF, OGG/Opus, FLAC, MP4/M4A, AMR, WMA, WebM and raw PCM. The format is detected automatically, except for raw PCM ([overview](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/overview.md)).
- **iPhone:** Safari's MediaRecorder produces MP4 with AAC audio ([WebKit](https://webkit.org/blog/11353/mediarecorder-api/)). Safari 18.4 added WebM with Opus, and can also write fragmented MP4 ([WebKit](https://webkit.org/blog/16574/webkit-features-in-safari-18-4/)). Both containers are on Saaras's list. Sarvam's browser example asks only for WebM ([FAQ](https://docs.sarvam.ai/api/speech-to-text/faq.md)), so the app must check `isTypeSupported` and fall back to `audio/mp4`. Send the matching content type, or the file can be rejected.
- **Kannada mixed with English:** supported. `transcribe` is the default; `codemix` writes English words in Latin script and Kannada words in Kannada script ([output modes](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/how-to/select-output-mode.md)). Send `kn-IN` rather than auto-detect, which Sarvam says is more accurate ([language codes](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/how-to/specify-language-codes.md)).
- **Names:** `keyterms` takes up to 50 terms of 64 characters, useful for names such as Rassundari ([keyterms](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/how-to/keyterms.md)).
- **Returns:** the transcript, language code and request ID, plus word or segment times if asked. Language confidence appears only with auto-detect. No transcript confidence score is listed ([REST guide](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api.md)).

## Sarvam 105B (writing and answers)

From the [model page](https://docs.sarvam.ai/api/token-factory/models/sarvam-105b.md) unless noted.

| | `sarvam-105b` | `sarvam-105b-conversations` |
| --- | --- | --- |
| Context | 128K tokens | 32K tokens |
| Reasoning | On by default, can be turned off | Always off |
| Suggested use here | Mapping, drafting, rewriting | Live answers |
| Price per million tokens | ₹10 in, ₹0.25 cached, ₹25 out | Same |

- **Output cap:** `max_tokens` is listed as 4,096 on "Starter". The pricing page has no Starter plan, so this probably means pay as you go. Reasoning counts towards it, so a long Kannada draft could be cut off. Draft scene by scene.
- **Structured output:** every chat model supports it ([models](https://docs.sarvam.ai/api/token-factory/models.md)). Use `response_format` with `json_schema` and `strict: true`. Sarvam still advises validating the result ([chat completions](https://docs.sarvam.ai/api/token-factory/chat-completions.md)).
- **Streaming:** supported through server-sent events ([chat completions](https://docs.sarvam.ai/api/token-factory/chat-completions.md)).
- **Kannada and Bengali:** the page claims training on "the 10 most-spoken Indian languages" but does not name them. No Kannada or Bengali score is given on the model page.
- **SDK call:** `client.chat.completionsV2` for the current endpoint ([SDK reference](https://github.com/sarvamai/sarvam-javascript-sdk/blob/HEAD/reference.md)).

## Prism (decisions)

From the [Decisions API](https://docs.sarvam.ai/api/token-factory/decisions-api.md) and [Prism](https://docs.sarvam.ai/api/token-factory/models/sarvam-prism.md) pages.

**Request.** `POST /v2/systemone`, or `client.decisions.create`. There is no separate evidence field: everything Prism should judge goes in `state`, as text or JSON. A "true to the page" check could look like this:

```json
{
  "model": "sarvam-prism",
  "state": { "page": 12, "text": "<passage from the book>" },
  "questions": {
    "claim_1": {
      "type": "noul",
      "instructions": "Does the passage support this claim: <claim>?",
      "criteria": {
        "true": "The passage states or clearly implies the claim",
        "false": "The passage contradicts the claim or does not mention it"
      }
    }
  }
}
```

**Question types**

| Type | Use | Main result |
| --- | --- | --- |
| `noul` | Yes or no | `noul`: probability of yes, 0 to 1 |
| `choice` | One of 2 to 255 options | Best option and a probability for each |
| `score` | Scale of 2 to 10 levels | Weighted average level, which is not a 0 to 1 pass mark |

**What the probability means.** Sarvam calls it calibrated: answers given at 90% are wrong about 10% of the time or less. At 90% and above, Sarvam measured 4.4% wrong in Indian languages and 2.2% in English. A low `noul` is a confident no, not doubt. Set thresholds on the probability, not on the separate `confidence` field. Values vary slightly between identical requests, so keep a margin.

**Limits.** 32,768 tokens per question, counting state, question and options. Nothing is cut off; one oversized question fails the whole request. There is no cap on the number of questions, but a request must finish in 60 seconds. No images or streaming.

**Price.** ₹4 per million input tokens, output free. The state is counted once per request, so ask all questions about a page together.

## Sarvam Vision (document parsing)

- **Bengali:** supported as `bn-IN`. Always send `language`; the similar name `language_code` is silently ignored ([languages](https://docs.sarvam.ai/doc-ai/parse/languages-and-handwriting.md)).
- **Old books:** Sarvam says Parse reads scans and historic manuscripts, and advises straight 300 DPI scans ([same page](https://docs.sarvam.ai/doc-ai/parse/languages-and-handwriting.md)). No accuracy figure for 19th-century Bengali print was found.
- **Limits:** 20 pages per request, 10 files per request and 100 MiB per file. PDF, JPEG, PNG, TIFF, DOCX and ZIP ([Parse](https://docs.sarvam.ai/doc-ai/parse/overview.md)).
- **Output:** a ZIP with Markdown, HTML (default) or JSON. The results call always returns JSON blocks with text, type, reading order and position ([response format](https://docs.sarvam.ai/doc-ai/parse/response-format.md)).
- **Page breaks:** use the JSON. Each page has a `page_num` starting at 1, and Markdown output also comes with one metadata file per page. Whether the Markdown file itself marks page breaks is not documented ([response format](https://docs.sarvam.ai/doc-ai/parse/response-format.md)).
- **Page numbers:** `page_num` counts pages in the uploaded file, not the printed number. Add the offset for each 20-page chunk. Printed numbers may appear as a "Page Number" block ([response format](https://docs.sarvam.ai/doc-ai/parse/response-format.md)).
- **Confidence:** the ZIP's per-page JSON has a score for each block, which can flag pages for a person ([response format](https://docs.sarvam.ai/doc-ai/parse/response-format.md)).
- **It is asynchronous:** submit, poll, then download. That suits the laptop pipeline.

## Translation

| | Sarvam Translate | Mayura |
| --- | --- | --- |
| Model ID | `sarvam-translate:v1` | `mayura:v1` (the default) |
| Limit per request | 2,000 characters | 1,000 characters |
| Style | Formal only | Formal, classic-colloquial, modern-colloquial, code-mixed |
| Bengali to Kannada | Supported | Unclear |
| English to Kannada | Supported | Supported |

Sources: [translation overview](https://docs.sarvam.ai/api/api-guides-tutorials/text-processing/overview.md), [Sarvam Translate](https://docs.sarvam.ai/api/api-guides-tutorials/models/sarvam-translate.md), [Mayura](https://docs.sarvam.ai/api/api-guides-tutorials/models/mayura.md).

- **Bengali to Kannada:** use Sarvam Translate, whose page promises two-way translation "for all listed languages". Mayura's page promises only English to and from Indian languages, while the [API reference](https://docs.sarvam.ai/api-reference/text/translate-text.md) accepts both codes. Mayura for this pair needs a test.
- **English to Kannada:** Mayura's modern-colloquial mode may read more naturally. Compare both on one page.
- **Whole files:** Document Translation has a `NON_FICTION` genre and style guidelines, but costs ₹5 per 1,000 characters ([document translation](https://docs.sarvam.ai/doc-ai/translate/overview.md)).

## Prices, limits and speed

Pay-as-you-go prices exclude GST ([pricing](https://docs.sarvam.ai/api/getting-started/pricing.md)). Limits are per account, not per key ([rate limits](https://docs.sarvam.ai/api/getting-started/rate-limits.md)).

| Service | Price | Requests a minute |
| --- | --- | --- |
| Bulbul v4 Flash | ₹2 per 1,000 characters | 150 |
| Bulbul v3 | ₹3 per 1,000 characters | 150 |
| Saaras | ₹0.49 per minute, billed per second | 150 (Batch: 20) |
| Sarvam 105B | ₹10 in, ₹25 out per million tokens | 60 |
| Prism | ₹4 per million input tokens | 120 |
| Translate, both models | ₹2 per 1,000 characters | 60 |
| Parse | ₹0.50 per page | 200 jobs |

- The [FAQ](https://docs.sarvam.ai/api/speech-to-text/faq.md) adds 10% to Saaras for language detection. The pricing page doesn't mention it. Sending `kn-IN` should avoid it.
- Over the limit returns `429`. Empty credits return `402`, which retrying won't fix. Responses don't show remaining quota ([rate limits](https://docs.sarvam.ai/api/getting-started/rate-limits.md)).
- **Response times:** no figures were found for any of these services. The docs say only that HTTP streaming starts playing sooner than REST ([v4 guide](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/best-practices.md)).

### Cloudflare Workers

- The [SDK README](https://www.npmjs.com/package/sarvamai) lists Cloudflare Workers as a supported runtime. It says to pass the key explicitly, because `process.env` may not exist.
- From reading version 1.1.25: the main client loads batch-job helpers that import Node's `fs` and `path`, so Node.js compatibility is needed.
- Cloudflare turns that on by default for compatibility dates of 2026-08-04 or later. Earlier dates need the `nodejs_compat` flag ([Cloudflare](https://developers.cloudflare.com/workers/runtime-apis/nodejs/)).
- The three live calls are plain HTTPS requests, so `fetch` works as a fallback.
- The SDK retries twice and times out after 60 seconds by default ([README](https://www.npmjs.com/package/sarvamai)). Set a shorter timeout for live answers.

## Rough cost for 13 episodes

Episode count is the PRD's 7 + 3 + 3. Prices are pay as you go, before GST.

**From known sizes**

| Item | Arithmetic | Cost |
| --- | --- | --- |
| Voice, v4 Flash | 13 × 3,500 = 45,500 characters; 45.5 × ₹2 | ₹91.00 |
| Voice, v3 | 45.5 × ₹3 | ₹136.50 |
| Translation | 13 × 4,500 = 58,500 characters; 58.5 × ₹2 | ₹117.00 |
| **Total with v4 Flash** | 91 + 117 | **₹208.00** |
| **Total with v3** | 136.50 + 117 | **₹253.50** |

**From my assumptions**, to show scale only

| Item | Assumption and arithmetic | Cost |
| --- | --- | --- |
| Writing with 105B | 100,000 tokens in and 40,000 out per episode: 13 × (₹1 + ₹1) | ₹26.00 |
| Prism checks | 4 rounds of 10,000 tokens: 13 × 40,000 = 520,000; 0.52 × ₹4 | ₹2.08 |
| Word timing with Saaras (optional) | 4 minutes each: 52 × ₹0.49 | ₹25.48 |
| Reading scans | Page counts unknown: 100 × ₹0.50 | ₹50 per 100 pages |
| One live question | 25 seconds of speech ₹0.20 + 8,000 tokens in and 500 out ₹0.09 + 400 characters voiced ₹0.80 | About ₹1.10 |

The ₹1,000 budget covers this with room to spare. Voicing everything a second time adds ₹91 to ₹136.50. Plain-model comparison episodes and English captions made with Translate are extra.

## What the docs don't say: needs a live test

1. Which Kannada voice suits Ajji, and whether any sounds like a grandmother.
2. Whether one-sentence clips join smoothly and keep the same tone.
3. Whether a real iPhone Safari recording is accepted, including fragmented MP4.
4. How well Parse reads early Bengali print. The five test pages in the PRD cover this.
5. How good Bengali to Kannada is for older literary Bengali.
6. How well 105B writes Kannada, and how many tokens Kannada uses per character.
7. Whether Prism can judge a Kannada claim against a Bengali or English page. Mixed-language evidence isn't mentioned. "10 Indian languages" are claimed but not named.
8. Total wait from the end of a question to the first sound of the answer.
9. Whether "characters" in the prices and limits means Unicode code points or visible letters. Kannada vowel signs could change the count.
10. Whether SDK 1.1.25 bundles and runs in a real Worker.
11. The 105B price after 31 December 2026.
12. How long Document AI keeps uploads. One page says [8 days](https://docs.sarvam.ai/doc-ai/api/document-intelligence/languages-formats-limits.md), another says [45 days](https://docs.sarvam.ai/doc-ai/resources/data-retention.md).
