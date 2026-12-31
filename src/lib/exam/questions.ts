import type { HskLevel, Word } from '../../types';
import { shuffle, type Random } from '../random';
import { pickDistractors } from './distractors';
import { conciseGloss, sharesMeaning } from './gloss';
import type { Option, Question, SpokenLine } from './model';
import { plainText, splitToken } from './ruby';
import { toLine, type ExamLibrary, type ExamSentence, type LevelSeed } from './sources';
import { changesWhenSpoken, toneOptions } from './tones';

const STUDY_WORDS = 3;
const MAXIMUM_STROKES = 16;

export const wordToken = (word: Word): string => `${word.hanzi}|${word.pinyin}`;

const spokenWord = (word: Word): SpokenLine[] => [{ speaker: 'N', tokens: [wordToken(word)], english: conciseGloss(word.meanings) }];

const explain = (word: Word): string => `${word.hanzi} (${word.pinyin}) means ${conciseGloss(word.meanings)}.`;

function arrange(options: Option[], random: Random): { options: Option[]; answer: number } {
  const order = shuffle(options.map((_, index) => index), random);
  return { options: order.map((index) => options[index] as Option), answer: order.indexOf(0) };
}

export class QuestionMaker {
  private readonly library: ExamLibrary;
  private readonly random: Random;
  private readonly peers = new Map<HskLevel, Word[]>();

  constructor(library: ExamLibrary, random: Random) {
    this.library = library;
    this.random = random;
  }

  private distractors(word: Word, count: number): Word[] {
    let peers = this.peers.get(word.hskLevel);
    if (!peers) {
      peers = this.library.book.words.filter((item) => item.hskLevel === word.hskLevel);
      this.peers.set(word.hskLevel, peers);
    }
    const chosen = pickDistractors(word, peers, count, this.random);
    return chosen.length === count ? chosen : pickDistractors(word, this.library.book.words, count, this.random);
  }

  private study(...lines: (readonly string[])[]): string[] {
    return this.library.book.hardest(lines, STUDY_WORDS);
  }

  verifyWord(word: Word): Question | null {
    if (word.ambiguousAudio) return null;
    const truth = this.random() < 0.5;
    const other = this.distractors(word, 1)[0];
    if (!truth && !other) return null;
    const claim = truth || !other ? conciseGloss(word.meanings) : conciseGloss(other.meanings);
    return {
      id: `verify-${word.id}`, kind: 'verify', section: 'listening', level: word.hskLevel, audio: spokenWord(word),
      claim, answer: truth ? 1 : 0, why: explain(word), target: word.id, wordIds: [word.id],
    };
  }

  verifySentence(sentence: ExamSentence, others: readonly ExamSentence[], level: HskLevel): Question | null {
    const truth = this.random() < 0.5;
    const other = shuffle(others, this.random).find(
      (item) =>
        item.id !== sentence.id &&
        item.english.at(-1) === sentence.english.at(-1) &&
        !sharesMeaning([item.english], [sentence.english]) &&
        Math.abs(item.english.length - sentence.english.length) < 12,
    );
    if (!truth && !other) return null;
    return {
      id: `hear-${sentence.id}`, kind: 'verify', section: 'listening', level,
      audio: [{ speaker: 'N', tokens: sentence.line, english: sentence.english }],
      claim: truth || !other ? sentence.english : other.english, answer: truth ? 1 : 0,
      why: `The recording says: ${sentence.english}`, wordIds: this.study(sentence.line),
    };
  }

  matchWord(word: Word, answerIn: 'hanzi' | 'gloss'): Question | null {
    if (word.ambiguousAudio) return null;
    const others = this.distractors(word, 3);
    if (others.length < 3) return null;
    const options = [word, ...others].map((item): Option => (answerIn === 'hanzi' ? { tokens: [wordToken(item)] } : { text: conciseGloss(item.meanings) }));
    return {
      id: `match-${answerIn}-${word.id}`, kind: 'match', section: 'listening', level: word.hskLevel, audio: spokenWord(word),
      ...arrange(options, this.random), why: explain(word), target: word.id, wordIds: [word.id],
    };
  }

