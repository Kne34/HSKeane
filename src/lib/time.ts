export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export function dayKey(time: number): string {
  const date = new Date(time);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function startOfDay(time: number): number {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function addDays(time: number, days: number): number {
  const date = new Date(time);
  date.setDate(date.getDate() + days);
  return date.getTime();
}

const plural = (count: number, unit: string): string => `${count} ${unit}${count === 1 ? '' : 's'}`;

export function formatInterval(days: number): string {
  if (days < 1 / 24) return `${Math.max(1, Math.round(days * 24 * 60))} min`;
  if (days < 1) return `${Math.round(days * 24)} hr`;
  if (days < 30) return plural(Math.round(days), 'day');
  if (days < 365) return `${Math.max(1, Math.round(days / 30))} mo`;
  const years = Math.round((days / 365) * 10) / 10;
  return `${years} yr`;
}

export function formatDue(due: number, now: number): string {
  if (due <= now) return 'Ready to review now';
  if (due - now < HOUR) return `Next review in ${Math.max(1, Math.ceil((due - now) / MINUTE))} min`;
  const days = Math.round((startOfDay(due) - startOfDay(now)) / DAY);
  if (days === 0) return 'Next review later today';
  if (days === 1) return 'Next review tomorrow';
  if (days < 60) return `Next review in ${days} days`;
  return `Next review in ${Math.round(days / 30)} months`;
}
