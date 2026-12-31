import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { DayActivity, ReviewRecord, Settings, StrokeData, Word } from '../types';

export interface StoredWord extends Word {
  order: number;
}

export interface DatasetMark {
  version: string;
  edition: string;
}

interface HskeaneSchema extends DBSchema {
  words: { key: string; value: StoredWord; indexes: { order: number } };
  strokes: { key: string; value: { char: string; data: StrokeData } };
  records: { key: string; value: ReviewRecord };
  activity: { key: string; value: DayActivity };
  bookmarks: { key: string; value: { id: string; savedAt: number } };
  meta: { key: string; value: DatasetMark | Settings };
}

export type Database = IDBPDatabase<HskeaneSchema>;

let connection: Promise<Database> | null = null;

export function openDatabase(): Promise<Database> {
  connection ??= openDB<HskeaneSchema>('hskeane', 1, {
    upgrade(db) {
      const words = db.createObjectStore('words', { keyPath: 'id' });
      words.createIndex('order', 'order');
      db.createObjectStore('strokes', { keyPath: 'char' });
      db.createObjectStore('records', { keyPath: 'id' });
      db.createObjectStore('activity', { keyPath: 'day' });
      db.createObjectStore('bookmarks', { keyPath: 'id' });
      db.createObjectStore('meta');
    },
    terminated() {
      connection = null;
    },
  });
  return connection;
}

export async function closeDatabase(): Promise<void> {
  const db = await connection;
  db?.close();
  connection = null;
}
