import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { SessionRecord, SessionSnapshot } from '../lib/exam/model';
import type { ExamSentence } from '../lib/exam/sources';
import type { SessionDraft } from '../lib/draft';
import type { CharacterOrigin, DayActivity, HskLevel, PackProgress, ReviewRecord, Settings, StrokeData, Word } from '../types';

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
  origins: { key: string; value: { char: string; data: CharacterOrigin } };
  sentences: { key: number; value: { level: HskLevel; items: ExamSentence[] } };
  packs: { key: string; value: { name: string; url: string; content: unknown } };
  records: { key: string; value: ReviewRecord };
  activity: { key: string; value: DayActivity };
  bookmarks: { key: string; value: { id: string; savedAt: number } };
  sessions: { key: string; value: SessionRecord; indexes: { finishedAt: number } };
  snapshots: { key: string; value: SessionSnapshot; indexes: { finishedAt: number } };
  lessons: { key: string; value: PackProgress };
  meta: { key: string; value: DatasetMark | Settings | SessionDraft };
}

export type Database = IDBPDatabase<HskeaneSchema>;

const VERSION = 3;

let connection: Promise<Database> | null = null;

export function openDatabase(): Promise<Database> {
  connection ??= openDB<HskeaneSchema>('hskeane', VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        const words = db.createObjectStore('words', { keyPath: 'id' });
        words.createIndex('order', 'order');
        db.createObjectStore('strokes', { keyPath: 'char' });
        db.createObjectStore('records', { keyPath: 'id' });
        db.createObjectStore('activity', { keyPath: 'day' });
        db.createObjectStore('bookmarks', { keyPath: 'id' });
        db.createObjectStore('meta');
      }
      if (oldVersion < 2) {
        db.createObjectStore('origins', { keyPath: 'char' });
        db.createObjectStore('sentences', { keyPath: 'level' });
        db.createObjectStore('packs', { keyPath: 'name' });
        db.createObjectStore('sessions', { keyPath: 'id' }).createIndex('finishedAt', 'finishedAt');
        db.createObjectStore('snapshots', { keyPath: 'id' }).createIndex('finishedAt', 'finishedAt');
      }
      if (oldVersion < 3) db.createObjectStore('lessons', { keyPath: 'id' });
    },
    blocking() {
      void closeDatabase();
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
