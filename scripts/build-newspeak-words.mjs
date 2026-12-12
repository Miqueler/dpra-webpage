// Rebuilds Newspeak's word lists in src/lib/games/words from their sources.
// See src/lib/games/words/README.md for what each source is and its licence.
//
// Usage: node scripts/build-newspeak-words.mjs <sources folder>
//
// The sources folder must hold:
//   node_modules/an-array-of-{catalan,spanish,english}-words
//     (npm i an-array-of-catalan-words@1.0.3 an-array-of-spanish-words@2.0.0
//      an-array-of-english-words@2.0.0)
//   words.txt   https://raw.githubusercontent.com/dwyl/english-words/master/words.txt
//   rae.txt     https://raw.githubusercontent.com/rubenperezm/ListadosPalabrasRAE/master/23-8-1.txt
//
// The lists of 4 to 8 letters come from the npm packages alone, as they always
// have. The lists of 9 letters or more, used only by a practice game of any
// length, add dwyl's English words, the RAE's headwords and a few famous long
// words that no list has.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const sources = process.argv[2];
if (!sources) {
  console.error("Usage: node scripts/build-newspeak-words.mjs <sources folder>");
  process.exit(1);
}
const out = fileURLToPath(new URL("../src/lib/games/words/", import.meta.url));

/** As normalizeWord in src/lib/games/letters.ts. */
function normalize(word) {
  return word
    .trim()
    .toLowerCase()
    .replace(/·/g, "")
    .replace(/ñ/g, "\u0000")
    .replace(/ç/g, "\u0001")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\u0000/g, "ñ")
    .replace(/\u0001/g, "ç");
}

const LETTERS = { ca: /^[a-zç]+$/, es: /^[a-zñ]+$/, en: /^[a-z]+$/ };
const PACKAGES = {
  ca: "an-array-of-catalan-words",
  es: "an-array-of-spanish-words",
  en: "an-array-of-english-words",
};

/** Famous long words that are in none of the lists. */
const FAMOUS = {
  en: [
    "pneumonoultramicroscopicsilicovolcanoconiosis",
    "hippopotomonstrosesquippedaliophobia",
    "supercalifragilisticexpialidocious",
    "pseudopseudohypoparathyroidism",
    "floccinaucinihilipilification",
    "antidisestablishmentarianism",
    "honorificabilitudinitatibus",
    "electroencephalographically",
    "spectrophotofluorometrically",
    "psychoneuroimmunology",
    "otorhinolaryngological",
    "uncopyrightable",
    "dichlorodifluoromethane",
    "thyroparathyroidectomized",
    "radioimmunoelectrophoresis",
    "hepaticocholangiogastrostomy",
  ],
  es: [
    "electroencefalografista",
    "esternocleidomastoideo",
    "anticonstitucionalmente",
    "electroencefalografia",
    "desoxirribonucleico",
    "otorrinolaringologo",
    "caleidoscopicamente",
  ],
  ca: ["otorinolaringoleg", "otorinolaringologia"],
};

function lines(file) {
  return readFileSync(join(sources, file), "utf8").split(/\r?\n/);
}

const EXTRA = {
  // Only words written entirely in lowercase: the others are names.
  en: lines("words.txt").filter((word) => /^[a-z]+$/.test(word)),
  // Headwords of one word only: the list also holds phrases.
  es: lines("rae.txt").filter((word) => word && !/[\s-]/.test(word)),
  ca: [],
};

function save(file, words) {
  writeFileSync(join(out, file), JSON.stringify([...words].sort().join("\n")) + "\n");
}

for (const locale of ["ca", "es", "en"]) {
  const short = new Set();
  const long = new Set();
  const add = (raw, withShort) => {
    const word = normalize(raw);
    if (word.length < 4 || !LETTERS[locale].test(word)) return;
    if (word.length > 8) long.add(word);
    else if (withShort) short.add(word);
  };
  const packaged = JSON.parse(
    readFileSync(join(sources, "node_modules", PACKAGES[locale], "index.json"), "utf8"),
  );
  for (const word of packaged) add(word, true);
  for (const word of [...EXTRA[locale], ...FAMOUS[locale]]) add(word, false);

  save(`${locale}.json`, short);
  save(`long/${locale}.json`, long);
  const longest = [...long].reduce((most, word) => Math.max(most, word.length), 0);
  console.log(`${locale}: ${short.size} words of 4 to 8 letters, ${long.size} longer (up to ${longest})`);
}
