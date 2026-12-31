import type { DrillFocus, DrillScope, HskLevel, ReviewRecord, Word } from '../../types';
import { HSK_LEVELS } from '../../types';
import { shuffle, type Random } from '../random';
import type { DrillConfig, MockConfig, Question } from './model';
import { QuestionMaker } from './questions';
import { EMPTY_SEED, type ExamLibrary, type ExamSentence, type LevelSeed } from './sources';

export const MINIMUM_WORDS = 4;

const SECONDS_PER_ITEM: Record<HskLevel, number> = { 1: 45, 2: 50, 3: 60, 4: 60, 5: 65 };
const WEAK_EASE = 2.2;
const WEAK_INTERVAL = 21;

export const mockSections = (level: HskLevel): number => (level <= 2 ? 2 : 3);
export const maximumScore = (level: HskLevel): number => mockSections(level) * 100;
export const passMark = (level: HskLevel): number => maximumScore(level) * 0.6;

export function mockItems({ level, length, extraWriting }: Pick<MockConfig, 'level' | 'length' | 'extraWriting'>): { listening: number; reading: number; writing: number } {
  if (level <= 2) return { listening: Math.ceil(length / 2), reading: Math.floor(length / 2), writing: extraWriting ? length / 3 : 0 };
  return { listening: length / 3, reading: length / 3, writing: length / 3 };
}

export const minutesFor = (level: HskLevel, items: number): number => Math.ceil((items * SECONDS_PER_ITEM[level]) / 60);

export function timeLimit(config: Pick<MockConfig, 'level' | 'length' | 'extraWriting'>): number {
  return minutesFor(config.level, Object.values(mockItems(config)).reduce((sum, count) => sum + count, 0));
}

export const isWeak = (record: ReviewRecord | undefined, now: number): boolean =>
  record !== undefined && (record.due <= now || (record.interval < WEAK_INTERVAL && (record.lapses > 0 || record.ease < WEAK_EASE)));

export function wordsInScope(
  scope: DrillScope,
  { words, records, bookmarks, now }: { words: readonly Word[]; records: ReadonlyMap<string, ReviewRecord>; bookmarks: ReadonlySet<string>; now: number },
): Word[] {
  if (scope === 'all') return [...words];
  if (scope === 'weak') return words.filter((word) => isWeak(records.get(word.id), now));
  if (scope === 'saved') return words.filter((word) => bookmarks.has(word.id));
  return words.filter((word) => word.hskLevel === scope);
}

export function pagesOf(questions: readonly Question[]): number[][] {
  const pages: number[][] = [];
  questions.forEach((question, index) => {
    const previous = questions[index - 1];
    if (question.group && previous?.group === question.group) pages.at(-1)?.push(index);
    else pages.push([index]);
  });
  return pages;
}

class Queue<T> {
  private readonly items: T[];

  constructor(items: readonly T[], random: Random) {
    this.items = shuffle(items, random);
  }

  take(count: number): T[] {
    return this.items.splice(0, count);
  }

  next(): T | null {
    return this.items.shift() ?? null;
  }
}

function collect(count: number, make: () => Question | null, taken: Set<string>): Question[] {
  const result: Question[] = [];
  for (let attempt = 0; attempt < count * 12 && result.length < count; attempt += 1) {
    const question = make();
    if (!question || taken.has(question.id)) continue;
    taken.add(question.id);
    result.push(question);
  }
  return result;
}

const cycle = <T>(items: readonly T[], random: Random): (() => T | null) => {
  let queue: T[] = [];
  return () => {
    if (queue.length === 0) queue = shuffle(items, random);
    return queue.pop() ?? null;
  };
};

const READING_MIX: Record<number, { banks: number[]; replies: number; judge: number; passages: number }> = {
  5: { banks: [4], replies: 0, judge: 0, passages: 1 },
  7: { banks: [4], replies: 0, judge: 3, passages: 0 },
  10: { banks: [5], replies: 0, judge: 3, passages: 2 },
  15: { banks: [5], replies: 5, judge: 2, passages: 3 },
  22: { banks: [5, 5], replies: 5, judge: 7, passages: 0 },
};

