import examSeedUrl from './hskExamSeed.json?url';
import themesUrl from './themeSeed.json?url';
import wordOriginsUrl from './wordOriginsSeed.json?url';
import type { ExamSeed } from '../lib/exam/sources';
import type { WordOriginEntry, WordTheme } from '../types';
import { openDatabase } from './db';

async function fetchPack<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url);
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

async function loadPack<T>(name: string, url: string): Promise<T | null> {
  const db = await openDatabase();
  const stored = await db.get('packs', name);
  if (stored?.url === url) return stored.content as T;
  const content = await fetchPack<T>(url);
  if (content) {
    await db.put('packs', { name, url, content });
    return content;
  }
  return (stored?.content as T | undefined) ?? null;
}

function remember<T>(load: () => Promise<T | null>): () => Promise<T | null> {
  let pending: Promise<T | null> | null = null;
  return () => {
    pending ??= load().then((value) => {
      if (value === null) pending = null;
      return value;
    });
    return pending;
  };
}

export const loadExamSeed = remember(() => loadPack<ExamSeed>('exam', examSeedUrl));
export const loadWordOrigins = remember(async () => {
  const entries = await loadPack<WordOriginEntry[]>('origins', wordOriginsUrl);
  return entries ? new Map(entries.map((entry) => [entry.hanzi, entry])) : null;
});
export const loadThemes = remember(() => loadPack<WordTheme[]>('themes', themesUrl));
