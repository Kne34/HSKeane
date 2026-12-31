import type { SessionRecord, SessionSnapshot } from '../lib/exam/model';
import { openDatabase } from './db';

export const SNAPSHOT_LIMIT = 50;

const recent = new Map<string, SessionSnapshot>();

export async function readSessions(): Promise<SessionRecord[]> {
  const db = await openDatabase();
  return (await db.getAllFromIndex('sessions', 'finishedAt')).reverse();
}

export async function saveSession(record: SessionRecord, snapshot: SessionSnapshot | null): Promise<void> {
  if (snapshot) recent.set(snapshot.id, snapshot);
  const db = await openDatabase();
  const transaction = db.transaction(['sessions', 'snapshots'], 'readwrite');
  void transaction.objectStore('sessions').put(record);
  if (snapshot) {
    const snapshots = transaction.objectStore('snapshots');
    await snapshots.put(snapshot);
    let excess = (await snapshots.count()) - SNAPSHOT_LIMIT;
    let cursor = await snapshots.index('finishedAt').openCursor();
    while (cursor && excess > 0) {
      recent.delete(cursor.value.id);
      await cursor.delete();
      excess -= 1;
      cursor = await cursor.continue();
    }
  }
  await transaction.done;
}

export async function readSnapshot(id: string): Promise<SessionSnapshot | null> {
  const held = recent.get(id);
  if (held) return held;
  const db = await openDatabase();
  return (await db.get('snapshots', id)) ?? null;
}

export async function clearSessions(includeLearning: boolean): Promise<void> {
  recent.clear();
  const db = await openDatabase();
  const stores = includeLearning ? (['sessions', 'snapshots', 'records', 'activity', 'bookmarks', 'lessons'] as const) : (['sessions', 'snapshots'] as const);
  const transaction = db.transaction(stores, 'readwrite');
  await Promise.all([...stores.map((name) => transaction.objectStore(name).clear()), transaction.done]);
  if (includeLearning) await db.delete('meta', 'draft');
}