export function buildMock(config: MockConfig, library: ExamLibrary, random: Random = Math.random): Question[] {
  const { level } = config;
  const maker = new QuestionMaker(library, random);
  const seed: LevelSeed = library.seed[`${level}`] ?? EMPTY_SEED;
  const counts = mockItems(config);
  const taken = new Set<string>();
  const sentences = library.sentences.filter((item) => item.level === level);
  const levelWords = library.book.words.filter((word) => word.hskLevel === level);
  const nextWord = cycle(levelWords, random);
  const nextSentence = cycle(sentences, random);
  const replies = new Queue(seed.replies, random);
  const withWord = (make: (word: Word) => Question | null) => (): Question | null => {
    const word = nextWord();
    return word ? make(word) : null;
  };
  const withSentence = (make: (sentence: ExamSentence) => Question | null) => (): Question | null => {
    const sentence = nextSentence();
    return sentence ? make(sentence) : null;
  };

  const mix = level <= 2 && counts.reading === 15 ? { banks: [5], replies: 5, judge: 5, passages: 0 } : READING_MIX[counts.reading];
  const reading: Question[] = [];
  const banks = new Queue(seed.banks, random);
  for (const size of mix?.banks ?? []) {
    const bank = banks.next();
    if (bank) reading.push(...maker.bank(bank, level).slice(0, size));
  }
  const matched = replies.take(mix?.replies ?? 0);
  if (matched.length > 0) reading.push(...maker.replies(matched, level));
  reading.push(...new Queue(seed.judgments, random).take(mix?.judge ?? 0).map((item) => maker.judge(item, level)));
  reading.push(...new Queue(seed.passages ?? [], random).take(mix?.passages ?? 0).map((item) => maker.passage(item, level)));
  reading.push(...collect(counts.reading - reading.length, withWord((word) => maker.cloze(word)), taken));

  const third = Math.round(counts.listening / 3);
  const verify: Question[] = [];
  const heard = level <= 2 ? Math.floor(third / 2) : third;
  verify.push(...collect(heard, withSentence((sentence) => maker.verifySentence(sentence, sentences, level)), taken));
  verify.push(...collect(third - verify.length, withWord((word) => maker.verifyWord(word)), taken));
  const dialogues = new Queue(seed.dialogues, random).take(third).map((item) => maker.dialogue(item, level));
  const remaining = counts.listening - verify.length - dialogues.length;
  const responses = replies.take(remaining).map((item) => maker.matchReply(item, seed.replies, level));
  const answerIn = library.canListen ? 'hanzi' : 'gloss';
  const words = collect(remaining - responses.length, withWord((word) => maker.matchWord(word, answerIn)), taken);
  const listening = [...verify, ...words, ...responses, ...dialogues];

  const writing: Question[] = [];
  if (counts.writing > 0) {
    const ordered = Math.ceil(counts.writing * 0.6);
    writing.push(...new Queue(seed.orders, random).take(ordered).map((item) => maker.orderSeed(item, level)));
    writing.push(...collect(ordered - writing.length, withSentence((sentence) => maker.orderSentence(sentence, level)), taken));
    const left = counts.writing - writing.length;
    const written = collect(left, withSentence((sentence) => maker.characterFromSentence(sentence, level)), taken);
    writing.push(...written, ...collect(left - written.length, withWord((word) => maker.characterFromWord(word)), taken));
  }
  return [...listening, ...reading, ...writing];
}

type Skill = Exclude<DrillFocus, 'mixed'>;

const MIXED: readonly Skill[] = ['listening', 'reading', 'tone', 'writing', 'reading', 'listening', 'reading', 'writing', 'listening', 'tone'];

