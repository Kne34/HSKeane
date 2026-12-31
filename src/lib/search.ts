import type { HskLevel, Word } from '../types';
import { normalisePinyin } from './pinyin';

interface IndexedWord {
  word: Word;
  pinyin: string;
  initials: string;
  english: string;
}

export interface SearchQuery {
  text: string;
  level: HskLevel | null;
  only?: ReadonlySet<string> | null;
}

const HAN = /\p{Script=Han}/u;

export class WordIndex {
  private readonly entries: IndexedWord[];

  constructor(words: readonly Word[]) {
    this.entries = words
      .map((word) => ({
        word,
        pinyin: normalisePinyin(word.pinyinPlain),
        initials: word.pinyinPlain
          .split(' ')
          .map((syllable) => syllable.charAt(0))
          .join(''),
        english: word.meanings.join('; ').toLowerCase(),
      }))
      .sort((a, b) => a.pinyin.localeCompare(b.pinyin) || a.word.hskLevel - b.word.hskLevel);
  }

  search({ text, level, only }: SearchQuery): Word[] {
    const trimmed = text.trim();
    const pool = this.entries.filter(
      (entry) => (level === null || entry.word.hskLevel === level) && (!only || only.has(entry.word.id)),
    );
    if (!trimmed) return pool.map((entry) => entry.word);

    const score = HAN.test(trimmed) ? scoreHanzi(trimmed.replace(/\s/g, '')) : scoreLatin(trimmed);
    return pool
      .map((entry) => ({ word: entry.word, points: score(entry) }))
      .filter((item) => item.points > 0)
      .sort((a, b) => b.points - a.points || a.word.hskLevel - b.word.hskLevel || a.word.hanzi.length - b.word.hanzi.length)
      .map((item) => item.word);
  }
}

const scoreHanzi =
  (query: string) =>
  ({ word }: IndexedWord): number => {
    if (word.hanzi === query) return 100;
    if (word.hanzi.startsWith(query)) return 80;
    if (word.hanzi.includes(query)) return 60;
    return 0;
  };

function scoreLatin(query: string): (entry: IndexedWord) => number {
  const pinyin = normalisePinyin(query);
  const english = query.toLowerCase().replace(/\s+/g, ' ');
  const escaped = english.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exactSense = new RegExp(`(?:^|; )(?:to |the |an? )?${escaped}(?:$|;| \\()`);
  const wholeWord = new RegExp(`\\b${escaped}\\b`);
  const wordStart = new RegExp(`\\b${escaped}`);

  return (entry) => {
    let points = 0;
    if (pinyin) {
      if (entry.pinyin === pinyin) points = 90;
      else if (entry.pinyin.startsWith(pinyin)) points = 70;
      else if (pinyin.length > 1 && entry.initials === pinyin) points = 40;
      else if (pinyin.length > 3 && entry.pinyin.includes(pinyin)) points = 30;
    }
    if (exactSense.test(entry.english)) points = Math.max(points, 88);
    else if (wholeWord.test(entry.english)) points = Math.max(points, 65);
    else if (english.length > 2 && wordStart.test(entry.english)) points = Math.max(points, 35);
    return points;
  };
}
