import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeCharacter } from './lib/etymology.mjs';
import { addExtras } from './lib/manifest.mjs';
import { fetchSource } from './lib/net.mjs';
import { CHARACTER_SOURCE, LEVELS } from './lib/sources.mjs';
import { hasForbiddenPunctuation } from './lib/text.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'data');
const starterDir = path.join(root, 'public', 'starter');
const log = (message) => console.log(`[etymology] ${message}`);
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

async function main() {
  const lines = (await fetchSource(CHARACTER_SOURCE, { cacheDir: path.join(root, '.cache', 'hsk3'), log })).toString('utf8').trim().split('\n');
  const characters = new Map(lines.map((line) => JSON.parse(line)).map((item) => [item.character, item]));

  const wanted = new Set();
  for (const level of LEVELS) for (const char of Object.keys(await readJson(path.join(outDir, `strokes-${level}.json`)))) wanted.add(char);

  const chars = {};
  for (const char of wanted) {
    const entry = characters.get(char);
    if (entry) chars[char] = describeCharacter(entry, characters);
  }
  const text = JSON.stringify({ chars });
  if (hasForbiddenPunctuation(text) || /[\u2FF0-\u2FFB？]/.test(text)) throw new Error('a character entry still contains layout symbols or dashes');

  await writeFile(path.join(outDir, 'char-etymology.json'), text);
  await addExtras(outDir, ['char-etymology.json']);
  const typed = Object.values(chars).filter((item) => item.type).length;
  log(`${Object.keys(chars).length} of ${wanted.size} characters, ${typed} with a recorded origin, ${(text.length / 1024).toFixed(0)} KB`);

  if (process.argv.includes('--starter')) {
    const starter = await readJson(path.join(starterDir, 'strokes.json'));
    const subset = Object.fromEntries(Object.keys(starter).map((char) => [char, chars[char]]));
    await writeFile(path.join(starterDir, 'char-etymology.json'), `${JSON.stringify({ chars: subset })}\n`);
    log(`starter subset: ${Object.keys(subset).length} characters`);
  }
}

main().catch((error) => {
  console.warn(`[etymology] warning: ${error instanceof Error ? error.message : error}`);
  console.warn('[etymology] The app will show the committed starter subset only.');
});
