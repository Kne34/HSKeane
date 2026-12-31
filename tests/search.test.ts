import { describe, expect, it } from 'vitest';
import { normalisePinyin, toneOf } from '../src/lib/pinyin';
import { WordIndex } from '../src/lib/search';
import { makeWord } from './fixtures';

const words = [
  makeWord('环境', 'huán jìng', ['environment', 'surroundings'], 3),
  makeWord('绿茶', 'lǜ chá', ['green tea'], 4),
  makeWord('茶', 'chá', ['tea'], 1),
  makeWord('朋友', 'péng you', ['friend'], 1),
  makeWord('男朋友', 'nán péng you', ['boyfriend'], 1),
  makeWord('友好', 'yǒu hǎo', ['friendly; amicable'], 2),
];
const index = new WordIndex(words);
const find = (text: string): string[] => index.search({ text, level: null }).map((word) => word.hanzi);

describe('pinyin', () => {
  it('reads tones from marks', () => {
    expect(['mā', 'má', 'mǎ', 'mà', 'ma', 'lǚ '].map(toneOf)).toEqual([1, 2, 3, 4, 5, 3]);
  });

  it('normalises marks, spaces, digits and ü', () => {
    expect(normalisePinyin('Lǜ chá')).toBe('lucha');
    expect(normalisePinyin('lv4 cha2')).toBe('lucha');
    expect(normalisePinyin("nǚ'ér")).toBe('nuer');
  });
});

describe('dictionary search', () => {
  it('finds words by toneless, spaced or marked pinyin', () => {
    expect(find('huanjing')).toEqual(['环境']);
    expect(find('huan jing')).toEqual(['环境']);
    expect(find('huánjìng')).toEqual(['环境']);
    expect(find('lvcha')).toEqual(['绿茶']);
    expect(find('hj')).toEqual(['环境']);
  });

  it('ranks exact hanzi before partial matches', () => {
    expect(find('朋友')).toEqual(['朋友', '男朋友']);
  });

  it('ranks exact English senses first', () => {
    expect(find('tea')).toEqual(['茶', '绿茶']);
    expect(find('friend')[0]).toBe('朋友');
  });

  it('filters by level and saved words', () => {
    expect(index.search({ text: '', level: 1 })).toHaveLength(3);
    expect(index.search({ text: '', level: null, only: new Set([words[0]?.id ?? '']) }).map((word) => word.hanzi)).toEqual(['环境']);
  });

  it('treats special characters as plain text', () => {
    expect(find('tea (')).toEqual([]);
    expect(find('[')).toEqual([]);
  });
});
