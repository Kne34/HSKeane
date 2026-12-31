import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { restoreSteps, saveSteps } from '../src/lib/draft';
import { buildTest, minutesFor, timeLimit } from '../src/lib/exam/build';
import { summarise } from '../src/lib/exam/grade';
import type { SessionRecord } from '../src/lib/exam/model';
import { WordBook, type ExamLibrary } from '../src/lib/exam/sources';
import { chunkWords, findPack, learnedIn, levelPacks, nextPack, themePacks, themeWords, updateProgress } from '../src/lib/lessonPacks';
import { buildFromWords, buildReplay, repeatStep, type StepContext } from '../src/lib/session';
import { isEarly, previewIntervals } from '../src/lib/srs';
import { DAY } from '../src/lib/time';
import type { HskLevel, ReviewRecord, Word, WordTheme } from '../src/types';
import { makeRecord, makeWord } from './fixtures';

const starter = (JSON.parse(readFileSync('public/starter/words.json', 'utf8')) as { words: Word[] }).words;
const themes = JSON.parse(readFileSync('src/data/themeSeed.json', 'utf8')) as WordTheme[];
const context: StepContext = { words: starter, canListen: true, canWrite: () => true };
const known = (words: readonly Word[]): Map<string, ReviewRecord> => new Map(words.map((word) => [word.id, makeRecord(word.id)]));
const many = (count: number, level: HskLevel): Word[] => Array.from({ length: count }, (_, index) => ({ ...makeWord('字', 'zì', [`meaning ${index}`], level), id: `w${level}-${index}` }));

describe('learn packs', () => {
  it('splits a level into packs of ten in study order', () => {
    const words = [...many(34, 2), ...many(5, 3)];
    const packs = levelPacks(words, 2);
    expect(packs.map((pack) => pack.words.length)).toEqual([10, 10, 14]);
    expect(packs.flatMap((pack) => pack.words)).toEqual(words.slice(0, 34));
    expect(packs[0]).toMatchObject({ id: 'level-2-01', title: 'HSK 2 Pack 1', level: 2 });
  });

  it('never leaves a tiny last pack', () => {
    expect(chunkWords([...Array(31).keys()]).map((chunk) => chunk.length)).toEqual([10, 10, 11]);
    expect(chunkWords([...Array(36).keys()]).map((chunk) => chunk.length)).toEqual([10, 10, 10, 6]);
    expect(chunkWords([1, 2])).toEqual([[1, 2]]);
    expect(chunkWords([])).toEqual([]);
  });

  it('suggests the first pack with unseen words', () => {
    const packs = levelPacks(many(30, 1), 1);
    expect(nextPack(packs, new Map())?.number).toBe(1);
    const records = known(packs[0]?.words ?? []);
    expect(learnedIn(packs[0] as (typeof packs)[number], records)).toBe(10);
    expect(nextPack(packs, records)?.number).toBe(2);
    expect(nextPack(packs, known(packs.flatMap((pack) => pack.words)))).toBeNull();
  });

  it('finds a pack by its id', () => {
    expect(findPack('level-1-01', starter, themes)?.words).toHaveLength(10);
    expect(findPack('level-1-99', starter, themes)).toBeNull();
    expect(findPack('theme-nothing-01', starter, themes)).toBeNull();
    expect(findPack('broken', starter, themes)).toBeNull();
  });
});

describe('themes', () => {
  it('has twenty themes with their own names and no repeated word inside one', () => {
    expect(themes).toHaveLength(20);
    expect(new Set(themes.map((theme) => theme.id)).size).toBe(20);
    for (const theme of themes) {
      expect(theme.id).toMatch(/^[a-z]+$/);
      expect(new Set(theme.words).size, theme.id).toBe(theme.words.length);
      expect(theme.words.length).toBeGreaterThanOrEqual(30);
    }
  });

  it('puts easier words first and honours a chosen reading', () => {
    const theme: WordTheme = { id: 'demo', title: 'Demo', hanzi: '示例', words: ['山', '只|zhī', '水'] };
    const words = [makeWord('水', 'shuǐ', ['water'], 1), makeWord('只', 'zhǐ', ['only'], 2), makeWord('只', 'zhī', ['measure word'], 2), makeWord('山', 'shān', ['mountain'], 3)];
    expect(themeWords(theme, words).map((word) => word.pinyin)).toEqual(['shuǐ', 'zhī', 'shān']);
    expect(themePacks(theme, words)[0]).toMatchObject({ id: 'theme-demo-01', title: 'Demo 1' });
  });
});

