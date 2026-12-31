import type { HskLevel, ReviewRecord, Word } from '../types';
import { shuffle, type Random } from './random';

export type SessionMode = 'lesson' | 'flashcards' | 'listening' | 'writing';

export type QuizKind = 'listen-meaning' | 'listen-hanzi' | 'read-meaning';

export type SessionStep =
  | { kind: 'discover'; key: string; word: Word }
  | { kind: 'recall'; key: string; word: Word; attempt: number }
  | { kind: 'write'; key: string; word: Word }
  | { kind: 'quiz'; key: string; word: Word; quiz: QuizKind; options: Word[] };

export interface LessonPlan {
  fresh: Word[];
  review: Word[];
}

export interface PlanInput {
  words: readonly Word[];
  records: ReadonlyMap<string, ReviewRecord>;
  level: HskLevel;
  size: number;
  now: number;
}

const REVIEW_SHARE = 0.6;
const GROUP_SIZE = 3;

export function planLesson({ words, records, level, size, now }: PlanInput): LessonPlan {
  const known = words
    .map((word) => ({ word, record: records.get(word.id) }))
    .filter((item): item is { word: Word; record: ReviewRecord } => item.record !== undefined)
    .sort((a, b) => a.record.due - b.record.due);
  const due = known.filter((item) => item.record.due <= now).map((item) => item.word);
  const unseen = words.filter((word) => word.hskLevel === level && !records.has(word.id));

  const reviewCount = Math.min(due.length, unseen.length > 0 ? Math.ceil(size * REVIEW_SHARE) : size);
  const fresh = unseen.slice(0, size - reviewCount);
  const review = due.slice(0, size - fresh.length);

  if (fresh.length + review.length < size) {
    const chosen = new Set(review.map((word) => word.id));
    const early = known.map((item) => item.word).filter((word) => !chosen.has(word.id));
    review.push(...early.slice(0, size - fresh.length - review.length));
  }
  return { fresh, review };
}

export function planPractice({ words, records, level, size, now }: PlanInput, mode: SessionMode, random: Random = Math.random): Word[] {
  const known = words
    .filter((word) => records.has(word.id))
    .sort((a, b) => (records.get(a.id)?.due ?? now) - (records.get(b.id)?.due ?? now));
  const usable = mode === 'listening' ? known.filter((word) => !word.ambiguousAudio) : known;
  if (mode === 'flashcards') return usable.slice(0, size);
  const pool = usable.slice(0, size * 3);
  const picked = shuffle(pool, random).slice(0, size);
  if (picked.length < size) {
    const chosen = new Set(picked.map((word) => word.id));
    const extra = words.filter(
      (word) => word.hskLevel === level && !chosen.has(word.id) && !(mode === 'listening' && word.ambiguousAudio),
    );
    picked.push(...extra.slice(0, size - picked.length));
  }
  return picked;
}

export function pickOptions(target: Word, words: readonly Word[], random: Random = Math.random): Word[] {
  const meaning = target.meanings[0];
  const candidates = words.filter(
    (word) =>
      word.id !== target.id &&
      word.hanzi !== target.hanzi &&
      word.pinyinPlain !== target.pinyinPlain &&
      word.meanings[0] !== meaning &&
      !word.meanings.some((item) => target.meanings.includes(item)),
  );
  const length = [...target.hanzi].length;
  const near = candidates.filter((word) => word.hskLevel === target.hskLevel && [...word.hanzi].length === length);
  const pool = near.length >= 3 ? near : candidates;
  const chosen: Word[] = [];
  for (const word of shuffle(pool, random)) {
    if (chosen.some((item) => item.hanzi === word.hanzi || item.meanings[0] === word.meanings[0])) continue;
    chosen.push(word);
    if (chosen.length === 3) break;
  }
  return shuffle([target, ...chosen], random);
}

export interface StepContext {
  words: readonly Word[];
  canListen: boolean;
  canWrite: (word: Word) => boolean;
  random?: Random;
}

function quizStep(word: Word, position: number, context: StepContext): SessionStep {
  const listening = context.canListen && !word.ambiguousAudio;
  const quiz: QuizKind = !listening ? 'read-meaning' : position % 2 === 0 ? 'listen-meaning' : 'listen-hanzi';
  return { kind: 'quiz', key: `quiz-${word.id}`, word, quiz, options: pickOptions(word, context.words, context.random) };
}

const recallStep = (word: Word): SessionStep => ({ kind: 'recall', key: `recall-${word.id}`, word, attempt: 0 });

export function buildLesson(plan: LessonPlan, context: StepContext): SessionStep[] {
  const random = context.random ?? Math.random;
  const steps: SessionStep[] = [];
  const review = shuffle(plan.review, random);
  const warmUp = review.slice(0, Math.ceil(review.length / 2));
  const later = review.slice(warmUp.length);
  let quizzes = 0;

  steps.push(...warmUp.map(recallStep));
  for (let start = 0; start < plan.fresh.length; start += GROUP_SIZE) {
    const group = plan.fresh.slice(start, start + GROUP_SIZE);
    steps.push(...group.map((word): SessionStep => ({ kind: 'discover', key: `discover-${word.id}`, word })));
    for (const word of shuffle(group, random)) {
      steps.push(quizStep(word, quizzes, context));
      quizzes += 1;
    }
    const writable = group.filter(context.canWrite);
    const target = [...writable].sort((a, b) => a.hanzi.length - b.hanzi.length)[0];
    if (target) steps.push({ kind: 'write', key: `write-${target.id}`, word: target });
  }
  steps.push(...later.map(recallStep));
  const refresher = review.find((word) => !word.ambiguousAudio);
  if (refresher && review.length > 2) steps.push(quizStep(refresher, quizzes, context));
  steps.push(...shuffle(plan.fresh, random).map(recallStep));
  return steps;
}

export function buildPractice(words: readonly Word[], mode: SessionMode, context: StepContext): SessionStep[] {
  if (mode === 'listening') return words.map((word, index) => quizStep(word, index, context));
  if (mode === 'writing') {
    return words.filter(context.canWrite).map((word): SessionStep => ({ kind: 'write', key: `write-${word.id}`, word }));
  }
  return words.map(recallStep);
}

const REPEAT_GAP = 3;
const MAXIMUM_REPEATS = 3;

export function repeatStep(steps: readonly SessionStep[], position: number): SessionStep[] {
  const step = steps[position];
  if (!step || step.kind !== 'recall' || step.attempt >= MAXIMUM_REPEATS) return [...steps];
  const repeated: SessionStep = { ...step, attempt: step.attempt + 1, key: `recall-${step.word.id}-${step.attempt + 1}` };
  const result = [...steps];
  result.splice(Math.min(result.length, position + 1 + REPEAT_GAP), 0, repeated);
  return result;
}
