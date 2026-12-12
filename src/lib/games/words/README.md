# Newspeak word lists

`ca.json`, `es.json` and `en.json` each hold one string: every word of 4 to 8
letters in that language, one per line, lowercase, with accents removed (`ç`
and `ñ` are kept as letters of their own). Newspeak accepts a guess only if it
is in its language's list.

`long/ca.json`, `long/es.json` and `long/en.json` are the same, for words of 9
letters or more. Only a practice game of any length loads them; the daily
game never does.

They were built from these packages, keeping words of 4 letters or more after
removing accents, split at 8 letters:

| File | Source | Licence |
| --- | --- | --- |
| `ca.json` | [an-array-of-catalan-words](https://github.com/PabloGGuizar/an-array-of-catalan-words) 1.0.3, from Softcatalà's [catalan-dict-tools](https://github.com/softcatala/catalan-dict-tools) | GPL-2.0-or-later OR LGPL-2.1-or-later OR MPL-1.1; distributed here under MPL-1.1 |
| `es.json` | [an-array-of-spanish-words](https://github.com/words/an-array-of-spanish-words) 2.0.0 | MIT, © Zeke Sikelianos |
| `en.json` | [an-array-of-english-words](https://github.com/words/an-array-of-english-words) 2.0.0 | MIT, © Zeke Sikelianos |

The daily answers are a separate, hand-picked list in `../newspeak-answers.ts`;
the longer words a practice of any length can also be are in
`../newspeak-long-answers.ts`.
