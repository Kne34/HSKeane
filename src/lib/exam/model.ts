import type { DrillFocus, DrillScope, ExamLength, HskLevel } from '../../types';

export type SectionId = 'listening' | 'reading' | 'writing';

export type QuestionKind =
  | 'verify'
  | 'dialogue'
  | 'match'
  | 'bank'
  | 'reply'
  | 'judge'
  | 'passage'
  | 'cloze'
  | 'meaning'
  | 'tone'
  | 'order'
  | 'character';

export interface Line {
  tokens: string[];
  english: string;
}

export type Speaker = 'A' | 'B' | 'Q' | 'N';

export interface SpokenLine extends Line {
  speaker: Speaker;
}

export interface Option {
  tokens?: string[];
  text?: string;
  pinyin?: string;
}

export interface Question {
  id: string;
  kind: QuestionKind;
  section: SectionId;
  level: HskLevel;
  group?: string;
  audio?: SpokenLine[];
  prompt?: Line;
  blank?: number;
  statement?: Line;
  claim?: string;
  options?: Option[];
  answer: number;
  tiles?: string[][];
  end?: string;
  accepted?: string[];
  char?: string;
  strokes?: number;
  charPinyin?: string;
  why?: string;
  target?: string;
  wordIds: string[];
}

export type Response = number | number[];

export type Responses = Readonly<Record<string, Response>>;

export interface MockConfig {
  mode: 'mock';
  level: HskLevel;
  length: ExamLength;
  pinyin: boolean;
  extraWriting: boolean;
}

export interface DrillConfig {
  mode: 'practice';
  scope: DrillScope;
  focus: DrillFocus;
  length: number;
  pinyin: boolean;
  syncReviews: boolean;
}

export interface RetakeConfig {
  mode: 'retake';
  sessionId: string;
  which: 'missed' | 'all';
}

export interface TestConfig {
  mode: 'test';
  packId: string;
}

export type RunConfig = MockConfig | DrillConfig | RetakeConfig | TestConfig;

export interface SectionScore {
  section: SectionId;
  correct: number;
  total: number;
  score: number;
  counted: boolean;
}

export type SessionKind = 'mock' | 'practice' | 'learn';

export interface SessionRecord {
  id: string;
  kind: SessionKind;
  finishedAt: number;
  duration: number;
  level: HskLevel | null;
  label: string;
  items: number;
  graded: number;
  correct: number;
  sections: SectionScore[];
  total?: number;
  maximum?: number;
  passed?: boolean;
  retake?: boolean;
  packId?: string;
  wordIds?: string[];
  missed?: string[];
}

export interface SessionSnapshot {
  id: string;
  finishedAt: number;
  questions: Question[];
  responses: Record<string, Response>;
  pinyin: boolean;
}

export const SECTION_LABEL: Record<SectionId, { english: string; hanzi: string; part: string }> = {
  listening: { english: 'Listening', hanzi: '听力', part: 'Part I' },
  reading: { english: 'Reading', hanzi: '阅读', part: 'Part II' },
  writing: { english: 'Writing', hanzi: '书写', part: 'Part III' },
};
