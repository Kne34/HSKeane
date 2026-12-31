import type { HskLevel, ReviewRecord, Word } from '../src/types';

export function makeWord(hanzi: string, pinyin: string, meanings: string[], hskLevel: HskLevel = 1): Word {
  const plain = pinyin.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return {
    id: `${hanzi}_${plain.replace(/ /g, '_')}`,
    hskLevel,
    hanzi,
    pinyin,
    pinyinPlain: plain,
    tones: pinyin.split(' ').map(() => 1),
    partOfSpeech: ['noun'],
    meanings,
    characterBreakdown: [],
    exampleSentence: { hanzi: `${hanzi}。`, pinyin, pinyinParts: [pinyin], english: meanings[0] ?? '', source: 'curated', tokens: [`${hanzi}|${pinyin}`, '。'] },
  };
}

export function makeRecord(id: string, patch: Partial<ReviewRecord> = {}): ReviewRecord {
  return { id, ease: 2.5, interval: 1, repetitions: 1, lapses: 0, due: 0, reviewedAt: 0, introducedAt: 0, ...patch };
}
