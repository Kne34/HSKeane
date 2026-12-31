import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDrill, buildMock, isWeak, maximumScore, mockItems, pagesOf, passMark, timeLimit, wordsInScope } from '../src/lib/exam/build';
import { pickDistractors } from '../src/lib/exam/distractors';
import { conciseGloss, sharesMeaning } from '../src/lib/exam/gloss';
import { allowedMistakes, isAnswered, isCorrect, missedQuestions, NOT_WRITTEN, scoreMock, summarise } from '../src/lib/exam/grade';
import type { MockConfig, Question, Response, SectionId, SessionRecord } from '../src/lib/exam/model';
import { pinyinParts, plainText } from '../src/lib/exam/ruby';
import { WordBook, type ExamLibrary, type ExamSeed } from '../src/lib/exam/sources';
import { toneOptions, withTone } from '../src/lib/exam/tones';
import { toneOf } from '../src/lib/pinyin';
import type { HskLevel, StrokeData, Word } from '../src/types';
import { makeRecord, makeWord } from './fixtures';

const read = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const seed = read<ExamSeed>('src/data/hskExamSeed.json');
const starter = read<{ words: Word[] }>('public/starter/words.json').words;
const strokes = read<Record<string, StrokeData>>('public/starter/strokes.json');
const LEVELS: readonly HskLevel[] = [1, 2, 3, 4, 5];

