import { useEffect, useMemo, useState } from 'react';
import { PageBar } from '../components/Controls';
import { ReviewCard } from '../components/ReviewCard';
import { Hanzi } from '../components/Text';
import { readSnapshot } from '../data/history';
import { missedQuestions } from '../lib/exam/grade';
import { accuracyOf, formatDate, formatDuration, formatTime } from '../lib/exam/labels';
import { SECTION_LABEL, type SessionRecord, type SessionSnapshot } from '../lib/exam/model';
import { speech } from '../lib/speech';
import { goBack, openOverlay, replaceOverlay } from '../state/navigation';
import { useApp } from '../state/store';

function useSnapshot(id: string): SessionSnapshot | null | undefined {
  const [snapshot, setSnapshot] = useState<SessionSnapshot | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    readSnapshot(id).then(
      (found) => active && setSnapshot(found),
      () => active && setSnapshot(null),
    );
    return () => {
      active = false;
    };
  }, [id]);
  return snapshot;
}

const retake = (sessionId: string, which: 'missed' | 'all'): void => replaceOverlay({ type: 'run', config: { mode: 'retake', sessionId, which }, seed: Date.now() });

export function Report({ id }: { id: string }) {
  const record = useApp((state) => state.sessions.find((session) => session.id === id));
  const snapshot = useSnapshot(id);
  if (!record) return null;
  const missed = snapshot ? missedQuestions(snapshot.questions, snapshot.responses).length : 0;
  const mock = record.kind === 'mock';

  return (
    <div className="page">
      <PageBar title="Score Report" onClose={goBack} icon="close" />
      <div className="page-scroll report">
        <header className="report-head">
          <h2>
            {mock ? `HSK ${record.level ?? ''} Mock Exam` : record.packId ? record.label : 'Practice Drill'}
          </h2>
          <p>
            {mock || record.packId ? null : <span>{record.label}</span>}
            {record.retake ? <span>Retake</span> : null}
            <span>{formatDate(record.finishedAt)}</span>
            <span>{formatTime(record.finishedAt)}</span>
            <span>{formatDuration(record.duration)}</span>
          </p>
        </header>
        {mock ? <MockTotal record={record} /> : <DrillTotal record={record} />}
        <ul className="score-bars">
          {record.sections.map((item) => (
            <li key={item.section}>
              <div className="score-line">
                <span>
                  {SECTION_LABEL[item.section].english} <Hanzi>{SECTION_LABEL[item.section].hanzi}</Hanzi>
                </span>
                <span className="score-value">{mock && item.counted ? `${item.score} / 100` : `${item.correct} of ${item.total}`}</span>
              </div>
              <div className="score-bar" role="img" aria-label={`${item.score} percent`} data-low={item.score < 60}>
                <span style={{ width: `${item.score}%` }} />
              </div>
              {mock && !item.counted ? <small>Extra practice, not counted in the total</small> : null}
            </li>
          ))}
        </ul>
        {snapshot === null ? <p className="summary-note">The questions from this session are no longer stored. Full reports are kept for the latest 50 sessions.</p> : null}
        {snapshot ? (
          <div className="report-actions">
            <button type="button" className="button button-outline" disabled={missed === 0} onClick={() => openOverlay({ type: 'review', id, only: 'missed' })}>
              {missed === 0 ? 'No mistakes' : `Review Mistakes (${missed})`}
            </button>
            <button type="button" className="button button-outline" onClick={() => openOverlay({ type: 'review', id, only: 'all' })}>
              Review All
            </button>
            <button type="button" className="button button-outline" disabled={missed === 0} onClick={() => retake(id, 'missed')}>
              Retake Missed
            </button>
            <button type="button" className="button button-outline" onClick={() => retake(id, 'all')}>
              Retake All
            </button>
          </div>
        ) : null}
      </div>
      <footer className="step-actions">
        {record.packId ? (
          <button type="button" className="button button-primary" onClick={goBack}>
            Done
          </button>
        ) : (
          <button type="button" className="button button-primary" onClick={() => replaceOverlay({ type: 'exam', mode: mock ? 'mock' : 'practice' })}>
            New Quiz
          </button>
        )}
      </footer>
    </div>
  );
}

function MockTotal({ record }: { record: SessionRecord }) {
  const total = record.total ?? 0;
  const maximum = record.maximum ?? 200;
  const pass = maximum * 0.6;
  return (
    <section className="total" aria-label="Total score">
      <div className="total-figure">
        <strong>{total}</strong>
        <span>/ {maximum}</span>
      </div>
      <span className="stamp" data-passed={record.passed}>
        {record.passed ? 'PASS' : 'KEEP GOING'}
      </span>
      <div className="total-bar" role="img" aria-label={`${total} of ${maximum}, pass line ${pass}`} data-low={!record.passed}>
        <span className="total-fill" style={{ width: `${(total / maximum) * 100}%` }} />
        <span className="pass-line" />
      </div>
      <p className="pass-label">Pass line {pass}</p>
    </section>
  );
}

function DrillTotal({ record }: { record: SessionRecord }) {
  return (
    <section className="total" aria-label="Result">
      <div className="total-figure">
        <strong>{accuracyOf(record)}%</strong>
        <span>
          {record.correct} of {record.graded} correct
        </span>
      </div>
    </section>
  );
}

const PAGE = 12;

export function Review({ id, only }: { id: string; only: 'missed' | 'all' }) {
  const snapshot = useSnapshot(id);
  const [shown, setShown] = useState(PAGE);
  useEffect(() => () => speech.stop(), []);
  const items = useMemo(() => {
    if (!snapshot) return [];
    const wanted = only === 'all' ? snapshot.questions : missedQuestions(snapshot.questions, snapshot.responses);
    return wanted.map((question) => ({ question, number: snapshot.questions.indexOf(question) + 1 }));
  }, [snapshot, only]);

  return (
    <div className="page">
      <PageBar title={only === 'all' ? 'Review All' : 'Review Mistakes'} onClose={goBack} />
      <div className="page-scroll">
        {items.slice(0, shown).map(({ question, number }) => (
          <ReviewCard key={question.id} question={question} response={snapshot?.responses[question.id]} number={number} />
        ))}
        {items.length > shown ? (
          <button type="button" className="button button-outline" onClick={() => setShown(shown + PAGE)}>
            Show more
          </button>
        ) : null}
      </div>
    </div>
  );
}
