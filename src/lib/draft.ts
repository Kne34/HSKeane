import type { HskLevel, Word } from '../types';
import type { QuizKind, SessionMode, SessionStep } from './session';

export interface SessionSource {
  label: string;
  wordIds: string[];
  level: HskLevel | null;
  packId?: string;
}

interface SavedStep {
  kind: SessionStep['kind'];
  key: string;
  wordId: string;
  attempt?: number;
  quiz?: QuizKind;
  optionIds?: string[];
}

export interface SessionTally {
  id: string;
  elapsed: number;
  graded: number;
  correct: number;
  missed: string[];
}

export interface SessionDraft {
  mode: SessionMode;
  source: SessionSource | null;
  label: string;
  steps: SavedStep[];
  position: number;
  tally: SessionTally;
  savedAt: number;
}

export function saveSteps(steps: readonly SessionStep[]): SavedStep[] {
  return steps.map((step) => ({
    kind: step.kind,
    key: step.key,
    wordId: step.word.id,
    ...(step.kind === 'recall' ? { attempt: step.attempt } : {}),
    ...(step.kind === 'quiz' ? { quiz: step.quiz, optionIds: step.options.map((word) => word.id) } : {}),
  }));
}

export function restoreSteps(saved: readonly SavedStep[], byId: ReadonlyMap<string, Word>): SessionStep[] | null {
  const steps: SessionStep[] = [];
  for (const { kind, key, wordId, attempt = 0, quiz = 'read-meaning', optionIds = [] } of saved) {
    const word = byId.get(wordId);
    const options = optionIds.flatMap((id) => byId.get(id) ?? []);
    if (!word || options.length !== optionIds.length) return null;
    if (kind === 'recall') steps.push({ kind, key, word, attempt });
    else if (kind === 'quiz') steps.push({ kind, key, word, quiz, options });
    else steps.push({ kind, key, word });
  }
  return steps;
}