function seeded(start: number): () => number {
  let state = start;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const library: ExamLibrary = { book: new WordBook(starter), seed, sentences: [], canListen: true, strokeCount: (char) => strokes[char]?.strokes.length ?? null };

const question = (id: string, section: SectionId): Question => ({ id, kind: 'judge', section, level: 1, answer: 1, wordIds: [] });

function paper(counts: Record<SectionId, [correct: number, total: number]>): { questions: Question[]; responses: Record<string, Response> } {
  const questions: Question[] = [];
  const responses: Record<string, Response> = {};
  for (const [section, [correct, total]] of Object.entries(counts) as [SectionId, [number, number]][]) {
    for (let index = 0; index < total; index += 1) {
      const id = `${section}-${index}`;
      questions.push(question(id, section));
      responses[id] = index < correct ? 1 : 0;
    }
  }
  return { questions, responses };
}

describe('scoring', () => {
  it('uses 200 points with a pass mark of 120 for levels 1 and 2', () => {
    for (const level of [1, 2] as const) {
      expect([maximumScore(level), passMark(level)]).toEqual([200, 120]);
      const { questions, responses } = paper({ listening: [6, 10], reading: [6, 10], writing: [0, 0] });
      expect(scoreMock(level, questions, responses)).toMatchObject({ total: 120, maximum: 200, passed: true });
    }
  });

  it('uses 300 points with a pass mark of 180 for levels 3 to 5', () => {
    for (const level of [3, 4, 5] as const) {
      expect([maximumScore(level), passMark(level)]).toEqual([300, 180]);
      const pass = paper({ listening: [10, 10], reading: [8, 10], writing: [0, 10] });
      expect(scoreMock(level, pass.questions, pass.responses)).toMatchObject({ total: 180, passed: true });
      const fail = paper({ listening: [10, 10], reading: [7, 10], writing: [0, 10] });
      expect(scoreMock(level, fail.questions, fail.responses)).toMatchObject({ total: 170, passed: false });
    }
  });

  it('reports the extra writing section at levels 1 and 2 without counting it', () => {
    const { questions, responses } = paper({ listening: [5, 10], reading: [5, 10], writing: [5, 5] });
    const score = scoreMock(2, questions, responses);
    expect(score).toMatchObject({ total: 100, maximum: 200, passed: false });
    expect(score.sections.find((item) => item.section === 'writing')).toMatchObject({ score: 100, counted: false });
  });

  it('counts unanswered questions as wrong', () => {
    const { questions } = paper({ listening: [0, 5], reading: [0, 5], writing: [0, 0] });
    expect(scoreMock(1, questions, {}).total).toBe(0);
    expect(missedQuestions(questions, {})).toHaveLength(10);
  });

  it('averages results across sessions', () => {
    const record = (patch: Partial<SessionRecord>): SessionRecord => ({ id: 'x', kind: 'mock', finishedAt: 1, duration: 1, level: 1, label: '', items: 10, graded: 10, correct: 5, sections: [], ...patch });
    const summary = summarise([
      record({ id: 'a', finishedAt: 5, passed: true, correct: 8, sections: [{ section: 'listening', correct: 4, total: 5, score: 80, counted: true }] }),
      record({ id: 'b', finishedAt: 9, passed: false, correct: 4, sections: [{ section: 'listening', correct: 2, total: 5, score: 40, counted: true }] }),
      record({ id: 'c', kind: 'practice', correct: 6 }),
      record({ id: 'd', kind: 'learn', finishedAt: 99, correct: 0 }),
    ]);
    expect(summary).toMatchObject({ quizzes: 3, mocks: 2, passRate: 50, accuracy: 60, sections: [{ section: 'listening', average: 60 }] });
    expect(summary.latest?.id).toBe('b');
  });
});

describe('answer choices', () => {
  it('trims long dictionary glosses to one or two meanings', () => {
    expect(conciseGloss(['(of a contagious disease etc.) to spread; to propagate'])).toBe('to spread; to propagate');
    expect(conciseGloss(['fig. to be at a loss; lit. to have no road'])).toBe('to be at a loss; to have no road');
    expect(conciseGloss(['to help; to assist; to aid; to support'])).toBe('to help; to assist');
    expect(conciseGloss(['(classifier)', 'to give sb sth'])).toBe('to give someone something');
    const long = conciseGloss(['network (computing, telecommunications, transport etc.); a very long second meaning that will not fit']);
    expect(long).toBe('network');
    expect(conciseGloss(['a remarkably extended single definition without any separators at all']).length).toBeLessThanOrEqual(38);
  });

  it('gives every starter word a short label without brackets', () => {
    for (const word of starter) {
      const gloss = conciseGloss(word.meanings);
      expect(gloss.length).toBeGreaterThan(0);
      expect(gloss.length).toBeLessThanOrEqual(38);
      expect(gloss).not.toMatch(/[()[\]]|\bfig\./);
    }
  });

  it('spots synonyms', () => {
    expect(sharesMeaning(['happy; glad'], ['to feel happy'])).toBe(true);
    expect(sharesMeaning(['to help'], ['to look'])).toBe(false);
  });

  it('never offers a synonym, a homophone or the same word twice', () => {
    const target = makeWord('高兴', 'gāo xìng', ['happy; glad']);
    const words = [
      target,
      makeWord('快乐', 'kuài lè', ['happy; cheerful']),
      makeWord('开心', 'kāi xīn', ['to feel happy']),
      makeWord('高姓', 'gāo xìng', ['a family name']),
      makeWord('漂亮', 'piào liang', ['pretty; beautiful']),
      makeWord('美丽', 'měi lì', ['beautiful']),
      makeWord('安静', 'ān jìng', ['quiet']),
      makeWord('干净', 'gān jìng', ['clean']),
      makeWord('容易', 'róng yì', ['easy']),
    ];
    for (let start = 1; start < 60; start += 1) {
      const chosen = pickDistractors(target, words, 3, seeded(start)).map((word) => word.hanzi);
      expect(chosen).toHaveLength(3);
      expect(new Set(chosen).size).toBe(3);
      for (const banned of ['高兴', '快乐', '开心', '高姓']) expect(chosen).not.toContain(banned);
      expect(chosen.includes('漂亮') && chosen.includes('美丽')).toBe(false);
    }
  });

  it('prefers the same level, then falls back when the level is too small', () => {
    const target = makeWord('山', 'shān', ['mountain'], 2);
    const near = [makeWord('水', 'shuǐ', ['water'], 2), makeWord('火', 'huǒ', ['fire'], 2), makeWord('花', 'huā', ['flower'], 2)];
    const far = [makeWord('船', 'chuán', ['boat'], 5), makeWord('桥', 'qiáo', ['bridge'], 5)];
    expect(pickDistractors(target, [...near, ...far], 3, seeded(3)).every((word) => word.hskLevel === 2)).toBe(true);
    expect(pickDistractors(target, [near[0] as Word, ...far], 3, seeded(3))).toHaveLength(3);
  });

  it('builds tone options from the same syllables only', () => {
    expect(withTone('mǎ', 1)).toBe('mā');
    expect(withTone('liú', 4)).toBe('liù');
    expect(withTone('nǚ', 2)).toBe('nǘ');
    expect(withTone('kǒu', 1)).toBe('kōu');
    const plain = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    for (let start = 1; start < 40; start += 1) {
      const options = toneOptions('mǎ shàng', ['mā shàng'], seeded(start));
      expect(options).toHaveLength(3);
      expect(new Set([...options, 'mǎ shàng', 'mā shàng']).size).toBe(5);
      expect(options.every((option) => plain(option) === 'ma shang')).toBe(true);
    }
    for (let start = 1; start < 40; start += 1) {
      for (const option of toneOptions('shuǐ guǒ', [], seeded(start), true)) expect(option.split(' ').map(toneOf)).not.toEqual([3, 3]);
    }
  });
});

describe('grading', () => {
  const order: Question = {
    id: 'o', kind: 'order', section: 'writing', level: 1, answer: 0, wordIds: [], end: '。',
    tiles: [['去|qù'], ['我|wǒ'], ['学校|xué xiào'], ['明天|míng tiān']],
    accepted: ['我明天去学校', '明天我去学校'],
  };

  it('accepts the canonical order and every listed alternate', () => {
    expect(isCorrect(order, [1, 3, 0, 2])).toBe(true);
    expect(isCorrect(order, [3, 1, 0, 2])).toBe(true);
    expect(isCorrect(order, [0, 1, 2, 3])).toBe(false);
    expect(isCorrect(order, [1, 3, 0])).toBe(false);
    expect(isAnswered(order, [1, 3, 0])).toBe(false);
    expect(isAnswered(order, [1, 3, 0, 2])).toBe(true);
    expect(isCorrect(order, undefined)).toBe(false);
  });

  it('allows a few missed strokes when writing', () => {
    const drawn: Question = { id: 'c', kind: 'character', section: 'writing', level: 1, answer: 0, wordIds: [], char: '学', strokes: 8 };
    expect(allowedMistakes(8)).toBe(2);
    expect(allowedMistakes(1)).toBe(1);
    expect(isCorrect(drawn, 2)).toBe(true);
    expect(isCorrect(drawn, 3)).toBe(false);
    expect(isCorrect(drawn, NOT_WRITTEN)).toBe(false);
  });
});

describe('mock exams', () => {
  const lengths = [15, 30, 45] as const;

  it('fills every section at every level and length', () => {
    for (const level of LEVELS) {
      for (const length of lengths) {
        const config: MockConfig = { mode: 'mock', level, length, pinyin: false, extraWriting: false };
        const counts = mockItems(config);
        expect(counts.listening + counts.reading + counts.writing).toBe(length);
        expect(counts.writing > 0).toBe(level >= 3);
        expect(timeLimit(config)).toBeGreaterThanOrEqual(length * 0.75);
      }
      const mini = buildMock({ mode: 'mock', level, length: 15, pinyin: false, extraWriting: false }, library, seeded(level));
      expect(mini, `level ${level}`).toHaveLength(15);
      expect(new Set(mini.map((item) => item.id)).size).toBe(15);
    }
  });

  it('keeps shared banks on one page', () => {
    const questions = buildMock({ mode: 'mock', level: 3, length: 30, pinyin: false, extraWriting: false }, library, seeded(9));
    const pages = pagesOf(questions);
    expect(pages.flat()).toEqual(questions.map((_, index) => index));
    const bank = pages.find((page) => questions[page[0] ?? 0]?.kind === 'bank');
    expect(bank).toHaveLength(5);
  });

  it('still builds a paper when the seed bank is missing', () => {
    const questions = buildMock({ mode: 'mock', level: 1, length: 15, pinyin: true, extraWriting: false }, { ...library, seed: {} }, seeded(4));
    expect(questions.length).toBeGreaterThan(8);
  });
});

describe('drills', () => {
  it('needs four words', () => {
    expect(buildDrill({ scope: 'saved', focus: 'mixed', length: 10 }, starter.slice(0, 3), library)).toEqual([]);
    expect(buildDrill({ scope: 'saved', focus: 'mixed', length: 10 }, starter.slice(0, 4), library).length).toBeGreaterThan(3);
  });

  it('gives each choice question one right answer and no repeated option', () => {
    for (const focus of ['mixed', 'listening', 'reading', 'writing', 'tone'] as const) {
      for (let start = 1; start < 12; start += 1) {
        for (const item of buildDrill({ scope: 'all', focus, length: 20 }, starter, library, seeded(start))) {
          if (!item.options) continue;
          const labels = item.options.map((option) => (option.tokens ? plainText(option.tokens) : (option.text ?? option.pinyin ?? '')));
          expect(new Set(labels).size, `${item.id} ${labels.join(' ')}`).toBe(labels.length);
          expect(item.answer).toBeGreaterThanOrEqual(0);
          expect(item.answer).toBeLessThan(labels.length);
        }
      }
    }
  });

  it('falls back to choosing a character when stroke data is missing', () => {
    const items = buildDrill({ scope: 'saved', focus: 'writing', length: 5 }, starter, { ...library, seed: {}, strokeCount: () => null }, seeded(2));
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.kind).toBe('character');
      expect(item.options).toHaveLength(4);
      expect(plainText(item.options?.[item.answer]?.tokens ?? [])).toBe(item.char);
    }
  });

  it('finds due and weak words', () => {
    expect(isWeak(undefined, 100)).toBe(false);
    expect(isWeak(makeRecord('a', { due: 50 }), 100)).toBe(true);
    expect(isWeak(makeRecord('a', { due: 500, lapses: 2, interval: 3 }), 100)).toBe(true);
    expect(isWeak(makeRecord('a', { due: 500, interval: 30, lapses: 2 }), 100)).toBe(false);
    const saved = starter[0] as Word;
    const context = { words: starter, records: new Map([[saved.id, makeRecord(saved.id)]]), bookmarks: new Set([saved.id]), now: 100 };
    expect(wordsInScope('saved', context)).toEqual([saved]);
    expect(wordsInScope('weak', context)).toEqual([saved]);
    expect(wordsInScope(2, context)).toHaveLength(10);
  });
});

