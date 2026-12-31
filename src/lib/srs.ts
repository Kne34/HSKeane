import type { Rating, ReviewRecord, WordStatus } from '../types';
import { addDays, DAY, MINUTE, startOfDay } from './time';

export const RATINGS: readonly Rating[] = ['again', 'hard', 'good', 'easy'];
export const MASTERED_INTERVAL = 21;

const START_EASE = 2.5;
const MINIMUM_EASE = 1.3;
const MAXIMUM_INTERVAL = 3650;
const EASY_BONUS = 1.3;
const HARD_FACTOR = 1.2;
const AGAIN_DELAY = 10 / (24 * 60);

const QUALITY: Record<Rating, number> = { again: 1, hard: 3, good: 4, easy: 5 };

const FIRST_STEP: Record<Rating, number> = { again: AGAIN_DELAY, hard: 0.25, good: 1, easy: 4 };
const SECOND_STEP: Record<Rating, number> = { again: AGAIN_DELAY, hard: 3, good: 6, easy: 8 };

function nextEase(ease: number, quality: number): number {
  const change = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
  return Math.max(MINIMUM_EASE, Math.round((ease + change) * 1000) / 1000);
}

function nextInterval(record: ReviewRecord | undefined, rating: Rating): number {
  if (rating === 'again') return AGAIN_DELAY;
  if (!record || record.repetitions === 0) return FIRST_STEP[rating];
  if (record.repetitions === 1) return SECOND_STEP[rating];
  const hard = Math.max(record.interval + 1, Math.round(record.interval * HARD_FACTOR));
  const good = Math.max(hard + 1, Math.round(record.interval * record.ease));
  const easy = Math.max(good + 1, Math.round(record.interval * record.ease * EASY_BONUS));
  const choice = rating === 'hard' ? hard : rating === 'good' ? good : easy;
  return Math.min(MAXIMUM_INTERVAL, choice);
}

export function schedule(id: string, record: ReviewRecord | undefined, rating: Rating, now: number): ReviewRecord {
  const interval = nextInterval(record, rating);
  const failed = rating === 'again';
  const established = (record?.repetitions ?? 0) > 0;
  return {
    id,
    interval: failed ? 0 : interval,
    ease: nextEase(record?.ease ?? START_EASE, QUALITY[rating]),
    repetitions: failed ? 0 : (record?.repetitions ?? 0) + 1,
    lapses: (record?.lapses ?? 0) + (failed && established ? 1 : 0),
    due: interval >= 1 ? addDays(startOfDay(now), Math.round(interval)) : now + Math.round((interval * DAY) / MINUTE) * MINUTE,
    reviewedAt: now,
    introducedAt: record?.introducedAt ?? now,
  };
}

export const isEarly = (record: ReviewRecord | undefined, now: number): boolean => record !== undefined && record.repetitions > 0 && record.due > now;

export function previewIntervals(record: ReviewRecord | undefined, now?: number): Record<Rating, number> {
  if (record && now !== undefined && isEarly(record, now)) {
    const kept = Math.max(1, Math.ceil((record.due - now) / DAY));
    return { again: AGAIN_DELAY, hard: kept, good: kept, easy: kept };
  }
  return {
    again: nextInterval(record, 'again'),
    hard: nextInterval(record, 'hard'),
    good: nextInterval(record, 'good'),
    easy: nextInterval(record, 'easy'),
  };
}

export const isMastered = (record: ReviewRecord | undefined): boolean => (record?.interval ?? 0) >= MASTERED_INTERVAL;

export function statusOf(record: ReviewRecord | undefined, now: number): WordStatus {
  if (!record) return 'new';
  if (record.due <= now) return 'due';
  return isMastered(record) ? 'mastered' : 'learning';
}
