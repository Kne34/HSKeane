import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { pinyin as readPinyin } from 'pinyin-pro';
import { loadLexicon } from './lib/lexicon.mjs';
import { writeManifest } from './lib/manifest.mjs';
import { fetchSource, SourceError } from './lib/net.mjs';
import {
  CHARACTER_SOURCE,
  EDITIONS,
  LEVELS,
  SENTENCE_SOURCES,
} from './lib/sources.mjs';
import { hasForbiddenPunctuation } from './lib/text.mjs';
import { normaliseNumeric, numericToMarked, stripTones, toNumeric, toPlain, toneOf } from './lib/pinyin.mjs';
import { characterGloss, conciseMeanings, matchingForms, partsFromCodes, partsFromOfficial } from './lib/definitions.mjs';
import { curatedSentence, indexSentences, loadSentencePairs, patternSentence, pickSentence, SentenceReader } from './lib/sentences.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'data');
const cacheDir = path.join(root, '.cache', 'hsk3');
const require = createRequire(import.meta.url);

const edition = process.env.HSK_EDITION?.trim() || '2021';
const HAN = /\p{Script=Han}/u;
const log = (message) => console.log(`[hsk3] ${message}`);
const warnings = [];
const warn = (message) => {
  warnings.push(message);
  console.warn(`[hsk3] warning: ${message}`);
};

if (!EDITIONS[edition]) {
  console.error(`[hsk3] HSK_EDITION must be one of ${Object.keys(EDITIONS).join(', ')}, received "${edition}"`);
  process.exit(1);
}

const readJson = async (file) => JSON.parse(await readFile(path.join(root, file), 'utf8'));
function readingFromForm(form) {
  const numeric = normaliseNumeric(form.transcriptions.numeric ?? '');
  const syllables = [];
  for (const item of numeric) {
    if (item === 'r5' && syllables.length > 0) syllables[syllables.length - 1] += 'r';
    else syllables.push(numericToMarked(item));
  }
  return syllables;
}