  matchReply(item: LevelSeed['replies'][number], all: LevelSeed['replies'], level: HskLevel): Question {
    const others = shuffle(all.filter((other) => other.id !== item.id), this.random).slice(0, 3);
    return {
      id: `respond-${item.id}`, kind: 'match', section: 'listening', level,
      audio: [{ speaker: 'N', ...toLine(item.prompt) }],
      ...arrange([item, ...others].map((other) => ({ tokens: other.reply.line, text: other.reply.en })), this.random),
      why: `${item.prompt.en} ${item.reply.en}`, wordIds: this.study(item.prompt.line, item.reply.line),
    };
  }

  dialogue(item: LevelSeed['dialogues'][number], level: HskLevel): Question {
    return {
      id: `dialogue-${item.id}`, kind: 'dialogue', section: 'listening', level,
      audio: [{ speaker: 'A', ...toLine(item.a) }, { speaker: 'B', ...toLine(item.b) }, { speaker: 'Q', ...toLine(item.question) }],
      ...arrange(item.options.map((tokens) => ({ tokens })), this.random),
      why: item.why, wordIds: this.study(item.a.line, item.b.line),
    };
  }

  bank(item: LevelSeed['banks'][number], level: HskLevel): Question[] {
    const answers = item.items.map((entry) => entry.line[entry.blank] as string);
    const shared = shuffle([...answers, item.extra], this.random);
    const options = shared.map((token): Option => ({ tokens: [token] }));
    return shuffle(item.items.map((entry, index) => ({ entry, index })), this.random).map(({ entry, index }) => {
      const token = answers[index] as string;
      const word = this.library.book.find(token);
      return {
        id: `bank-${item.id}-${index}`, kind: 'bank', section: 'reading', level, group: item.id,
        prompt: { tokens: entry.line, english: entry.en }, blank: entry.blank, options, answer: shared.indexOf(token),
        why: word ? `${explain(word)} ${entry.en}` : entry.en, ...(word ? { target: word.id } : {}), wordIds: word ? [word.id] : [],
      };
    });
  }

  replies(items: LevelSeed['replies'], level: HskLevel): Question[] {
    const order = shuffle(items, this.random);
    const options = order.map((item): Option => ({ tokens: item.reply.line, text: item.reply.en }));
    const group = `reply-${items.map((item) => item.id).join('-')}`;
    return shuffle(items, this.random).map((item) => ({
      id: `reply-${item.id}`, kind: 'reply', section: 'reading', level, group, prompt: toLine(item.prompt), options, answer: order.indexOf(item),
      why: `${item.prompt.en} ${item.reply.en}`, wordIds: this.study(item.prompt.line, item.reply.line),
    }));
  }

  judge(item: LevelSeed['judgments'][number], level: HskLevel): Question {
    return {
      id: `judge-${item.id}`, kind: 'judge', section: 'reading', level, prompt: toLine(item.text), statement: toLine(item.statement),
      answer: item.answer ? 1 : 0, why: `${item.text.en} The statement says: ${item.statement.en}`, wordIds: this.study(item.text.line),
    };
  }

  passage(item: NonNullable<LevelSeed['passages']>[number], level: HskLevel): Question {
    return {
      id: `passage-${item.id}`, kind: 'passage', section: 'reading', level, prompt: toLine(item.text),
      ...arrange(item.options.map((tokens) => ({ tokens })), this.random), why: item.why, wordIds: this.study(item.text.line),
    };
  }

  meaning(word: Word): Question | null {
    const others = this.distractors(word, 3);
    if (others.length < 3) return null;
    return {
      id: `meaning-${word.id}`, kind: 'meaning', section: 'reading', level: word.hskLevel, prompt: { tokens: [wordToken(word)], english: '' },
      ...arrange([word, ...others].map((item) => ({ text: conciseGloss(item.meanings) })), this.random),
      why: explain(word), target: word.id, wordIds: [word.id],
    };
  }

  cloze(word: Word): Question | null {
    const { tokens, english } = word.exampleSentence;
    const blank = tokens?.findIndex((token) => splitToken(token).hanzi === word.hanzi) ?? -1;
    const others = blank < 0 ? [] : this.distractors(word, 3);
    if (!tokens || others.length < 3 || tokens.length < 4) return null;
    return {
      id: `cloze-${word.id}`, kind: 'cloze', section: 'reading', level: word.hskLevel, prompt: { tokens, english }, blank,
      ...arrange([word, ...others].map((item) => ({ tokens: [wordToken(item)] })), this.random),
      why: explain(word), target: word.id, wordIds: [word.id],
    };
  }