describe('seed bank', () => {
  it('holds at least one complete mini set for each level', () => {
    for (const level of LEVELS) {
      const set = seed[`${level}`];
      expect(set.dialogues.length).toBeGreaterThanOrEqual(5);
      expect(set.replies.length).toBeGreaterThanOrEqual(5);
      expect(set.judgments.length).toBeGreaterThanOrEqual(5);
      expect(set.banks.length).toBeGreaterThanOrEqual(1);
      expect(set.orders.length).toBeGreaterThanOrEqual(3);
      if (level >= 3) expect(set.passages?.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('is internally consistent', () => {
    for (const set of Object.values(seed)) {
      for (const bank of set.banks) {
        const words = [...bank.items.map((item) => item.line[item.blank]), bank.extra];
        expect(new Set(words).size).toBe(6);
        expect(words.every((word) => word?.includes('|'))).toBe(true);
      }
      for (const order of set.orders) for (const alternate of order.alternates) expect([...alternate].sort()).toEqual(order.tiles.map((_, index) => index));
      for (const item of [...set.dialogues, ...(set.passages ?? [])]) expect(new Set(item.options.map(plainText)).size).toBe(4);
    }
  });

  it('gives every character a syllable', () => {
    const lines: string[][] = [];
    const visit = (value: unknown): void => {
      if (Array.isArray(value) && value.every((item) => typeof item === 'string')) lines.push(value as string[]);
      else if (value && typeof value === 'object') Object.values(value).forEach(visit);
    };
    visit(seed);
    for (const token of lines.flat().filter((item) => item.includes('|'))) {
      const [hanzi = '', pinyin = ''] = token.split('|');
      const count = [...hanzi].length;
      expect([count, count - (hanzi.match(/儿/g)?.length ?? 0)], token).toContain(pinyin.split(' ').length);
    }
    expect(pinyinParts(['我|wǒ', '叫|jiào', '李明|Lǐ Míng', '。']).join('')).toBe('wǒ jiào Lǐ Míng.');
  });
});
