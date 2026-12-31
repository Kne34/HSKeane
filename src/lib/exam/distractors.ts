import type { Word } from '../../types';
import { shuffle, type Random } from '../random';
import { conciseGloss, sharesMeaning } from './gloss';

const NEAR = 30;

const lengthOf = (word: Word): number => [...word.hanzi].length;

function closeness(target: Word, word: Word): number {
  let points = 0;
  if (word.partOfSpeech.some((part) => target.partOfSpeech.includes(part))) points += 4;
  points -= Math.abs(lengthOf(target) - lengthOf(word));
  points -= Math.abs(conciseGloss(target.meanings).length - conciseGloss(word.meanings).length) / 20;
  return points;
}

export function pickDistractors(target: Word, words: readonly Word[], count: number, random: Random = Math.random): Word[] {
  const eligible = words.filter(
    (word) =>
      word.hanzi !== target.hanzi &&
      word.pinyinPlain !== target.pinyinPlain &&
      !word.hanzi.includes(target.hanzi) &&
      !target.hanzi.includes(word.hanzi) &&
      !sharesMeaning(target.meanings, [conciseGloss(word.meanings)]) &&
      !sharesMeaning([conciseGloss(target.meanings)], word.meanings),
  );
  const sameLevel = eligible.filter((word) => word.hskLevel === target.hskLevel);
  const pool = sameLevel.length >= count ? sameLevel : eligible;
  const ranked = shuffle(pool, random)
    .map((word) => ({ word, points: closeness(target, word) }))
    .sort((a, b) => b.points - a.points)
    .slice(0, Math.max(NEAR, count))
    .map((item) => item.word);

  const chosen: Word[] = [];
  const consider = (candidates: readonly Word[]): void => {
    for (const word of candidates) {
      if (chosen.length === count) return;
      const repeated = chosen.some(
        (item) => item.hanzi === word.hanzi || item.pinyinPlain === word.pinyinPlain || sharesMeaning([conciseGloss(item.meanings)], [conciseGloss(word.meanings)]),
      );
      if (!repeated) chosen.push(word);
    }
  };
  consider(shuffle(ranked, random));
  if (chosen.length < count) consider(pool.filter((word) => !chosen.includes(word)));
  return chosen;
}
