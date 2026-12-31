import type { SessionSource } from '../lib/draft';
import type { LessonPack } from '../lib/lessonPacks';
import type { Overlay } from './navigation';

type SessionOverlay = Extract<Overlay, { type: 'session' }>;

export const sourceOf = (pack: LessonPack): SessionSource => ({ label: pack.title, wordIds: pack.words.map((word) => word.id), level: pack.level, packId: pack.id });

export const sessionFrom = (source: SessionSource): SessionOverlay => ({ type: 'session', mode: 'lesson', seed: Date.now(), source });

export const resumeSession = (): SessionOverlay => ({ type: 'session', mode: 'lesson', seed: Date.now(), resume: true });

export const missedSession = (missed: readonly string[], source: SessionSource | null): SessionOverlay =>
  sessionFrom({ label: 'Missed words', wordIds: [...missed], level: source?.level ?? null, ...(source?.packId ? { packId: source.packId } : {}) });
