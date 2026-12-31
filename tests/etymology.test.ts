import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CharacterOrigin, WordOriginEntry } from '../src/types';
import { cleanHint, describeCharacter, shortDefinition } from '../scripts/lib/etymology.mjs';
import { componentMeaning, directParts, layoutLabel } from '../scripts/lib/radicals.mjs';
import { splitTiles } from '../scripts/lib/tiles.mjs';

const BANNED = /[\u2012-\u2015\u00b7\u2022\u2027\u2219\u22c5\u30fb]/;
const origins = JSON.parse(readFileSync('src/data/wordOriginsSeed.json', 'utf8')) as WordOriginEntry[];
const starter = JSON.parse(readFileSync('public/starter/char-etymology.json', 'utf8')) as { chars: Record<string, CharacterOrigin> };

describe('imported character origins', () => {
  it('removes dashes and dots from hints and definitions', () => {
    const hint = cleanHint('A person\u00a0\u4EBB \u2014 leaning \u2013 on \u2022 a tree\u00b7');
    expect(hint).toBe('A person \u4EBB, leaning, on a tree');
    expect(shortDefinition('river \u2014 stream; surname; KangXi radical 85')).toBe('river, stream');
  });

  it('turns layout symbols into words', () => {
    expect(layoutLabel('\u2FF0\u6C35\u53EF')).toBe('Left / Right');
    expect(layoutLabel('\u2FF1\u8279\u5316')).toBe('Top / Bottom');
    expect(layoutLabel('\u2FF4\u56D7\u7389')).toBe('Enclosed');
    expect(layoutLabel('\uFF1F')).toBe('Single structure');
    expect(directParts('\u2FF0\u6C35\u2FF1\u5341\u53E3')).toEqual(['\u6C35']);
    expect(directParts('\u2FF0\u6C35\u53EF')).toEqual(['\u6C35', '\u53EF']);
  });

  it('names common radicals in plain English', () => {
    const expected = { 氵: 'water', 忄: 'heart and emotion', 口: 'mouth and speech', 木: 'wood and trees', 扌: 'hand', 艹: 'plants', 钅: 'metal', 门: 'gate', 贝: 'shell and money' };
    for (const [radical, meaning] of Object.entries(expected)) expect(componentMeaning(radical, '')).toBe(meaning);
    expect(componentMeaning('阝', '⿰阝日')).toBe('hill');
    expect(componentMeaning('阝', '⿰者阝')).toBe('town');
  });

  it('claims nothing when a character has no recorded origin', () => {
    const plain = describeCharacter({ character: '的', definition: 'aim', pinyin: ['de'], decomposition: '⿰白勺', radical: '白' }, new Map());
    expect(plain).not.toHaveProperty('type');
    expect(plain).not.toHaveProperty('hint');
    expect(plain).toMatchObject({ radicalMeaning: 'white', structure: 'Left / Right', definition: 'aim' });
  });

  it('separates the meaning part from the sound part', () => {
    const characters = new Map([['可', { character: '可', definition: 'may', pinyin: ['kě'] }]]);
    const river = describeCharacter(
      { character: '河', definition: 'river', pinyin: ['hé'], decomposition: '⿰氵可', radical: '氵', etymology: { type: 'pictophonetic', semantic: '氵', phonetic: '可', hint: 'water' } },
      characters,
    );
    expect(river).toMatchObject({ type: 'phonosemantic', meaningPart: { part: '氵', meaning: 'water' }, soundPart: { part: '可', pinyin: 'kě' } });
  });

  it('ships a clean starter subset', () => {
    const text = JSON.stringify(starter);
    expect(Object.keys(starter.chars).length).toBeGreaterThan(80);
    expect(text).not.toMatch(BANNED);
    expect(text).not.toMatch(/[\u2FF0-\u2FFB]/);
  });
});

describe('curated word origins', () => {
  it('covers at least sixty words, including the required classics', () => {
    const words = new Set(origins.map((entry) => entry.hanzi));
    expect(words.size).toBe(origins.length);
    expect(words.size).toBeGreaterThanOrEqual(60);
    for (const word of '东西 马上 放心 小心 矛盾 感冒 明白 影响 加油 知道 照顾 厉害 舒服 随便 经济 原来 意思 认真 习惯 办法 咖啡 沙发'.split(' ')) expect(words, word).toContain(word);
    for (const word of ['咖啡', '沙发']) expect(origins.find((entry) => entry.hanzi === word)?.originTag).toBe('Loanword');
  });

  it('keeps every note short and correctly shaped', () => {
    const tags = ['Metaphor', 'Historical', 'Literal Shift', 'Loanword', 'Classical', 'Direct Compound'];
    for (const entry of origins) {
      expect(tags).toContain(entry.originTag);
      expect(entry.parts, entry.hanzi).toHaveLength([...entry.hanzi].length);
      expect(entry.literal.length).toBeGreaterThan(0);
      expect(entry.why.split(/[.?!] /).length, entry.hanzi).toBeLessThanOrEqual(2);
      expect(JSON.stringify(entry)).not.toMatch(BANNED);
    }
  });
});

describe('sentence reordering tiles', () => {
  const lexicon = new Map(
    Object.entries({ 我: ['pronoun'], 明天: ['noun'], 去: ['verb'], 学校: ['noun'], 图书馆: ['noun'], 看: ['verb'], 书: ['noun'], 和: ['conjunction'], 你: ['pronoun'], 应该: ['verb'], 自己: ['pronoun'], 做: ['verb'], 能: ['verb'] }).map(([hanzi, parts]) => [hanzi, { parts }]),
  );
  const tilesOf = (tokens: string[]): string[] | null => {
    const split = splitTiles(tokens, lexicon);
    if (!split) return null;
    let cursor = 0;
    return split.sizes.map((size: number) => tokens.slice(cursor, (cursor += size)).join(''));
  };

  it('keeps particles attached and allows a time word to lead', () => {
    expect(tilesOf(['你', '应该', '自己', '做', '了', '。'])).toEqual(['你', '应该', '自己', '做了']);
    expect(splitTiles(['我', '明天', '能', '去', '。'], lexicon)?.alternates).toEqual([[1, 0, 2, 3]]);
  });

  it('refuses sentences whose order is not unique', () => {
    expect(tilesOf(['我', '和', '你', '去', '学校', '。'])).toBeNull();
    expect(tilesOf(['我', '去', '。'])).toBeNull();
    expect(tilesOf(['我', '去', '，', '你', '看', '书', '。'])).toBeNull();
  });
});
