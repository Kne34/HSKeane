import { useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';
import { keepDatasetOffline, loadDataset, type Dataset, type ImportProgress } from '../data/dataset';
import { openDatabase } from '../data/db';
import { clearSessions, readSessions, saveSession } from '../data/history';
import { restoreSteps, type SessionDraft } from '../lib/draft';
import type { SessionRecord, SessionSnapshot } from '../lib/exam/model';
import { updateProgress, type PackResult } from '../lib/lessonPacks';
import { WordIndex } from '../lib/search';
import { isEarly, schedule } from '../lib/srs';
import { dayKey } from '../lib/time';
import { DEFAULT_SETTINGS, type DayActivity, type PackProgress, type Rating, type ReviewRecord, type Settings, type Word } from '../types';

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
  sessions: readonly SessionRecord[];
  lessons: ReadonlyMap<string, PackProgress>;
  draft: SessionDraft | null;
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
  sessions: [],
  lessons: new Map(),
  draft: null,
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
    const [records, activity, bookmarks, stored, sessions, lessons, draft] = await Promise.all([
      db.getAll('records'),
      db.getAll('activity'),
      db.getAll('bookmarks'),
      db.get('meta', 'settings'),
      readSessions(),
      db.getAll('lessons'),
      db.get('meta', 'draft'),
    ]);
    const settings = stored as Partial<Settings> | undefined;
    update({
      records: new Map(records.map((record) => [record.id, record])),
      activity: new Map(activity.map((day) => [day.day, day])),
      bookmarks: new Set(bookmarks.map((item) => item.id)),
      settings: { ...DEFAULT_SETTINGS, ...settings, quiz: { ...DEFAULT_SETTINGS.quiz, ...settings?.quiz } },
      sessions,
      lessons: new Map(lessons.map((progress) => [progress.id, progress])),
    });
    const dataset = await loadDataset((progress) => update({ progress }));
    const byId = new Map(dataset.words.map((word) => [word.id, word]));
    const unfinished = draft as SessionDraft | undefined;
    update({
      phase: 'ready',
      draft: unfinished && restoreSteps(unfinished.steps, byId) ? unfinished : null,
      source: dataset.source,
      edition: dataset.edition,
      words: dataset.words,
      byId,
      index: new WordIndex(dataset.words),
    });
    if (dataset.manifest && import.meta.env.PROD && !Capacitor.isNativePlatform()) {
      keepDatasetOffline(dataset.manifest).catch(() => undefined);
    }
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

export function reviewWord(id: string, rating: Rating, now: number = Date.now()): void {
  if (rating !== 'again' && isEarly(state.records.get(id), now)) recordStudy(id, now);
  else rateWord(id, rating, now);
}

export function saveDraft(draft: SessionDraft | null): void {
  if (!draft && !state.draft) return;
  update({ draft });
  void openDatabase().then(async (db) => {
    if (draft) await db.put('meta', draft, 'draft');
    else await db.delete('meta', 'draft');
  });
}

export function finishPack(result: PackResult, now: number = Date.now()): void {
  const progress = updateProgress(state.lessons.get(result.packId), result, now);
  update({ lessons: new Map(state.lessons).set(progress.id, progress) });
  void openDatabase().then((db) => db.put('lessons', progress));
}

export function recordAnswer(id: string, correct: boolean, syncReviews: boolean, now: number = Date.now()): void {
  const record = state.records.get(id);
  if (syncReviews && !correct) rateWord(id, 'again', now);
  else if (syncReviews && (!record || record.due <= now)) rateWord(id, 'good', now);
  else recordStudy(id, now);
}

export function finishSession(record: SessionRecord, snapshot: SessionSnapshot | null = null): void {
  update({ sessions: [record, ...state.sessions] });
  void saveSession(record, snapshot);
}

export function clearHistory(includeLearning: boolean): void {
  update(includeLearning ? { sessions: [], records: new Map(), activity: new Map(), bookmarks: new Set(), lessons: new Map(), draft: null } : { sessions: [] });
  void clearSessions(includeLearning);
}
