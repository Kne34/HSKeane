import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadLexicon } from './lib/lexicon.mjs';
import { addExtras } from './lib/manifest.mjs';
import { fetchSource } from './lib/net.mjs';
import { LEVELS, SENTENCE_SOURCES } from './lib/sources.mjs';
import { loadSentencePairs, SentenceReader } from './lib/sentences.mjs';
import { splitTiles } from './lib/tiles.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'data');
const cacheDir = path.join(root, '.cache', 'hsk3');
const edition = process.env.HSK_EDITION?.trim() || '2021';
const log = (message) => console.log(`[exam] ${message}`);

const HAN = /\p{Script=Han}/u;
const PER_LEVEL = 420;
const PER_WORD = { 1: 14, 2: 6, 3: 6, 4: 6, 5: 6 };
const MAXIMUM_LENGTH = { 1: 12, 2: 14, 3: 18, 4: 20, 5: 22 };

const idOf = (text) => createHash('sha1').update(text).digest('hex').slice(0, 10);

function levelOf(tokens, lexicon) {
  let level = 1;
  for (const token of tokens) {
    if (HAN.test(token)) level = Math.max(level, lexicon.get(token)?.level ?? 99);
  }
  return level;
}

async function main() {
  const context = { cacheDir, log };
  const { lexicon } = await loadLexicon(edition, context);
  const reader = new SentenceReader(lexicon);
  const buffers = [];
  for (const source of SENTENCE_SOURCES) buffers.push(await fetchSource(source, context));

  const byLevel = new Map(LEVELS.map((level) => [level, []]));
  for (const pair of loadSentencePairs(buffers)) {
    if (pair.converted || /[“”；：]/.test(pair.hanzi) || /[。？！].+[。？！]/.test(pair.hanzi)) continue;
    const { tokens, fragments } = reader.segment(pair.hanzi);
    if (fragments.size > 0) continue;
    const level = levelOf(tokens, lexicon);
    if (level > 5 || pair.length > MAXIMUM_LENGTH[level]) continue;
    byLevel.get(level).push({ id: idOf(pair.hanzi), hanzi: pair.hanzi, tokens, english: pair.english });
  }

  const files = [];
  for (const [level, candidates] of byLevel) {
    const uses = new Map();
    const kept = [];
    for (const item of candidates.sort((a, b) => a.id.localeCompare(b.id))) {
      const content = item.tokens.filter((token) => HAN.test(token) && (lexicon.get(token)?.level === level || [...token].length > 1));
      if (content.length === 0 || content.some((token) => (uses.get(token) ?? 0) >= PER_WORD[level])) continue;
      content.forEach((token) => uses.set(token, (uses.get(token) ?? 0) + 1));
      const line = reader.ruby(item.hanzi, item.tokens);
      const order = splitTiles(item.tokens, lexicon);
      kept.push({ id: item.id, line, english: item.english, ...(order ? { order } : {}) });
      if (kept.length === PER_LEVEL) break;
    }
    const file = `exam-${level}.json`;
    await writeFile(path.join(outDir, file), JSON.stringify({ level, sentences: kept }));
    files.push(file);
    log(`level ${level}: ${kept.length} sentences, ${kept.filter((item) => item.order).length} suitable for reordering`);
  }
  const manifest = await addExtras(outDir, files);
  log(`done, dataset version ${manifest.version}`);
}

main().catch((error) => {
  console.warn(`[exam] warning: ${error instanceof Error ? error.message : error}`);
  console.warn('[exam] The app will use the committed exam seed bank only.');
});
