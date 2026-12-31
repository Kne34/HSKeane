import type { HskLevel, PackProgress, ReviewRecord, Word, WordTheme } from '../types';

export const PACK_SIZE = 10;
const SMALLEST_PACK = 5;
export const TEST_GOAL = 80;

export interface LessonPack {
  id: string;
  title: string;
  number: number;
  level: HskLevel | null;
  words: readonly Word[];
}

export function chunkWords<T>(items: readonly T[], size = PACK_SIZE): T[][] {
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += size) chunks.push(items.slice(start, start + size));
  const last = chunks.at(-1);
  if (chunks.length > 1 && last && last.length < SMALLEST_PACK) {
    chunks.pop();
    chunks.at(-1)?.push(...last);
  }
  return chunks;
}

const two = (value: number): string => String(value).padStart(2, '0');

export function levelPacks(words: readonly Word[], level: HskLevel): LessonPack[] {
  return chunkWords(words.filter((word) => word.hskLevel === level)).map((group, index) => ({
    id: `level-${level}-${two(index + 1)}`,
    title: `HSK ${level} Pack ${index + 1}`,
    number: index + 1,
    level,
    words: group,
  }));
}

export function themeWords(theme: WordTheme, words: readonly Word[]): Word[] {
  const wanted = new Map(theme.words.map((entry) => [entry.split('|')[0] ?? '', entry.split('|')[1]]));
  const found = new Map<string, Word>();
  for (const word of words) {
    if (!wanted.has(word.hanzi) || found.has(word.hanzi)) continue;
    const reading = wanted.get(word.hanzi);
    if (!reading || reading === word.pinyin) found.set(word.hanzi, word);
  }
  return [...found.values()].sort((a, b) => a.hskLevel - b.hskLevel);
}

export function themePacks(theme: WordTheme, words: readonly Word[]): LessonPack[] {
  return chunkWords(themeWords(theme, words)).map((group, index) => ({
    id: `theme-${theme.id}-${two(index + 1)}`,
    title: `${theme.title} ${index + 1}`,
    number: index + 1,
    level: null,
    words: group,
  }));
}

export function findPack(id: string, words: readonly Word[], themes: readonly WordTheme[]): LessonPack | null {
  const [, kind, group] = /^(level|theme)-(.+)-\d+$/.exec(id) ?? [];
  if (kind === 'level') return levelPacks(words, Number(group) as HskLevel).find((pack) => pack.id === id) ?? null;
  const theme = themes.find((item) => item.id === group);
  return theme ? (themePacks(theme, words).find((pack) => pack.id === id) ?? null) : null;
}

export const learnedIn = (pack: Pick<LessonPack, 'words'>, records: ReadonlyMap<string, ReviewRecord>): number =>
  pack.words.filter((word) => records.has(word.id)).length;

export const nextPack = (packs: readonly LessonPack[], records: ReadonlyMap<string, ReviewRecord>): LessonPack | null =>
  packs.find((pack) => learnedIn(pack, records) < pack.words.length) ?? null;

export interface PackResult {
  packId: string;
  studied: readonly string[];
  missed: readonly string[];
  score?: number;
}

export function updateProgress(current: PackProgress | undefined, { packId, studied, missed, score }: PackResult, now: number): PackProgress {
  const wrong = new Set(missed);
  const open = (current?.missed ?? []).filter((id) => !studied.includes(id));
  return {
    id: packId,
    sessions: (current?.sessions ?? 0) + (score === undefined ? 1 : 0),
    tests: (current?.tests ?? 0) + (score === undefined ? 0 : 1),
    best: score === undefined ? (current?.best ?? null) : Math.max(score, current?.best ?? 0),
    missed: [...open, ...wrong],
    studiedAt: now,
  };
}
