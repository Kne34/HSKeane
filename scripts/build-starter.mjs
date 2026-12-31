import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchSource } from './lib/net.mjs';
import { FONT_SOURCE, LEVELS } from './lib/sources.mjs';
import { writeHanziFont } from './lib/font.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, 'public', 'data');
const outDir = path.join(root, 'public', 'starter');
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));
const log = (message) => console.log(`[starter] ${message}`);

const selection = await readJson(path.join(root, 'data', 'starter-words.json'));
const words = [];
const allStrokes = {};
for (const level of LEVELS) {
  const { words: levelWords } = await readJson(path.join(dataDir, `words-${level}.json`));
  Object.assign(allStrokes, await readJson(path.join(dataDir, `strokes-${level}.json`)));
  for (const hanzi of selection[level]) {
    const word = levelWords.find((item) => item.hanzi === hanzi);
    if (!word) throw new Error(`${hanzi} is not a level ${level} word`);
    words.push(word);
  }
}

const strokes = {};
for (const char of new Set(words.flatMap((word) => [...word.hanzi]))) strokes[char] = allStrokes[char];

await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, 'words.json'), `${JSON.stringify({ words }, null, 1)}\n`);
await writeFile(path.join(outDir, 'strokes.json'), `${JSON.stringify(strokes)}\n`);
const font = await fetchSource(FONT_SOURCE, { cacheDir: path.join(root, '.cache', 'hsk3'), log });
const glyphs = new Set([...'汉语水平考试听力阅读书写象形指事会意形声', ...words.flatMap((word) => [...word.hanzi, ...word.exampleSentence.hanzi])]);
const size = await writeHanziFont(font, glyphs, path.join(outDir, 'hanzi.woff2'));
log(`${words.length} words, ${Object.keys(strokes).length} characters, typeface ${(size / 1024).toFixed(0)} KB`);