describe('replaying words', () => {
  const words = starter.slice(0, 10);

  it('introduces unseen words and reviews the others', () => {
    const steps = buildFromWords(words, known(words.slice(0, 4)), context);
    const introduced = steps.filter((step) => step.kind === 'discover').map((step) => step.word.id);
    expect(introduced).toEqual(words.slice(4).map((word) => word.id));
    expect(new Set(steps.map((step) => step.word.id)).size).toBe(10);
  });

  it('tests every known word twice without introducing it again', () => {
    const steps = buildFromWords(words, known(words), context);
    expect(steps.some((step) => step.kind === 'discover')).toBe(false);
    for (const word of words) {
      expect(steps.filter((step) => step.word.id === word.id && step.kind === 'quiz')).toHaveLength(1);
      expect(steps.filter((step) => step.word.id === word.id && step.kind === 'recall')).toHaveLength(1);
    }
  });

  it('works with a single missed word', () => {
    const steps = buildReplay(words.slice(0, 1), context);
    expect(steps.map((step) => step.kind)).toEqual(['quiz', 'recall']);
  });
});

describe('unfinished sessions', () => {
  const byId = new Map(starter.map((word) => [word.id, word]));

  it('restores every card exactly, including repeats', () => {
    const steps = buildFromWords(starter.slice(0, 6), new Map(), context);
    const recall = steps.findIndex((step) => step.kind === 'recall');
    const changed = repeatStep(steps, recall);
    const saved = JSON.parse(JSON.stringify(saveSteps(changed)));
    expect(restoreSteps(saved, byId)).toEqual(changed);
  });

  it('is dropped when a word no longer exists', () => {
    const saved = saveSteps(buildReplay(starter.slice(0, 3), context));
    expect(restoreSteps(saved, new Map())).toBeNull();
  });
});

describe('pack results', () => {
  it('keeps the best score and the words still missed', () => {
    const first = updateProgress(undefined, { packId: 'p', studied: ['a', 'b', 'c'], missed: ['a', 'b'] }, 1);
    expect(first).toEqual({ id: 'p', sessions: 1, tests: 0, best: null, missed: ['a', 'b'], studiedAt: 1 });
    const tested = updateProgress(first, { packId: 'p', studied: ['a', 'c'], missed: ['c'], score: 50 }, 2);
    expect(tested).toMatchObject({ tests: 1, sessions: 1, best: 50, missed: ['b', 'c'] });
    expect(updateProgress(tested, { packId: 'p', studied: ['a', 'b', 'c'], missed: [], score: 40 }, 3)).toMatchObject({ best: 50, tests: 2, missed: [] });
  });

  it('asks one question for every word in the pack', () => {
    const library: ExamLibrary = { book: new WordBook(starter), seed: {}, sentences: [], canListen: true, strokeCount: () => null };
    for (const canListen of [true, false]) {
      const questions = buildTest(starter.slice(0, 10), { ...library, canListen });
      expect(new Set(questions.map((question) => question.target))).toEqual(new Set(starter.slice(0, 10).map((word) => word.id)));
      expect(questions).toHaveLength(10);
      expect(questions.some((question) => question.section === 'listening')).toBe(canListen);
    }
  });
});

describe('early reviews', () => {
  const now = 100 * DAY;
  const record = makeRecord('a', { due: now + 5 * DAY, interval: 6, repetitions: 2 });

  it('are recognised only for words with a settled interval', () => {
    expect(isEarly(undefined, now)).toBe(false);
    expect(isEarly(record, now)).toBe(true);
    expect(isEarly({ ...record, due: now }, now)).toBe(false);
    expect(isEarly({ ...record, repetitions: 0 }, now)).toBe(false);
  });

  it('show the existing date instead of a longer interval', () => {
    expect(previewIntervals(record, now)).toMatchObject({ hard: 5, good: 5, easy: 5 });
    expect(previewIntervals(record).good).toBeGreaterThan(6);
  });
});

describe('retakes', () => {
  it('keep the original time limit', () => {
    for (const level of [1, 3, 5] as const) for (const length of [15, 30, 45] as const) expect(minutesFor(level, length)).toBe(timeLimit({ level, length, extraWriting: false }));
  });

  it('do not raise the averages', () => {
    const base: SessionRecord = { id: 'a', kind: 'mock', finishedAt: 1, duration: 1, level: 1, label: '', items: 10, graded: 10, correct: 4, sections: [], passed: false };
    const summary = summarise([base, { ...base, id: 'b', finishedAt: 2, correct: 10, passed: true, retake: true }]);
    expect(summary).toMatchObject({ quizzes: 2, retakes: 1, passRate: 0, accuracy: 40 });
  });
});
