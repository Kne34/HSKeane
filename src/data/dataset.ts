import type { ExamSentence } from '../lib/exam/sources';
import type { CharacterOrigin, DatasetManifest, HskLevel, StrokeData, Word } from '../types';
import { openDatabase, type DatasetMark, type StoredWord } from './db';

const DATASET_CACHE = 'hskeane-dataset';
const MANIFEST_FILE = 'data/manifest.json';
const MANIFEST_WAIT = 1800;

export interface Dataset {
  words: Word[];
  source: 'full' | 'starter';
  edition: string;
  manifest: DatasetManifest | null;
}

export interface ImportProgress {
  done: number;
  total: number;
}

const assetUrl = (file: string): string => `${import.meta.env.BASE_URL}${file}`;
const chunkFile = (kind: 'words' | 'strokes', level: number, version: string): string => `data/${kind}-${level}.json?v=${version}`;
const extraFile = (file: string, version: string): string => `data/${file}?v=${version}`;

async function fetchJson<T>(file: string, limit?: number, cache: RequestCache = 'default'): Promise<T | null> {
  const controller = new AbortController();
  const timer = limit === undefined ? undefined : setTimeout(() => controller.abort(), limit);
  try {
    const response = await fetch(assetUrl(file), { signal: controller.signal, cache });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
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

interface Extras {
  sentences: { level: HskLevel; sentences: ExamSentence[] }[];
  origins: Record<string, CharacterOrigin>;
}

async function fetchExtras(manifest: DatasetManifest): Promise<Extras> {
  const extras: Extras = { sentences: [], origins: {} };
  for (const file of manifest.extras ?? []) {
    if (file === 'char-etymology.json') {
      const found = await fetchJson<{ chars: Record<string, CharacterOrigin> }>(extraFile(file, manifest.version));
      if (found?.chars) extras.origins = found.chars;
    } else {
      const found = await fetchJson<Extras['sentences'][number]>(extraFile(file, manifest.version));
      if (found?.sentences) extras.sentences.push(found);
    }
  }
  return extras;
}

async function importDataset(manifest: DatasetManifest, onProgress: (progress: ImportProgress) => void): Promise<boolean> {
  const chunks: { words: Word[]; strokes: Record<string, StrokeData> }[] = [];
  for (const { level } of manifest.levels) {
    const [words, strokes] = await Promise.all([
      fetchJson<{ words: Word[] }>(chunkFile('words', level, manifest.version)),
      fetchJson<Record<string, StrokeData>>(chunkFile('strokes', level, manifest.version)),
    ]);
    if (!words || !strokes) return false;
    chunks.push({ words: words.words, strokes });
  }

  const extras = await fetchExtras(manifest);

  const db = await openDatabase();
  const reset = db.transaction(['words', 'strokes', 'origins', 'sentences', 'meta'], 'readwrite');
  await Promise.all([
    reset.objectStore('words').clear(),
    reset.objectStore('strokes').clear(),
    reset.objectStore('origins').clear(),
    reset.objectStore('sentences').clear(),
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
  const support = db.transaction(['origins', 'sentences'], 'readwrite');
  for (const [char, data] of Object.entries(extras.origins)) void support.objectStore('origins').put({ char, data });
  for (const { level, sentences } of extras.sentences) void support.objectStore('sentences').put({ level, items: sentences });
  await support.done;
  await db.put('meta', { version: manifest.version, edition: manifest.edition }, 'dataset');
  return true;
}

export async function loadDataset(onProgress: (progress: ImportProgress) => void): Promise<Dataset> {
  const mark = await readMark();
  const manifest = await fetchJson<DatasetManifest>(MANIFEST_FILE, mark ? MANIFEST_WAIT : undefined, 'no-cache');

  if (manifest?.version && manifest.version !== mark?.version) {
    const imported = await importDataset(manifest, onProgress);
    if (imported) return { words: await readStoredWords(), source: 'full', edition: manifest.edition, manifest };
  }
  if (mark) {
    const words = await readStoredWords();
    if (words.length > 0) return { words, source: 'full', edition: mark.edition, manifest };
  }

  const starter = await fetchJson<{ words: Word[] }>('starter/words.json');
  if (!starter) throw new Error('No vocabulary could be loaded');
  return { words: starter.words, source: 'starter', edition: 'HSK 3.0 starter pack', manifest: null };
}

export async function keepDatasetOffline(manifest: DatasetManifest): Promise<void> {
  if (!('serviceWorker' in navigator) || typeof caches === 'undefined') return;
  await navigator.serviceWorker.ready;
  const files = [
    MANIFEST_FILE,
    ...manifest.levels.flatMap(({ level }) => [chunkFile('words', level, manifest.version), chunkFile('strokes', level, manifest.version)]),
    ...(manifest.extras ?? []).map((file) => extraFile(file, manifest.version)),
  ];
  const wanted = files.map((file) => new URL(assetUrl(file), document.baseURI).href);
  const cache = await caches.open(DATASET_CACHE);
  for (const url of wanted) {
    if (!(await cache.match(url))) await cache.add(url);
  }
  for (const request of await cache.keys()) {
    if (!wanted.includes(request.url)) await cache.delete(request);
  }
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

let strokeCounts: Promise<Map<string, number>> | null = null;

export function loadStrokeCounts(): Promise<Map<string, number>> {
  strokeCounts ??= openDatabase().then(async (db) => {
    const counts = new Map<string, number>();
    let cursor = await db.transaction('strokes').store.openCursor();
    while (cursor) {
      counts.set(cursor.value.char, cursor.value.data.strokes.length);
      cursor = await cursor.continue();
    }
    if (counts.size === 0) {
      starterStrokes ??= fetchJson<Record<string, StrokeData>>('starter/strokes.json');
      for (const [char, data] of Object.entries((await starterStrokes) ?? {})) counts.set(char, data.strokes.length);
    }
    return counts;
  });
  return strokeCounts;
}

let starterOrigins: Promise<{ chars: Record<string, CharacterOrigin> } | null> | null = null;

export async function loadCharacterOrigin(char: string): Promise<CharacterOrigin | null> {
  const db = await openDatabase();
  const stored = await db.get('origins', char);
  if (stored) return stored.data;
  starterOrigins ??= fetchJson<{ chars: Record<string, CharacterOrigin> }>('starter/char-etymology.json');
  return (await starterOrigins)?.chars[char] ?? null;
}

export async function loadSentences(levels: readonly HskLevel[]): Promise<ExamSentence[]> {
  const db = await openDatabase();
  const stored = await Promise.all(levels.map((level) => db.get('sentences', level)));
  return stored.flatMap((entry) => entry?.items.map((item) => ({ ...item, level: entry.level })) ?? []);
}
