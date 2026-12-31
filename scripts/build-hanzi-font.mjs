import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeHanziFont } from './lib/font.mjs';
import { fetchSource } from './lib/net.mjs';
import { FONT_SOURCE } from './lib/sources.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'data');
const log = (message) => console.log(`[font] ${message}`);
const GLYPH = /[\p{Script=Han}\u2E80-\u2FDF\u3400-\u4DBF]/gu;

async function main() {
  const files = [
    ...(await readdir(outDir)).filter((file) => file.endsWith('.json') && !file.startsWith('strokes')).map((file) => path.join(outDir, file)),
    ...(await readdir(path.join(root, 'src', 'data'))).filter((file) => file.endsWith('.json')).map((file) => path.join(root, 'src', 'data', file)),
  ];
  const glyphs = new Set([...'汉语水平考试听力阅读书写选词填空连词成句写汉字象形指事会意形声']);
  for (const file of files) for (const char of (await readFile(file, 'utf8')).match(GLYPH) ?? []) glyphs.add(char);
  const font = await fetchSource(FONT_SOURCE, { cacheDir: path.join(root, '.cache', 'hsk3'), log });
  const size = await writeHanziFont(font, glyphs, path.join(outDir, 'hanzi.woff2'));
  log(`${glyphs.size} glyphs, ${(size / 1024).toFixed(0)} KB`);
}

main().catch((error) => {
  console.warn(`[font] warning: ${error instanceof Error ? error.message : error}`);
  console.warn("[font] The app will use the device's own Chinese typeface.");
});
