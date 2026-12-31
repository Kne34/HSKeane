import { shuffle, type Random } from '../random';
import { toneOf } from '../pinyin';

const VOWELS: Record<string, string> = { a: 'aāáǎà', e: 'eēéěè', i: 'iīíǐì', o: 'oōóǒò', u: 'uūúǔù', ü: 'üǖǘǚǜ' };
const BASE = new Map(Object.entries(VOWELS).flatMap(([base, row]) => [...row].map((char) => [char, base] as const)));

export function withTone(syllable: string, tone: number): string {
  const letters = [...syllable.normalize('NFC')].map((char) => BASE.get(char) ?? char);
  const vowels = letters.flatMap((char, index) => (VOWELS[char] ? [index] : []));
  if (vowels.length === 0) return syllable;
  const strong = vowels.find((index) => letters[index] === 'a' || letters[index] === 'e') ?? vowels.find((index) => letters[index] === 'o' && letters[index + 1] === 'u') ?? vowels.at(-1);
  if (strong !== undefined && tone >= 1 && tone <= 4) letters[strong] = VOWELS[letters[strong] as string]?.[tone] ?? (letters[strong] as string);
  return letters.join('');
}

const isThird = (syllable: string): boolean => toneOf(syllable) === 3;

export const changesWhenSpoken = (hanzi: string, pinyin: string): boolean =>
  /[一不]/.test(hanzi) || pinyin.split(' ').some((syllable, index, all) => index > 0 && isThird(syllable) && isThird(all[index - 1] ?? ''));

export function toneOptions(pinyin: string, otherReadings: readonly string[], random: Random, spoken = false): string[] {
  const syllables = pinyin.split(' ');
  const excluded = new Set([pinyin, ...otherReadings]);
  const variants = new Set<string>();
  const add = (changed: string[]): void => {
    const text = changed.join(' ');
    if (!excluded.has(text) && !(spoken && changesWhenSpoken('', text))) variants.add(text);
  };
  syllables.forEach((syllable, index) => {
    for (const tone of [1, 2, 3, 4]) if (tone !== toneOf(syllable)) add(syllables.map((item, position) => (position === index ? withTone(item, tone) : item)));
  });
  if (syllables.length > 1) {
    for (let attempt = 0; attempt < 6; attempt += 1) add(syllables.map((syllable) => withTone(syllable, 1 + Math.floor(random() * 4))));
  }
  return shuffle([...variants], random).slice(0, 3);
}
