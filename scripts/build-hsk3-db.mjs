import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { pinyin as readPinyin } from 'pinyin-pro';
import { fetchSource, SourceError } from './lib/net.mjs';
import {
  CHARACTER_SOURCE,
  EDITIONS,
  FONT_SOURCE,
  LEVELS,
  READINGS_SOURCE,
  SENTENCE_SOURCES,
  wordlistSource,
} from './lib/sources.mjs';
import { hasForbiddenPunctuation, parseCsv } from './lib/text.mjs';
import { normaliseNumeric, numericToMarked, splitSyllables, stripTones, toNumeric, toPlain, toneOf } from './lib/pinyin.mjs';
import { characterGloss, conciseMeanings, matchingForms, partsFromCodes, partsFromOfficial } from './lib/definitions.mjs';
import { curatedSentence, indexSentences, loadSentencePairs, patternSentence, pickSentence, SentenceReader } from './lib/sentences.mjs';
import { writeHanziFont } from './lib/font.mjs';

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
const levelNumber = (label) => (label === '7-9' ? 7 : Number(label));

function expandOfficialRows(rows) {
  const expanded = [];
  for (const row of rows) {
    const variants = row.Variants ? JSON.parse(row.Variants).filter((item) => !item.Example) : [row];
    const listedHere = new Set();
    for (const variant of variants) {
      const hanzi = variant.Simplified.replace(/[…\d]/g, '');
      if (listedHere.has(hanzi)) continue;
      listedHere.add(hanzi);
      if (!hanzi || [...hanzi].some((char) => !HAN.test(char)) || hanzi === '〇') continue;
      const hint = /\[([^\]]+)\]/.exec(variant.CEDICT ?? row.CEDICT ?? '');
      expanded.push({
        hanzi,
        traditional: (variant.Traditional ?? row.Traditional).split('|'),
        pinyin: variant.Pinyin ?? row.Pinyin,
        parts: partsFromOfficial(variant.POS ?? row.POS),
        level: levelNumber(row.Level),
        hint: hint ? normaliseNumeric(hint[1]) : null,
      });
    }
  }
  return expanded;
}

function collectSyllables(wordlists) {
  const known = new Set(['m', 'n', 'ng', 'hm', 'o', 'ei', 'lo', 'yo']);
  for (const list of wordlists.values()) {
    for (const entry of list) {
      for (const form of entry.forms) {
        for (const item of normaliseNumeric(form.transcriptions.numeric ?? '')) {
          const letters = item.replace(/\d$/, '');
          if (letters !== 'r' && /^[a-zü]+$/.test(letters)) known.add(letters);
        }
      }
    }
  }
  return known;
}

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

  const wordlists = new Map();
  for (const level of LEVELS) {
    wordlists.set(level, JSON.parse((await fetchSource(wordlistSource(edition, level), context)).toString('utf8')));
  }
  const official = expandOfficialRows(parseCsv((await fetchSource(READINGS_SOURCE, context)).toString('utf8').replace(/^\uFEFF/, '')));
  const dictionaryLines = (await fetchSource(CHARACTER_SOURCE, context)).toString('utf8').trim().split('\n');
  const characters = new Map(dictionaryLines.map((line) => JSON.parse(line)).map((item) => [item.character, item]));
  const overrides = await readJson('data/overrides.json');

  const known = collectSyllables(wordlists);
  const unread = [];
  for (const row of official) {
    row.syllables = splitSyllables(row.pinyin, [...row.hanzi].length, known, row.hint);
    if (!row.syllables) unread.push(`${row.hanzi} ${row.pinyin}`);
  }
  const missingInScope = official.filter((row) => !row.syllables && row.level <= 5);
  if (missingInScope.length > 0) warn(`${missingInScope.length} official readings could not be split: ${missingInScope.map((row) => `${row.hanzi} ${row.pinyin}`).join(', ')}`);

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

  const lexicon = new Map();
  for (const row of official) {
    if (!row.syllables) continue;
    const reading = row.syllables.join(' ');
    const previous = lexicon.get(row.hanzi);
    if (!previous) lexicon.set(row.hanzi, { level: row.level, syllables: row.syllables, ambiguous: false });
    else if (previous.syllables.join(' ') !== reading) previous.ambiguous = true;
  }
  for (const char of ['得', '地', '还', '长', '为', '着', '了', '只', '种', '发', '便', '乐', '数', '差', '背', '倒', '处', '传', '弹', '调', '间', '量', '占', '转', '结', '将', '尽', '难', '强', '切', '曲', '散', '省', '系', '兴', '与', '载', '折', '盛', '待', '担', '供', '落']) {
    const item = lexicon.get(char);
    if (item) item.ambiguous = true;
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
  const digest = createHash('sha256');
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
    digest.update(wordsJson).update(strokesJson);
    await writeFile(path.join(outDir, `words-${level}.json`), wordsJson);
    await writeFile(path.join(outDir, `strokes-${level}.json`), strokesJson);
    levels.push({ level, words: levelWords.length, characters: Object.keys(levelStrokes).length });
    log(`level ${level}: ${levelWords.length} words, ${Object.keys(levelStrokes).length} new characters`);
  }

  const glyphs = new Set(words.flatMap((word) => [...word.hanzi, ...word.exampleSentence.hanzi]));
  try {
    const font = await fetchSource(FONT_SOURCE, context);
    const size = await writeHanziFont(font, glyphs, path.join(outDir, 'hanzi.woff2'));
    log(`hanzi typeface: ${glyphs.size} glyphs, ${(size / 1024).toFixed(0)} KB`);
  } catch (error) {
    if (!(error instanceof SourceError)) throw error;
    warn(`${error.message}\n  The app will use the device's own Chinese typeface.`);
  }

  const manifest = {
    version: digest.digest('hex').slice(0, 12),
    edition: EDITIONS[edition].title,
    totalWords: words.length,
    totalCharacters: placed.size,
    levels,
  };
  await writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  log(`sentences: ${counters.tatoeba} from Tatoeba, ${counters.curated} curated, ${counters.pattern} pattern`);
  log(`done: ${words.length} words, ${placed.size} characters, ${warnings.length} warnings, ${((Date.now() - started) / 1000).toFixed(1)}s`);
}

main().catch((error) => {
  console.error(`[hsk3] failed: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
