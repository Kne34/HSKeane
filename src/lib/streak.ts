import type { DayActivity } from '../types';
import { addDays, dayKey } from './time';

export function currentStreak(activity: ReadonlyMap<string, DayActivity>, now: number): number {
  const studied = (time: number): boolean => (activity.get(dayKey(time))?.wordIds.length ?? 0) > 0;
  let cursor = studied(now) ? now : addDays(now, -1);
  let count = 0;
  while (studied(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function recentDays(activity: ReadonlyMap<string, DayActivity>, now: number, length: number): { day: string; label: string; count: number }[] {
  return Array.from({ length }, (_, index) => {
    const time = addDays(now, index - length + 1);
    const day = dayKey(time);
    return {
      day,
      label: new Date(time).toLocaleDateString('en', { weekday: 'narrow' }),
      count: activity.get(day)?.wordIds.length ?? 0,
    };
  });
}