export function buildDrill(config: Pick<DrillConfig, 'scope' | 'focus' | 'length'>, pool: readonly Word[], library: ExamLibrary, random: Random = Math.random): Question[] {
  if (pool.length < MINIMUM_WORDS) return [];
  const maker = new QuestionMaker(library, random);
  const levels = config.scope === 'all' ? HSK_LEVELS : typeof config.scope === 'number' ? [config.scope] : [];
  const seeded = <T>(read: (seed: LevelSeed) => readonly T[]): Queue<{ level: HskLevel; item: T }> =>
    new Queue(levels.flatMap((level) => read(library.seed[`${level}`] ?? EMPTY_SEED).map((item) => ({ level, item }))), random);

  const dialogues = seeded((seed) => seed.dialogues);
  const replies = seeded((seed) => seed.replies);
  const judgments = seeded((seed) => seed.judgments);
  const passages = seeded((seed) => seed.passages ?? []);
  const banks = seeded((seed) => seed.banks);
  const orders = seeded((seed) => seed.orders);
  const members = new Set(pool.map((word) => word.hanzi));
  const inScope = library.sentences.filter((sentence) =>
    levels.length > 0 ? sentence.level !== undefined && levels.includes(sentence.level) : sentence.line.some((token) => members.has(token.split('|')[0] ?? '')),
  );
  const nextWord = cycle(pool, random);
  const nextHeard = cycle(inScope, random);
  const nextOrdered = cycle(inScope.filter((sentence) => sentence.order), random);

  const word = (make: (item: Word) => Question | null) => (): Question | null => {
    const item = nextWord();
    return item ? make(item) : null;
  };
  const from = <T>(queue: Queue<{ level: HskLevel; item: T }>, make: (item: T, level: HskLevel) => Question): (() => Question | null) => () => {
    const found = queue.next();
    return found ? make(found.item, found.level) : null;
  };
  const respond = from(replies, (item, level) => maker.matchReply(item, library.seed[`${level}`]?.replies ?? [], level));
  const hearSentence = (): Question | null => {
    const sentence = nextHeard();
    return sentence ? maker.verifySentence(sentence, inScope, sentence.level ?? 1) : null;
  };
  const orderFound = (): Question | null => {
    const sentence = nextOrdered();
    return sentence ? maker.orderSentence(sentence, sentence.level ?? 1) : null;
  };

  const meaning = word((item) => maker.meaning(item));
  const cloze = word((item) => maker.cloze(item));
  const recipes: Record<Skill, (() => Question | null)[]> = {
    listening: [
      word((item) => maker.matchWord(item, 'hanzi')),
      from(dialogues, (item, level) => maker.dialogue(item, level)),
      word((item) => maker.verifyWord(item)),
      respond,
      word((item) => maker.matchWord(item, 'gloss')),
      hearSentence,
    ],
    reading: [cloze, meaning, from(judgments, (item, level) => maker.judge(item, level)), cloze, from(passages, (item, level) => maker.passage(item, level)), meaning],
    writing: [from(orders, (item, level) => maker.orderSeed(item, level)), word((item) => maker.characterFromWord(item)), orderFound, word((item) => maker.characterFromWord(item))],
    tone: [word((item) => maker.tone(item, false)), library.canListen ? word((item) => maker.tone(item, true)) : word((item) => maker.tone(item, false))],
  };
  if (!library.canListen) recipes.listening = recipes.reading;

  const result: Question[] = [];
  const taken = new Set<string>();
  const turns: Record<Skill, number> = { listening: 0, reading: 0, writing: 0, tone: 0 };
  const wantsBank = config.length >= (config.focus === 'mixed' ? 20 : 10) && (config.focus === 'reading' || config.focus === 'mixed');
  const bank = wantsBank ? banks.next() : null;
  if (bank) result.push(...maker.bank(bank.item, bank.level));

  for (let slot = 0; result.length < config.length && slot < config.length * 6; slot += 1) {
    const skill = config.focus === 'mixed' ? (MIXED[slot % MIXED.length] as Skill) : config.focus;
    const options = recipes[skill];
    let made: Question | null = null;
    for (let step = 0; step < options.length && !made; step += 1) {
      const recipe = options[(turns[skill] + step) % options.length] as () => Question | null;
      for (let attempt = 0; attempt < 6 && !made; attempt += 1) {
        const question = recipe();
        if (question && !taken.has(question.id)) made = question;
      }
    }
    turns[skill] += 1;
    if (!made) continue;
    taken.add(made.id);
    result.push(made);
  }
  return result;
}

export function buildTest(words: readonly Word[], library: ExamLibrary, random: Random = Math.random): Question[] {
  const maker = new QuestionMaker(library, random);
  const listening = library.canListen;
  const recipes: ((word: Word) => Question | null)[] = [
    (word) => (listening ? maker.matchWord(word, 'hanzi') : null),
    (word) => maker.cloze(word),
    (word) => (listening ? maker.matchWord(word, 'gloss') : null),
    (word) => maker.tone(word, false),
    (word) => maker.meaning(word),
  ];
  return shuffle(words, random).flatMap((word, index) => {
    for (let step = 0; step < recipes.length; step += 1) {
      const question = recipes[(index + step) % recipes.length]?.(word);
      if (question) return [question];
    }
    return [];
  });
}
