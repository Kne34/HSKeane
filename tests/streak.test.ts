import { describe, expect, it } from 'vitest';
import { currentStreak, recentDays } from '../src/lib/streak';
import { addDays, dayKey } from '../src/lib/time';

const NOW = new Date(2026, 2, 10, 9).getTime();
const studied = (...offsets: number[]) =>
  new Map(offsets.map((offset) => [dayKey(addDays(NOW, offset)), { day: dayKey(addDays(NOW, offset)), wordIds: ['a'] }]));

describe('streak', () => {
  it('counts consecutive days up to today', () => {
    expect(currentStreak(studied(0, -1, -2, -4), NOW)).toBe(3);
  });

  it('keeps the streak alive until the end of the next day', () => {
    expect(currentStreak(studied(-1, -2), NOW)).toBe(2);
  });

  it('is zero after a missed day', () => {
    expect(currentStreak(studied(-2, -3), NOW)).toBe(0);
  });

  it('lists the last seven days in order', () => {
    const days = recentDays(studied(0), NOW, 7);
    expect(days).toHaveLength(7);
    expect(days.at(-1)).toMatchObject({ day: dayKey(NOW), count: 1 });
  });
});
