import type { DatasetManifest, StrokeData, Word } from '../types';
import { openDatabase, type DatasetMark, type StoredWord } from './db';

export interface Dataset {
  words: Word[];
  source: 'full' | 'starter';
  edition: string;
}

export interface ImportProgress {
  done: number;
  total: number;
}

const assetUrl = (file: string): string => `${import.meta.env.BASE_URL}${file}`;

async function fetchJson<T>(file: string): Promise<T | null> {
  try {
    const response = await fetch(assetUrl(file));
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function readStoredWords(): Promise<Word[]> {
  const db = await openDatabase();
  return db.getAllFromIndex('words', 'order');
}

async function readMark(): Promise<DatasetMark | null> {
  const db = await openDatabase();
  return ((await db.get('meta', 'dataset')) as DatasetMark | undefined) ?? null;
}

async function importDataset(manifest: DatasetManifest, onProgress: (progress: ImportProgress) => void): Promise<boolean> {
  const chunks: { words: Word[]; strokes: Record<string, StrokeData> }[] = [];
  for (const { level } of manifest.levels) {
    const [words, strokes] = await Promise.all([
      fetchJson<{ words: Word[] }>(`data/words-${level}.json`),
      fetchJson<Record<string, StrokeData>>(`data/strokes-${level}.json`),
    ]);
    if (!words || !strokes) return false;
    chunks.push({ words: words.words, strokes });
  }

  const db = await openDatabase();
  const reset = db.transaction(['words', 'strokes', 'meta'], 'readwrite');
  await Promise.all([
    reset.objectStore('words').clear(),
    reset.objectStore('strokes').clear(),
    reset.objectStore('meta').delete('dataset'),
    reset.done,
  ]);

  let order = 0;
  onProgress({ done: 0, total: manifest.totalWords });
  for (const chunk of chunks) {
    const transaction = db.transaction(['words', 'strokes'], 'readwrite');
    const words = transaction.objectStore('words');
    const strokes = transaction.objectStore('strokes');
    for (const word of chunk.words) {
      const stored: StoredWord = { ...word, order };
      void words.put(stored);
      order += 1;
    }
    for (const [char, data] of Object.entries(chunk.strokes)) void strokes.put({ char, data });
    await transaction.done;
    onProgress({ done: order, total: manifest.totalWords });
  }
  await db.put('meta', { version: manifest.version, edition: manifest.edition }, 'dataset');
  return true;
}

export async function loadDataset(onProgress: (progress: ImportProgress) => void): Promise<Dataset> {
  const [manifest, mark] = await Promise.all([fetchJson<DatasetManifest>('data/manifest.json'), readMark()]);

  if (manifest?.version && manifest.version !== mark?.version) {
    const imported = await importDataset(manifest, onProgress);
    if (imported) return { words: await readStoredWords(), source: 'full', edition: manifest.edition };
  }
  if (mark) {
    const words = await readStoredWords();
    if (words.length > 0) return { words, source: 'full', edition: mark.edition };
  }

  const starter = await fetchJson<{ words: Word[] }>('starter/words.json');
  if (!starter) throw new Error('No vocabulary could be loaded');
  return { words: starter.words, source: 'starter', edition: 'HSK 3.0 starter pack' };
}

const strokeCache = new Map<string, Promise<StrokeData | null>>();
let starterStrokes: Promise<Record<string, StrokeData> | null> | null = null;

async function readStroke(char: string): Promise<StrokeData | null> {
  const db = await openDatabase();
  const stored = await db.get('strokes', char);
  if (stored) return stored.data;
  starterStrokes ??= fetchJson<Record<string, StrokeData>>('starter/strokes.json');
  return (await starterStrokes)?.[char] ?? null;
}

export function loadStroke(char: string): Promise<StrokeData | null> {
  let pending = strokeCache.get(char);
  if (!pending) {
    pending = readStroke(char);
    strokeCache.set(char, pending);
  }
  return pending;
}
