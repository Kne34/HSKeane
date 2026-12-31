export type HskLevel = 1 | 2 | 3 | 4 | 5;

export const HSK_LEVELS: readonly HskLevel[] = [1, 2, 3, 4, 5];

export interface CharacterGloss {
  char: string;
  pinyin: string;
  meaning: string;
}

export interface ExampleSentence {
  hanzi: string;
  pinyin: string;
  pinyinParts: string[];
  english: string;
  source: 'tatoeba' | 'curated' | 'pattern';
}

export interface Word {
  id: string;
  hskLevel: HskLevel;
  hanzi: string;
  pinyin: string;
  pinyinPlain: string;
  tones: number[];
  partOfSpeech: string[];
  meanings: string[];
  characterBreakdown: CharacterGloss[];
  exampleSentence: ExampleSentence;
  ambiguousAudio?: boolean;
}

export interface StrokeData {
  strokes: string[];
  medians: number[][][];
  radStrokes?: number[];
}

export interface DatasetManifest {
  version: string;
  edition: string;
  totalWords: number;
  totalCharacters: number;
  levels: { level: HskLevel; words: number; characters: number }[];
}

export type Rating = 'again' | 'hard' | 'good' | 'easy';

export interface ReviewRecord {
  id: string;
  ease: number;
  interval: number;
  repetitions: number;
  lapses: number;
  due: number;
  reviewedAt: number;
  introducedAt: number;
}

export type WordStatus = 'new' | 'learning' | 'due' | 'mastered';

export interface DayActivity {
  day: string;
  wordIds: string[];
}

export type ThemeChoice = 'light' | 'dark' | 'system';

export interface Settings {
  level: HskLevel;
  sessionSize: number;
  dailyGoal: number;
  toneColors: boolean;
  autoplay: boolean;
  theme: ThemeChoice;
}

export const DEFAULT_SETTINGS: Settings = {
  level: 1,
  sessionSize: 7,
  dailyGoal: 10,
  toneColors: true,
  autoplay: true,
  theme: 'light',
};
