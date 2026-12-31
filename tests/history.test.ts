import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionRecord, SessionSnapshot } from '../src/lib/exam/model';
import { makeRecord } from './fixtures';

beforeEach(() => {
  vi.resetModules();
  indexedDB = new IDBFactory();
});

const session = (index: number, kind: SessionRecord['kind'] = 'mock'): [SessionRecord, SessionSnapshot] => {
  const id = `${kind}-${index}`;
  return [
    { id, kind, finishedAt: index, duration: 1000, level: 1, label: 'HSK 1', items: 15, graded: 15, correct: 9, sections: [], total: 120, maximum: 200, passed: true },
    { id, finishedAt: index, questions: [], responses: {}, pinyin: true },
  ];
};

describe('session history', () => {
  it('keeps detailed snapshots for the latest 50 sessions and every summary', async () => {
    const { saveSession, readSessions, SNAPSHOT_LIMIT } = await import('../src/data/history');
    const { openDatabase } = await import('../src/data/db');
    expect(SNAPSHOT_LIMIT).toBe(50);
    for (let index = 1; index <= 57; index += 1) await saveSession(...session(index, index % 2 ? 'mock' : 'practice'));
    const db = await openDatabase();
    const kept = await db.getAllFromIndex('snapshots', 'finishedAt');
    expect(kept).toHaveLength(50);
    expect(kept[0]?.finishedAt).toBe(8);
    const sessions = await readSessions();
    expect(sessions).toHaveLength(57);
    expect(sessions[0]?.finishedAt).toBe(57);
  });

  it('cannot open the details of a session past the limit', async () => {
    const { saveSession, readSnapshot } = await import('../src/data/history');
    for (let index = 1; index <= 51; index += 1) await saveSession(...session(index));
    expect(await readSnapshot('mock-1')).toBeNull();
    expect((await readSnapshot('mock-51'))?.id).toBe('mock-51');
  });

  it('stores learn sessions without a snapshot', async () => {
    const { saveSession, readSessions } = await import('../src/data/history');
    const { openDatabase } = await import('../src/data/db');
    await saveSession(session(1, 'learn')[0], null);
    expect(await readSessions()).toHaveLength(1);
    expect(await (await openDatabase()).count('snapshots')).toBe(0);
  });

  it('clears history without touching mastery or bookmarks unless asked', async () => {
    const { saveSession, clearSessions } = await import('../src/data/history');
    const { openDatabase } = await import('../src/data/db');
    const db = await openDatabase();
    await db.put('records', makeRecord('word'));
    await db.put('bookmarks', { id: 'word', savedAt: 1 });
    await db.put('activity', { day: '2026-01-01', wordIds: ['word'] });
    await db.put('lessons', { id: 'level-1-01', sessions: 1, tests: 1, best: 90, missed: [], studiedAt: 1 });
    await saveSession(...session(1));
    await clearSessions(false);
    const count = async (): Promise<number[]> => Promise.all((['sessions', 'snapshots', 'records', 'bookmarks', 'activity', 'lessons'] as const).map((name) => db.count(name)));
    expect(await count()).toEqual([0, 0, 1, 1, 1, 1]);
    await saveSession(...session(2));
    await clearSessions(true);
    expect(await count()).toEqual([0, 0, 0, 0, 0, 0]);
  });
});

describe('updating from version 1.1', () => {
  it('keeps progress, streak, bookmarks and settings', async () => {
    const old = await openDB('hskeane', 1, {
      upgrade(db) {
        db.createObjectStore('words', { keyPath: 'id' }).createIndex('order', 'order');
        db.createObjectStore('strokes', { keyPath: 'char' });
        db.createObjectStore('records', { keyPath: 'id' });
        db.createObjectStore('activity', { keyPath: 'day' });
        db.createObjectStore('bookmarks', { keyPath: 'id' });
        db.createObjectStore('meta');
      },
    });
    await old.put('records', makeRecord('word', { interval: 30 }));
    await old.put('bookmarks', { id: 'word', savedAt: 5 });
    await old.put('activity', { day: '2026-01-01', wordIds: ['word'] });
    await old.put('meta', { level: 4, theme: 'dark' }, 'settings');
    old.close();

    const { openDatabase } = await import('../src/data/db');
    const db = await openDatabase();
    expect(db.version).toBe(3);
    expect((await db.get('records', 'word'))?.interval).toBe(30);
    expect(await db.count('bookmarks')).toBe(1);
    expect(await db.count('activity')).toBe(1);
    expect(await db.get('meta', 'settings')).toMatchObject({ level: 4, theme: 'dark' });
    expect([...db.objectStoreNames]).toEqual(expect.arrayContaining(['origins', 'sentences', 'packs', 'sessions', 'snapshots', 'lessons']));
  });
});
