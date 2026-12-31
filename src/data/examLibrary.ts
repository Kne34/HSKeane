import { WordBook, type ExamLibrary } from '../lib/exam/sources';
import type { HskLevel, Word } from '../types';
import { loadSentences, loadStrokeCounts } from './dataset';
import { loadExamSeed } from './packs';

let shared: { words: readonly Word[]; book: WordBook } | null = null;

export async function openExamLibrary(words: readonly Word[], levels: readonly HskLevel[], canListen: boolean): Promise<ExamLibrary> {
  const [seed, sentences, strokes] = await Promise.all([loadExamSeed(), loadSentences(levels), loadStrokeCounts()]);
  if (shared?.words !== words) shared = { words, book: new WordBook(words) };
  return { book: shared.book, seed: seed ?? {}, sentences, canListen, strokeCount: (char) => strokes.get(char) ?? null };
}
