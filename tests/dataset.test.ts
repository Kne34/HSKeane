import { readdirSync, readFileSync } from 'node:fs';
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

const requests: string[] = [];

const serve = (files: Record<string, unknown>) =>
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      requests.push(url);
      const body = files[url.replace(/^\/HSKeane\/|^\.?\//, '').replace(/\?.*$/, '')];
      return Promise.resolve(new Response(body === undefined ? '<!doctype html>' : JSON.stringify(body), { status: 200 }));
    }),
  );

beforeEach(() => {
  requests.length = 0;
  vi.resetModules();
  indexedDB = new IDBFactory();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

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

  it('imports exam sentences and character origins listed in the manifest, and ignores a missing one', async () => {
    const extras = ['exam-1.json', 'exam-2.json', 'char-etymology.json'];
    serve({
      ...pack,
      ...full,
      'data/manifest.json': { ...(full['data/manifest.json'] as DatasetManifest), extras },
      'data/exam-1.json': { level: 1, sentences: [{ id: 's', line: ['水|shuǐ', '。'], english: 'Water.' }] },
      'data/char-etymology.json': { chars: { 水: { definition: 'water', pinyin: ['shuǐ'], radical: '水', radicalMeaning: 'water', structure: 'Single structure', parts: [], type: 'pictographic' } } },
    });
    const { loadDataset, loadSentences, loadCharacterOrigin, loadStrokeCounts } = await import('../src/data/dataset');
    expect((await loadDataset(() => undefined)).source).toBe('full');
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))));
    expect(await loadSentences([1, 2])).toEqual([{ id: 's', level: 1, line: ['水|shuǐ', '。'], english: 'Water.' }]);
    expect((await loadCharacterOrigin('水'))?.type).toBe('pictographic');
    expect(await loadCharacterOrigin('山')).toBeNull();
    expect((await loadStrokeCounts()).get('水')).toBe(4);
  });

  it('falls back to the starter pack when a chunk is missing', async () => {
    const { 'data/strokes-1.json': _omitted, ...broken } = full;
    serve({ ...pack, ...broken });
    const { loadDataset } = await import('../src/data/dataset');
    expect((await loadDataset(() => undefined)).source).toBe('starter');
  });
});

describe('updates', () => {
  it('asks the server whether the manifest has changed instead of trusting the browser cache', async () => {
    serve({ ...pack, ...full });
    const { loadDataset } = await import('../src/data/dataset');
    await loadDataset(() => undefined);
    const calls = vi.mocked(fetch).mock.calls;
    expect(calls.find(([url]) => String(url).endsWith('manifest.json'))?.[1]?.cache).toBe('no-cache');
  });
});

describe('hosting under a subpath', () => {
  it('requests every data file below the base path, with a version on each chunk', async () => {
    vi.stubEnv('BASE_URL', '/HSKeane/');
    serve({ ...pack, ...full });
    const { loadDataset } = await import('../src/data/dataset');
    expect((await loadDataset(() => undefined)).source).toBe('full');
    expect(requests).toEqual(['/HSKeane/data/manifest.json', '/HSKeane/data/words-1.json?v=v1', '/HSKeane/data/strokes-1.json?v=v1']);
  });

  it('has no hardcoded absolute path in the source', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((file) => /\.(tsx?|css)$/.test(file));
    const absolute = files.filter((file) => /['"`(]\/(data|starter|icons|assets)\//.test(readFileSync(`src/${file}`, 'utf8')));
    expect(absolute).toEqual([]);
  });

  it('opens from the device within two seconds when the connection hangs', async () => {
    serve({ ...pack, ...full });
    const { loadDataset } = await import('../src/data/dataset');
    await loadDataset(() => undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))))),
    );
    const started = Date.now();
    expect((await loadDataset(() => undefined)).source).toBe('full');
    expect(Date.now() - started).toBeLessThan(2500);
  });
});
