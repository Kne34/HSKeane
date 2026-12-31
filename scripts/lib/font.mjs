import { writeFile } from 'node:fs/promises';
import subsetFont from 'subset-font';

const EXTRA = '，。？！、：；“”（）《》…';

export async function writeHanziFont(source, glyphs, target) {
  const subset = await subsetFont(source, [...new Set([...glyphs, ...EXTRA])].join(''), { targetFormat: 'woff2' });
  await writeFile(target, subset);
  return subset.length;
}
