import { describe, expect, it } from 'vitest';
import { previewIntervals, schedule, statusOf } from '../src/lib/srs';
import { addDays, formatDue, formatInterval, startOfDay } from '../src/lib/time';
import type { Rating, ReviewRecord } from '../src/types';

const NOW = new Date(2026, 5, 15, 20, 30).getTime();

const run = (ratings: Rating[]): ReviewRecord => {
  let record: ReviewRecord | undefined;
  let now = NOW;
  for (const rating of ratings) {
    record = schedule('x', record, rating, now);
    now = Math.max(record.due, now);
  }
  if (!record) throw new Error('no ratings');
  return record;
};

describe('SM-2 scheduling', () => {
  it('follows 1 day, 6 days, then interval times ease', () => {
    expect(run(['good']).interval).toBe(1);
    expect(run(['good', 'good']).interval).toBe(6);
    expect(run(['good', 'good', 'good']).interval).toBe(15);
  });

  it('makes a one day interval due at the start of tomorrow', () => {
    expect(schedule('x', undefined, 'good', NOW).due).toBe(addDays(startOfDay(NOW), 1));
  });

  it('keeps the four choices in strictly increasing order', () => {
    for (const history of [[], ['good'], ['good', 'good'], ['good', 'hard', 'hard', 'hard']] as Rating[][]) {
      const record = history.length > 0 ? run(history) : undefined;
      const { again, hard, good, easy } = previewIntervals(record);
      expect(again).toBeLessThan(hard);
      expect(hard).toBeLessThan(good);
      expect(good).toBeLessThan(easy);
    }
  });

  it('resets progress, lowers ease and counts a lapse after Again', () => {
    const before = run(['good', 'good', 'good']);
    const after = schedule('x', before, 'again', NOW);
    expect(after.repetitions).toBe(0);
    expect(after.lapses).toBe(1);
    expect(after.ease).toBeLessThan(before.ease);
    expect(after.due - NOW).toBe(10 * 60_000);
  });

  it('never lets ease fall below 1.3', () => {
    expect(run(Array<Rating>(12).fill('again')).ease).toBe(1.3);
  });

  it('reports status from the record', () => {
    expect(statusOf(undefined, NOW)).toBe('new');
    expect(statusOf(schedule('x', undefined, 'good', NOW), NOW)).toBe('learning');
    expect(statusOf(schedule('x', undefined, 'good', NOW), addDays(NOW, 2))).toBe('due');
    expect(statusOf(run(['easy', 'easy', 'easy', 'easy']), NOW)).toBe('mastered');
  });
});

describe('interval labels', () => {
  it('formats short and long intervals', () => {
    expect(formatInterval(10 / 1440)).toBe('10 min');
    expect(formatInterval(0.25)).toBe('6 hr');
    expect(formatInterval(1)).toBe('1 day');
    expect(formatInterval(6)).toBe('6 days');
    expect(formatInterval(45)).toBe('2 mo');
    expect(formatInterval(730)).toBe('2 yr');
  });

  it('describes the next review', () => {
    expect(formatDue(NOW - 1, NOW)).toBe('Ready to review now');
    expect(formatDue(addDays(startOfDay(NOW), 1), NOW)).toBe('Next review tomorrow');
    expect(formatDue(addDays(startOfDay(NOW), 6), NOW)).toBe('Next review in 6 days');
  });
});
