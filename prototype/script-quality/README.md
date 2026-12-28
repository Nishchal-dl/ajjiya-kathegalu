# PROTOTYPE: how a script gets good enough to voice

Throwaway. Answers issue 35. Two scenes from one Kannada chapter, each written four ways, voiced and judged on a local page.

- `ocr.mjs`, `src.mjs`: read the pages, build numbered source sentences
- `ab.mjs`, `b2.mjs`, `finish.mjs`: Sarvam's two versions, then the same scoring for all four
- `plant.mjs`: the word-by-word check, tried on 18 planted errors
- `voice.mjs`, `serve.mjs`, `judge.html`: recordings and the judging page (`node serve.mjs`)

The book is under copyright, so its text, the scripts and the recordings stay in `out/`, which git ignores.
