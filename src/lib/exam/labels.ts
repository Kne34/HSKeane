import type { DrillFocus, DrillScope } from '../../types';
import type { SessionRecord } from './model';

export const FOCUS_LABEL: Record<DrillFocus, string> = { mixed: 'Mixed', listening: 'Listening', reading: 'Reading', writing: 'Writing', tone: 'Pinyin and Tone' };

export function scopeLabel(scope: DrillScope): string {
  if (scope === 'all') return 'All levels';
  if (scope === 'weak') return 'Due or Weak';
  if (scope === 'saved') return 'Saved';
  return `HSK ${scope}`;
}

const two = (value: number): string => String(value).padStart(2, '0');

export function formatClock(milliseconds: number): string {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const rest = `${two(Math.floor((seconds % 3600) / 60))}:${two(seconds % 60)}`;
  return hours > 0 ? `${hours}:${rest}` : rest;
}

export function formatDuration(milliseconds: number): string {
  const seconds = Math.max(1, Math.round(milliseconds / 1000));
  if (seconds < 60) return `${seconds} sec`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 10 && seconds % 60 > 0 ? `${minutes} min ${seconds % 60} sec` : `${Math.round(seconds / 60)} min`;
}

export const formatDate = (time: number): string => new Date(time).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' });

export const formatTime = (time: number): string => new Date(time).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' });

export const accuracyOf = (record: SessionRecord): number => (record.graded > 0 ? Math.round((record.correct / record.graded) * 100) : 0);

export function resultLabel(record: SessionRecord): string {
  if (record.kind === 'mock') return `${record.total ?? 0} / ${record.maximum ?? 200}`;
  return record.graded > 0 ? `${accuracyOf(record)}%` : 'Done';
}
