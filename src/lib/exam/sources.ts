import type { HskLevel, Word } from '../../types';
import type { Line } from './model';
import { splitToken } from './ruby';

export interface ExamSentence {
  id: string;
  level?: HskLevel;
  line: string[];
  english: string;
  order?: { sizes: number[]; alternates: number[][] };
}

interface SeedLine {
  line: string[];
  en: string;
}

export interface LevelSeed {
  dialogues: { id: string; a: SeedLine; b: SeedLine; question: SeedLine; options: string[][]; why: string }[];
  replies: { id: string; prompt: SeedLine; reply: SeedLine }[];
  judgments: { id: string; answer: boolean; text: SeedLine; statement: SeedLine }[];
  banks: { id: string; extra: string; items: { line: string[]; blank: number; en: string }[] }[];
  orders: { id: string; tiles: string[][]; end: string; en: string; alternates: number[][] }[];
  passages?: { id: string; text: SeedLine; options: string[][]; why: string }[];
}

export type ExamSeed = Record<`${HskLevel}`, LevelSeed>;

export const EMPTY_SEED: LevelSeed = { dialogues: [], replies: [], judgments: [], banks: [], orders: [], passages: [] };

export const toLine = (seed: SeedLine): Line => ({ tokens: seed.line, english: seed.en });

export class WordBook {
  readonly words: readonly Word[];
  private readonly byHanzi = new Map<string, Word[]>();

  constructor(words: readonly Word[]) {
    this.words = words;
    for (const word of words) {
      const list = this.byHanzi.get(word.hanzi);
      if (list) list.push(word);
      else this.byHanzi.set(word.hanzi, [word]);
    }
  }

  find(token: string): Word | null {
    const { hanzi, pinyin } = splitToken(token);
    const list = this.byHanzi.get(hanzi);
    if (!list) return null;
    return list.find((word) => word.pinyin.toLowerCase() === pinyin.toLowerCase()) ?? list[0] ?? null;
  }

  readingsOf(hanzi: string): string[] {
    return (this.byHanzi.get(hanzi) ?? []).map((word) => word.pinyin);
  }

  hardest(lines: readonly (readonly string[])[], limit: number): string[] {
    const found = new Map<string, Word>();
    for (const token of lines.flat()) {
      const word = this.find(token);
      if (word) found.set(word.id, word);
    }
    const ranked = [...found.values()].sort((a, b) => b.hskLevel - a.hskLevel || b.hanzi.length - a.hanzi.length);
    const top = ranked[0]?.hskLevel ?? 1;
    return ranked
      .filter((word) => word.hskLevel >= top - 1)
      .slice(0, limit)
      .map((word) => word.id);
  }
}

export interface ExamLibrary {
  book: WordBook;
  seed: Partial<ExamSeed>;
  sentences: readonly ExamSentence[];
  canListen: boolean;
  strokeCount: (char: string) => number | null;
}