async function main() {
  const started = Date.now();
  const context = { cacheDir, log };
  log(`building ${EDITIONS[edition].title}`);

  const { wordlists, official, lexicon, unread } = await loadLexicon(edition, context);
  if (unread.length > 0) warn(`${unread.length} official readings could not be split: ${unread.join(', ')}`);
  const dictionaryLines = (await fetchSource(CHARACTER_SOURCE, context)).toString('utf8').trim().split('\n');
  const characters = new Map(dictionaryLines.map((line) => JSON.parse(line)).map((item) => [item.character, item]));
  const overrides = await readJson('data/overrides.json');

  const byHanzi = new Map();
  for (const [level, list] of wordlists) {
    for (const entry of list) byHanzi.set(entry.simplified, { level, entry });
  }

  const drafts = new Map();
  const addDraft = ({ hanzi, syllables, parts, level, traditional, entry }) => {
    const id = `${hanzi}_${syllables.map(toNumeric).join('_')}`.replace(/ü/g, 'v');
    const existing = drafts.get(id);
    if (existing) {
      existing.hskLevel = Math.min(existing.hskLevel, level);
      existing.partOfSpeech = [...new Set([...existing.partOfSpeech, ...parts])];
      existing.traditional = [...new Set([...existing.traditional, ...traditional])];
      return;
    }
    drafts.set(id, { id, hskLevel: level, hanzi, syllables, partOfSpeech: parts, traditional, entry });
  };

  const covered = new Set();
  for (const row of official) {
    if (!row.syllables) continue;
    const listed = byHanzi.get(row.hanzi);
    if (edition === '2021') {
      if (row.level > 5) continue;
      covered.add(row.hanzi);
      addDraft({ ...row, parts: row.parts.length > 0 ? row.parts : partsFromCodes(listed?.entry.pos), entry: listed?.entry ?? null });
    } else if (listed && !(covered.has(row.hanzi) && row.level > 6)) {
      covered.add(row.hanzi);
      addDraft({ ...row, parts: row.parts.length > 0 ? row.parts : partsFromCodes(listed.entry.pos), level: listed.level, entry: listed.entry });
    }
  }
  for (const [hanzi, { level, entry }] of byHanzi) {
    if (covered.has(hanzi) || [...hanzi].some((char) => !HAN.test(char)) || hanzi === '〇') continue;
    const forms = entry.forms.filter((form) => /^[^A-Z]/.test(form.transcriptions.pinyin ?? ''));
    const form = forms[0] ?? entry.forms[0];
    addDraft({ hanzi, syllables: readingFromForm(form), parts: partsFromCodes(entry.pos), level, traditional: [form.traditional], entry });
  }

  const readingsByHanzi = new Map();
  for (const draft of drafts.values()) {
    if (!readingsByHanzi.has(draft.hanzi)) readingsByHanzi.set(draft.hanzi, []);
    readingsByHanzi.get(draft.hanzi).push(draft);
  }

  const reader = new SentenceReader(lexicon);
  let sentencesByWord = new Map();
  try {
    const buffers = [];
    for (const source of SENTENCE_SOURCES) buffers.push(await fetchSource(source, context));
    const pairs = loadSentencePairs(buffers);
    sentencesByWord = indexSentences(pairs, reader);
    log(`kept ${pairs.length} sentence pairs after filtering`);
  } catch (error) {
    if (!(error instanceof SourceError)) throw error;
    warn(`${error.message}\n  Words will use pattern sentences instead.`);
  }

  const glossFor = (char, syllable) => {
    const override = overrides.characters[char];
    const gloss = override ?? characterGloss(characters.get(char)?.definition);
    if (gloss) return gloss;
    const single = byHanzi.get(char);
    if (single) return conciseMeanings(matchingForms(single.entry, [syllable], []))[0];
    return null;
  };

  const citationReading = (char, syllable) => {
    if (toneOf(syllable) !== 5) return syllable;
    const readings = characters.get(char)?.pinyin ?? [];
    return readings.find((item) => stripTones(item) === stripTones(syllable)) ?? syllable;
  };

  const problems = [];
  const words = [];
  const STRUCTURAL = new Set(['particle', 'prefix', 'suffix', 'measure word']);
  const HELD_BACK = new Set(['死', '杀', '自杀', '枪']);
  const priority = (draft) =>
    (draft.entry?.frequency ?? 60_000) +
    (draft.partOfSpeech.every((part) => STRUCTURAL.has(part)) ? 900 : 0) +
    readingsByHanzi.get(draft.hanzi).indexOf(draft) * 700 +
    (HELD_BACK.has(draft.hanzi) ? 30_000 : 0);
  const ordered = [...drafts.values()].sort((a, b) => a.hskLevel - b.hskLevel || priority(a) - priority(b));
  const counters = { tatoeba: 0, curated: 0, pattern: 0 };

  for (const draft of ordered) {
    const numeric = draft.syllables.map(toNumeric).join(' ');
    const override = overrides.words[`${draft.hanzi} ${numeric}`];
    const forms = draft.entry ? matchingForms(draft.entry, draft.syllables, draft.traditional) : [];
    const meanings = override?.meanings ?? conciseMeanings(forms);
    if (meanings.length === 0) problems.push(`${draft.id} has no definition`);

    const chars = [...draft.hanzi];
    const aligned = chars.map((char, index) => {
      if (index < draft.syllables.length) return char === '儿' && index === chars.length - 1 && draft.syllables.length < chars.length ? 'er' : draft.syllables[index];
      return char === '儿' ? 'er' : draft.syllables[draft.syllables.length - 1];
    });
    const characterBreakdown = chars.map((char, index) => {
      const spoken = aligned[index];
      const bare = draft.syllables.length < chars.length && spoken !== 'er' ? spoken.replace(/r$/, '') : spoken;
      return { char, pinyin: char === '儿' && spoken === 'er' ? 'ér' : citationReading(char, bare), meaning: glossFor(char, bare) ?? 'character used for its sound' };
    });

    const word = { ...draft };
    const ambiguous = (readingsByHanzi.get(draft.hanzi) ?? []).length > 1;
    let exampleSentence;
    if (override?.sentence) exampleSentence = curatedSentence(word, override.sentence, reader);
    else if (!ambiguous) exampleSentence = pickSentence(word, sentencesByWord, reader);
    exampleSentence ??= patternSentence(word, reader);
    counters[exampleSentence.source] += 1;

    const spoken = readPinyin(draft.hanzi, { type: 'array', toneSandhi: false }).join('');
    const record = {
      id: draft.id,
      hskLevel: draft.hskLevel,
      hanzi: draft.hanzi,
      pinyin: draft.syllables.join(' '),
      pinyinPlain: toPlain(draft.syllables.join(' ')),
      tones: draft.syllables.map(toneOf),
      partOfSpeech: draft.partOfSpeech,
      meanings,
      characterBreakdown,
      exampleSentence,
    };
    if (ambiguous || (chars.length === 1 && stripTones(spoken) !== stripTones(draft.syllables.join('')))) record.ambiguousAudio = true;
    words.push(record);
  }

  const strokes = new Map();
  const missingStrokes = [];
  for (const char of new Set(words.flatMap((word) => [...word.hanzi]))) {
    try {
      strokes.set(char, require(`hanzi-writer-data/${char}.json`));
    } catch {
      missingStrokes.push(char);
    }
  }
  if (missingStrokes.length > 0) problems.push(`no stroke data for ${missingStrokes.join('')}`);

  for (const word of words) {
    if (hasForbiddenPunctuation(JSON.stringify(word))) problems.push(`${word.id} contains forbidden punctuation`);
    if (word.tones.length !== word.pinyin.split(' ').length) problems.push(`${word.id} has mismatched tones`);
    if (!/^[a-z ]+$/.test(word.pinyinPlain)) problems.push(`${word.id} has unexpected plain pinyin "${word.pinyinPlain}"`);
  }
  if (words.length < EDITIONS[edition].minimumEntries) problems.push(`only ${words.length} entries were produced`);
  if (problems.length > 0) {
    throw new Error(`Dataset validation failed:\n  ${problems.slice(0, 40).join('\n  ')}`);
  }

  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  const levels = [];
  const placed = new Set();
  for (const level of LEVELS) {
    const levelWords = words.filter((word) => word.hskLevel === level);
    const levelStrokes = {};
    for (const char of new Set(levelWords.flatMap((word) => [...word.hanzi]))) {
      if (placed.has(char)) continue;
      placed.add(char);
      const { strokes: paths, medians, radStrokes } = strokes.get(char);
      levelStrokes[char] = { strokes: paths, medians, ...(radStrokes ? { radStrokes } : {}) };
    }
    const wordsJson = JSON.stringify({ level, words: levelWords });
    const strokesJson = JSON.stringify(levelStrokes);
    await writeFile(path.join(outDir, `words-${level}.json`), wordsJson);
    await writeFile(path.join(outDir, `strokes-${level}.json`), strokesJson);
    levels.push({ level, words: levelWords.length, characters: Object.keys(levelStrokes).length });
    log(`level ${level}: ${levelWords.length} words, ${Object.keys(levelStrokes).length} new characters`);
  }

  await writeManifest(outDir, {
    edition: EDITIONS[edition].title,
    totalWords: words.length,
    totalCharacters: placed.size,
    levels,
    extras: [],
  });
  log(`sentences: ${counters.tatoeba} from Tatoeba, ${counters.curated} curated, ${counters.pattern} pattern`);
  log(`done: ${words.length} words, ${placed.size} characters, ${warnings.length} warnings, ${((Date.now() - started) / 1000).toFixed(1)}s`);
}

main().catch((error) => {
  console.error(`[hsk3] failed: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
