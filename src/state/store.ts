import { useSyncExternalStore } from 'react';
import { loadDataset, type Dataset, type ImportProgress } from '../data/dataset';
import { openDatabase } from '../data/db';
import { WordIndex } from '../lib/search';
import { schedule } from '../lib/srs';
import { dayKey } from '../lib/time';
import { DEFAULT_SETTINGS, type DayActivity, type Rating, type ReviewRecord, type Settings, type Word } from '../types';

export interface AppState {
  phase: 'loading' | 'ready' | 'failed';
  progress: ImportProgress | null;
  source: Dataset['source'];
  edition: string;
  words: readonly Word[];
  byId: ReadonlyMap<string, Word>;
  index: WordIndex;
  records: ReadonlyMap<string, ReviewRecord>;
  activity: ReadonlyMap<string, DayActivity>;
  bookmarks: ReadonlySet<string>;
  settings: Settings;
}

let state: AppState = {
  phase: 'loading',
  progress: null,
  source: 'starter',
  edition: '',
  words: [],
  byId: new Map(),
  index: new WordIndex([]),
  records: new Map(),
  activity: new Map(),
  bookmarks: new Set(),
  settings: DEFAULT_SETTINGS,
};

const listeners = new Set<() => void>();

function update(patch: Partial<AppState>): void {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getState = (): AppState => state;

export function useApp<T>(select: (current: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => select(state));
}

export async function startApp(): Promise<void> {
  update({ phase: 'loading', progress: null });
  try {
    const db = await openDatabase();
    const [records, activity, bookmarks, settings] = await Promise.all([
      db.getAll('records'),
      db.getAll('activity'),
      db.getAll('bookmarks'),
      db.get('meta', 'settings'),
    ]);
    update({
      records: new Map(records.map((record) => [record.id, record])),
      activity: new Map(activity.map((day) => [day.day, day])),
      bookmarks: new Set(bookmarks.map((item) => item.id)),
      settings: { ...DEFAULT_SETTINGS, ...(settings as Settings | undefined) },
    });
    const dataset = await loadDataset((progress) => update({ progress }));
    update({
      phase: 'ready',
      source: dataset.source,
      edition: dataset.edition,
      words: dataset.words,
      byId: new Map(dataset.words.map((word) => [word.id, word])),
      index: new WordIndex(dataset.words),
    });
  } catch {
    update({ phase: 'failed' });
  }
}

export function changeSettings(patch: Partial<Settings>): void {
  const settings = { ...state.settings, ...patch };
  update({ settings });
  void openDatabase().then((db) => db.put('meta', settings, 'settings'));
}

export function toggleBookmark(id: string): void {
  const bookmarks = new Set(state.bookmarks);
  const saved = !bookmarks.delete(id);
  if (saved) bookmarks.add(id);
  update({ bookmarks });
  void openDatabase().then(async (db) => {
    if (saved) await db.put('bookmarks', { id, savedAt: Date.now() });
    else await db.delete('bookmarks', id);
  });
}

export function recordStudy(id: string, now: number = Date.now()): void {
  const day = dayKey(now);
  const current = state.activity.get(day) ?? { day, wordIds: [] };
  if (current.wordIds.includes(id)) return;
  const entry: DayActivity = { day, wordIds: [...current.wordIds, id] };
  update({ activity: new Map(state.activity).set(day, entry) });
  void openDatabase().then((db) => db.put('activity', entry));
}

export function rateWord(id: string, rating: Rating, now: number = Date.now()): ReviewRecord {
  const record = schedule(id, state.records.get(id), rating, now);
  update({ records: new Map(state.records).set(id, record) });
  recordStudy(id, now);
  void openDatabase().then((db) => db.put('records', record));
  return record;
}
