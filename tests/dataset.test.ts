import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatasetManifest, StrokeData, Word } from '../src/types';
import { makeWord } from './fixtures';

const starter = JSON.parse(readFileSync('public/starter/words.json', 'utf8')) as { words: Word[] };
const starterStrokes = JSON.parse(readFileSync('public/starter/strokes.json', 'utf8')) as Record<string, StrokeData>;

const full: Record<string, unknown> = {
  'data/manifest.json': {
    version: 'v1',
    edition: 'Test edition',
    totalWords: 2,
    totalCharacters: 1,
    levels: [{ level: 1, words: 2, characters: 1 }],
  } satisfies DatasetManifest,
  'data/words-1.json': { level: 1, words: [makeWord('水', 'shuǐ', ['water']), makeWord('山', 'shān', ['mountain'])] },
  'data/strokes-1.json': { 水: starterStrokes['水'] },
};
const pack: Record<string, unknown> = { 'starter/words.json': starter, 'starter/strokes.json': starterStrokes };

const serve = (files: Record<string, unknown>) =>
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      const body = files[url.replace(/^\.?\//, '')];
      return Promise.resolve(new Response(body === undefined ? '<!doctype html>' : JSON.stringify(body), { status: 200 }));
    }),
  );

beforeEach(() => {
  vi.resetModules();
  indexedDB = new IDBFactory();
});
afterEach(() => vi.unstubAllGlobals());

describe('starter pack', () => {
  it('has ten complete words for each level and strokes for every character', () => {
    for (const level of [1, 2, 3, 4, 5]) expect(starter.words.filter((word) => word.hskLevel === level)).toHaveLength(10);
    for (const word of starter.words) {
      expect(word.tones).toHaveLength(word.pinyin.split(' ').length);
      expect(word.meanings.length).toBeGreaterThan(0);
      expect(word.exampleSentence.hanzi).toContain(word.hanzi);
      expect(word.exampleSentence.pinyinParts.join('')).toBe(word.exampleSentence.pinyin);
      for (const char of word.hanzi) expect(starterStrokes[char]?.strokes.length).toBe(starterStrokes[char]?.medians.length);
    }
  });

  it('is used when the full dataset has not been built', async () => {
    serve(pack);
    const { loadDataset, loadStroke } = await import('../src/data/dataset');
    const dataset = await loadDataset(() => undefined);
    expect(dataset.source).toBe('starter');
    expect(dataset.words).toHaveLength(50);
    expect((await loadStroke('水'))?.strokes).toHaveLength(4);
  });
});

describe('full dataset', () => {
  it('is imported once, keeps its order and then works without a network', async () => {
    serve({ ...pack, ...full });
    const { loadDataset, loadStroke } = await import('../src/data/dataset');
    const progress: number[] = [];
    const first = await loadDataset(({ done }) => progress.push(done));
    expect(first).toMatchObject({ source: 'full', edition: 'Test edition' });
    expect(first.words.map((word) => word.hanzi)).toEqual(['水', '山']);
    expect(progress).toEqual([0, 2]);

    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))));
    const second = await loadDataset(() => {
      throw new Error('should not import again');
    });
    expect(second.source).toBe('full');
    expect(second.words).toHaveLength(2);
    expect((await loadStroke('水'))?.strokes).toHaveLength(4);
  });

  it('falls back to the starter pack when a chunk is missing', async () => {
    const { 'data/strokes-1.json': _omitted, ...broken } = full;
    serve({ ...pack, ...broken });
    const { loadDataset } = await import('../src/data/dataset');
    expect((await loadDataset(() => undefined)).source).toBe('starter');
  });
});