  tone(word: Word, heard: boolean): Question | null {
    if (heard && (word.ambiguousAudio || changesWhenSpoken(word.hanzi, word.pinyin))) return null;
    const variants = toneOptions(word.pinyin, this.library.book.readingsOf(word.hanzi), this.random, heard);
    if (variants.length < 3) return null;
    return {
      id: `tone-${heard ? 'hear' : 'read'}-${word.id}`, kind: 'tone', section: heard ? 'listening' : 'reading', level: word.hskLevel,
      ...(heard ? { audio: spokenWord(word) } : { prompt: { tokens: [`${word.hanzi}|`], english: '' } }),
      ...arrange([word.pinyin, ...variants].map((pinyin) => ({ pinyin })), this.random),
      why: explain(word), target: word.id, wordIds: [word.id],
    };
  }

  private reorder(id: string, tiles: string[][], end: string, english: string, alternates: number[][], level: HskLevel): Question {
    const canonical = tiles.map(plainText);
    const accepted = [canonical, ...alternates.map((order) => order.map((index) => canonical[index] ?? ''))].map((parts) => parts.join(''));
    let mixed = shuffle(tiles, this.random);
    for (let attempt = 0; attempt < 8 && accepted.includes(mixed.map(plainText).join('')); attempt += 1) mixed = shuffle(tiles, this.random);
    if (accepted.includes(mixed.map(plainText).join(''))) mixed = [...tiles.slice(1), tiles[0] as string[]];
    return {
      id: `order-${id}`, kind: 'order', section: 'writing', level, prompt: { tokens: [...tiles.flat(), end], english },
      tiles: mixed, end, accepted, answer: 0, why: english, wordIds: this.study(tiles.flat()),
    };
  }

  orderSeed(item: LevelSeed['orders'][number], level: HskLevel): Question {
    return this.reorder(item.id, item.tiles, item.end, item.en, item.alternates, level);
  }

  orderSentence(sentence: ExamSentence, level: HskLevel): Question | null {
    if (!sentence.order) return null;
    const tiles: string[][] = [];
    let cursor = 0;
    for (const size of sentence.order.sizes) {
      tiles.push(sentence.line.slice(cursor, cursor + size));
      cursor += size;
    }
    return this.reorder(sentence.id, tiles, sentence.line[cursor] ?? '。', sentence.english, sentence.order.alternates, level);
  }

  character(tokens: readonly string[], english: string, word: Word, id: string): Question | null {
    const blank = tokens.findIndex((token) => splitToken(token).hanzi === word.hanzi);
    if (blank < 0 || tokens.length < 3) return null;
    const { pinyin } = splitToken(tokens[blank] as string);
    const syllables = pinyin.split(' ');
    const chars = [...word.hanzi];
    if (syllables.length !== chars.length) return null;
    const drawable = chars.flatMap((char, index) => {
      const strokes = this.library.strokeCount(char);
      return strokes !== null && strokes <= MAXIMUM_STROKES ? [{ char, index, strokes }] : [];
    });
    const choice = drawable[Math.floor(this.random() * drawable.length)];
    const index = choice?.index ?? 0;
    const char = chars[index] as string;
    const base: Question = {
      id: `write-${id}`, kind: 'character', section: 'writing', level: word.hskLevel, prompt: { tokens: [...tokens], english }, blank,
      char, charPinyin: syllables[index] ?? '', answer: 0, why: explain(word), target: word.id, wordIds: [word.id],
    };
    if (choice) return { ...base, strokes: choice.strokes };
    const others = new Set<string>();
    for (const item of this.distractors(word, 8)) for (const other of item.hanzi) if (!word.hanzi.includes(other)) others.add(other);
    const picks = shuffle([...others], this.random).slice(0, 3);
    if (picks.length < 3) return null;
    return { ...base, ...arrange([char, ...picks].map((item) => ({ tokens: [`${item}|`] })), this.random) };
  }

  characterFromWord(word: Word): Question | null {
    const { tokens, english } = word.exampleSentence;
    return tokens ? this.character(tokens, english, word, word.id) : null;
  }

  characterFromSentence(sentence: ExamSentence, level: HskLevel): Question | null {
    const candidates = sentence.line.flatMap((token) => {
      const word = this.library.book.find(token);
      return word && word.hskLevel === level ? [word] : [];
    });
    const word = candidates[Math.floor(this.random() * candidates.length)];
    return word ? this.character(sentence.line, sentence.english, word, `${sentence.id}-${word.id}`) : null;
  }
}
