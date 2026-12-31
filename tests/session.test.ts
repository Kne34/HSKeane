import { describe, expect, it } from 'vitest';
import { buildLesson, buildPractice, pickOptions, planLesson, planPractice, repeatStep, type StepContext } from '../src/lib/session';
import type { ReviewRecord, Word } from '../src/types';
import { makeRecord, makeWord } from './fixtures';

const NOW = 1_000_000;
const syllables = ['ba', 'da', 'fa', 'ga', 'ha', 'ka', 'la', 'ma', 'na', 'pa', 'sa', 'ta', 'wa', 'ya', 'za', 'ca'];
const words: Word[] = syllables.map((sound, index) => makeWord(String.fromCodePoint(0x4e00 + index), sound, [`meaning ${index}`]));
const context: StepContext = { words, canListen: true, canWrite: () => true, random: () => 0.42 };
const idOf = (index: number): string => (words[index] as Word).id;

describe('lesson planning', () => {
  it('starts with new words in dataset order', () => {
    const plan = planLesson({ words, records: new Map(), level: 1, size: 7, now: NOW });
    expect(plan.review).toHaveLength(0);
    expect(plan.fresh.map((word) => word.id)).toEqual(words.slice(0, 7).map((word) => word.id));
  });

  it('keeps room for new words when many reviews are due', () => {
    const records = new Map<string, ReviewRecord>(words.slice(0, 10).map((word) => [word.id, makeRecord(word.id)]));
    const plan = planLesson({ words, records, level: 1, size: 5, now: NOW });
    expect(plan.review).toHaveLength(3);
    expect(plan.fresh).toHaveLength(2);
  });

  it('fills the session with early reviews when nothing else is left', () => {
    const records = new Map(words.map((word) => [word.id, makeRecord(word.id, { due: NOW + 1000 })]));
    const plan = planLesson({ words, records, level: 1, size: 6, now: NOW });
    expect(plan.fresh).toHaveLength(0);
    expect(plan.review).toHaveLength(6);
  });
});

describe('session steps', () => {
  it('introduces, quizzes and recalls every new word, with writing in between', () => {
    const plan = planLesson({ words, records: new Map(), level: 1, size: 6, now: NOW });
    const steps = buildLesson(plan, context);
    for (const word of plan.fresh) {
      const kinds = steps.filter((step) => step.word.id === word.id).map((step) => step.kind);
      expect(kinds[0]).toBe('discover');
      expect(kinds).toContain('quiz');
      expect(kinds.at(-1)).toBe('recall');
    }
    expect(steps.filter((step) => step.kind === 'write')).toHaveLength(2);
    expect(new Set(steps.map((step) => step.key)).size).toBe(steps.length);
  });

  it('uses reading questions without a voice', () => {
    const steps = buildPractice(words.slice(0, 5), 'listening', { ...context, canListen: false });
    expect(steps.every((step) => step.kind === 'quiz' && step.quiz === 'read-meaning')).toBe(true);
  });

  it('never plays a word whose reading a voice could get wrong', () => {
    const risky = { ...(words[0] as Word), ambiguousAudio: true };
    const [step] = buildPractice([risky], 'listening', context);
    expect(step?.kind === 'quiz' && step.quiz).toBe('read-meaning');
    const picked = planPractice({ words: [risky, ...words.slice(1)], records: new Map(), level: 1, size: 5, now: NOW }, 'listening', () => 0.5);
    expect(picked.some((word) => word.ambiguousAudio)).toBe(false);
  });

  it('offers four different answers including the right one', () => {
    const target = words[3] as Word;
    const options = pickOptions(target, words, () => 0.3);
    expect(options).toHaveLength(4);
    expect(options.map((word) => word.id)).toContain(target.id);
    expect(new Set(options.map((word) => word.meanings[0])).size).toBe(4);
  });

  it('brings a forgotten card back a few steps later, up to three times', () => {
    let steps = buildPractice(words.slice(0, 5), 'flashcards', context);
    steps = repeatStep(steps, 0);
    expect(steps).toHaveLength(6);
    expect(steps[4]?.word.id).toBe(idOf(0));
    steps = repeatStep(steps, 4);
    steps = repeatStep(steps, 6);
    const last = steps.length - 1;
    expect(repeatStep(steps, last).length).toBeLessThanOrEqual(steps.length + 1);
    expect(steps.filter((step) => step.word.id === idOf(0)).length).toBeLessThanOrEqual(4);
  });
});
