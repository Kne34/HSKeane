import { PageBar } from '../components/Controls';
import { LessonWords } from '../components/LessonWords';
import type { SessionSource } from '../lib/draft';
import { accuracyOf, formatDate, formatDuration, formatTime } from '../lib/exam/labels';
import { useNow } from '../lib/useNow';
import { missedSession, sessionFrom } from '../state/lessons';
import { goBack, replaceOverlay } from '../state/navigation';
import { useApp } from '../state/store';

export function LessonReport({ id }: { id: string }) {
  const now = useNow();
  const record = useApp((state) => state.sessions.find((session) => session.id === id));
  const byId = useApp((state) => state.byId);
  if (!record) return null;
  const words = (record.wordIds ?? []).flatMap((wordId) => byId.get(wordId) ?? []);
  const missed = record.missed ?? [];
  const source: SessionSource = { label: record.label, wordIds: words.map((word) => word.id), level: record.level, ...(record.packId ? { packId: record.packId } : {}) };

  return (
    <div className="page">
      <PageBar title="Session Report" onClose={goBack} icon="close" />
      <div className="page-scroll">
        <header className="report-head">
          <h2>{record.label}</h2>
          <p>
            <span>{formatDate(record.finishedAt)}</span>
            <span>{formatTime(record.finishedAt)}</span>
            <span>{formatDuration(record.duration)}</span>
          </p>
        </header>
        {record.graded > 0 ? (
          <section className="total" aria-label="Result">
            <div className="total-figure">
              <strong>{accuracyOf(record)}%</strong>
              <span>
                {record.correct} of {record.graded} correct
              </span>
            </div>
          </section>
        ) : null}
        {missed.length > 0 ? (
          <button type="button" className="button button-outline practice-missed" onClick={() => replaceOverlay(missedSession(missed, source))}>
            Practice missed words ({missed.length})
          </button>
        ) : null}
        <LessonWords words={words} missed={missed} now={now} />
      </div>
      <footer className="step-actions">
        <button type="button" className="button button-primary" disabled={words.length === 0} onClick={() => replaceOverlay(sessionFrom(source))}>
          Learn again
        </button>
      </footer>
    </div>
  );
}
