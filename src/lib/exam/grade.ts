import type { HskLevel } from '../../types';
import { maximumScore, passMark } from './build';
import type { Question, Response, Responses, SectionId, SectionScore, SessionRecord } from './model';
import { plainText } from './ruby';

export const allowedMistakes = (strokes: number): number => Math.max(1, Math.floor(strokes / 3));

export const NOT_WRITTEN = 999;

export const isDrawn = (question: Question): boolean => question.kind === 'character' && !question.options;

export const isAnswered = (question: Question, response: Response | undefined): boolean =>
  Array.isArray(response) ? response.length === (question.tiles?.length ?? 0) : response !== undefined;

export const joinTiles = (question: Question, order: readonly number[]): string => order.map((index) => plainText(question.tiles?.[index] ?? [])).join('');

export function isCorrect(question: Question, response: Response | undefined): boolean {
  if (response === undefined) return false;
  if (question.kind === 'order') return Array.isArray(response) && (question.accepted ?? []).includes(joinTiles(question, response));
  if (Array.isArray(response)) return false;
  if (isDrawn(question)) return response <= allowedMistakes(question.strokes ?? 0);
  return response === question.answer;
}

export interface Score {
  sections: SectionScore[];
  correct: number;
  total: number;
  maximum: number;
  passed: boolean;
}

const ORDER: readonly SectionId[] = ['listening', 'reading', 'writing'];

export const percent = (correct: number, total: number): number => (total > 0 ? Math.round((correct / total) * 100) : 0);

export function sectionScores(questions: readonly Question[], responses: Responses, counted: readonly SectionId[] = ORDER): SectionScore[] {
  return ORDER.flatMap((section) => {
    const members = questions.filter((question) => question.section === section);
    if (members.length === 0) return [];
    const correct = members.filter((question) => isCorrect(question, responses[question.id])).length;
    return [{ section, correct, total: members.length, score: percent(correct, members.length), counted: counted.includes(section) }];
  });
}

export function scoreMock(level: HskLevel, questions: readonly Question[], responses: Responses): Score {
  const sections = sectionScores(questions, responses, level <= 2 ? ['listening', 'reading'] : ORDER);
  const total = sections.filter((item) => item.counted).reduce((sum, item) => sum + item.score, 0);
  return {
    sections,
    correct: sections.reduce((sum, item) => sum + item.correct, 0),
    total,
    maximum: maximumScore(level),
    passed: total >= passMark(level),
  };
}

export const missedQuestions = (questions: readonly Question[], responses: Responses): Question[] =>
  questions.filter((question) => !isCorrect(question, responses[question.id]));

export interface HistorySummary {
  quizzes: number;
  mocks: number;
  latest: SessionRecord | null;
  passRate: number | null;
  accuracy: number;
  sections: { section: SectionId; average: number }[];
  retakes: number;
}

export function summarise(sessions: readonly SessionRecord[]): HistorySummary {
  const quizzes = sessions.filter((session) => session.kind !== 'learn');
  const first = quizzes.filter((session) => !session.retake);
  const mocks = first.filter((session) => session.kind === 'mock');
  const latest = [...quizzes].sort((a, b) => b.finishedAt - a.finishedAt)[0] ?? null;
  const graded = first.reduce((sum, session) => sum + session.graded, 0);
  const correct = first.reduce((sum, session) => sum + session.correct, 0);
  const sections = ORDER.flatMap((section) => {
    const results = first.flatMap((session) => session.sections.filter((item) => item.section === section));
    if (results.length === 0) return [];
    return [{ section, average: percent(results.reduce((sum, item) => sum + item.correct, 0), results.reduce((sum, item) => sum + item.total, 0)) }];
  });
  return {
    quizzes: quizzes.length,
    mocks: mocks.length,
    latest,
    passRate: mocks.length > 0 ? percent(mocks.filter((session) => session.passed).length, mocks.length) : null,
    accuracy: percent(correct, graded),
    sections,
    retakes: quizzes.length - first.length,
  };
}
