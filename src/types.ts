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
  tokens?: string[];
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
  extras?: string[];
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

export interface CharacterPart {
  part: string;
  meaning: string | null;
}

export interface CharacterOrigin {
  definition: string | null;
  pinyin: string[];
  radical: string;
  radicalMeaning: string | null;
  structure: string;
  parts: CharacterPart[];
  type?: 'pictographic' | 'ideographic' | 'phonosemantic';
  meaningPart?: CharacterPart;
  soundPart?: { part: string; pinyin: string | null };
  hint?: string;
}

export type OriginTag = 'Metaphor' | 'Historical' | 'Literal Shift' | 'Loanword' | 'Classical' | 'Direct Compound';

export interface WordOriginEntry {
  hanzi: string;
  literal: string;
  parts: string[];
  why: string;
  originTag: OriginTag;
}

export interface WordTheme {
  id: string;
  title: string;
  hanzi: string;
  words: string[];
}

export interface PackProgress {
  id: string;
  sessions: number;
  tests: number;
  best: number | null;
  missed: string[];
  studiedAt: number;
}

export type ThemeChoice = 'light' | 'dark' | 'system';

export type ExamLength = 15 | 30 | 45;
export type DrillScope = 'all' | HskLevel | 'weak' | 'saved';
export type DrillFocus = 'mixed' | 'listening' | 'reading' | 'writing' | 'tone';

export interface QuizPreferences {
  examLength: ExamLength;
  extraWriting: boolean;
  focus: DrillFocus;
  drillLength: number;
  syncReviews: boolean;
}

export interface Settings {
  level: HskLevel;
  sessionSize: number;
  dailyGoal: number;
  toneColors: boolean;
  autoplay: boolean;
  theme: ThemeChoice;
  quiz: QuizPreferences;
}

export const DEFAULT_SETTINGS: Settings = {
  level: 1,
  sessionSize: 7,
  dailyGoal: 10,
  toneColors: true,
  autoplay: true,
  theme: 'light',
  quiz: { examLength: 15, extraWriting: false, focus: 'mixed', drillLength: 10, syncReviews: true },
};
