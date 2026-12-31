import { useMemo, useState } from 'react';
import { summarise } from '../lib/exam/grade';
import { formatDate, formatDuration, resultLabel } from '../lib/exam/labels';
import { SECTION_LABEL, type SessionKind, type SessionRecord } from '../lib/exam/model';
import { openOverlay } from '../state/navigation';
import { clearHistory, useApp } from '../state/store';
import { Confirm } from './Confirm';
import { Toggle } from './Controls';
import { Icon } from './Icon';

const FILTERS: readonly { value: SessionKind | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'mock', label: 'Mock Exam' },
  { value: 'practice', label: 'Practice' },
  { value: 'learn', label: 'Learn' },
];
const KIND: Record<Exclude<SessionKind, 'mock'>, string> = { practice: 'Practice', learn: 'Learn' };
const FIRST_ROWS = 8;
const MORE_ROWS = 20;

export function QuizSummary() {
  const sessions = useApp((state) => state.sessions);
  const summary = useMemo(() => summarise(sessions), [sessions]);
  return (
    <section aria-labelledby="quiz-summary-title">
      <h2 id="quiz-summary-title" className="section-label">
        Exam and Quiz Summary
      </h2>
      {summary.quizzes === 0 ? (
        <p className="history-empty">Finish a mock exam or a practice drill and your scores will appear here.</p>
      ) : (
        <>
          <div className="summary-figures">
            <Figure value={summary.latest ? resultLabel(summary.latest) : ''} label="Latest score" />
            <Figure value={summary.passRate === null ? 'No exams' : `${summary.passRate}%`} label="Pass rate" quiet={summary.passRate === null} />
            <Figure value={String(summary.quizzes)} label="Quizzes taken" />
            <Figure value={`${summary.accuracy}%`} label="Average accuracy" />
          </div>
          <ul className="score-bars">
            {summary.sections.map((item) => (
              <li key={item.section}>
                <div className="score-line">
                  <span>{SECTION_LABEL[item.section].english} average</span>
                  <span className="score-value">{item.average}%</span>
                </div>
                <div className="score-bar" role="img" aria-label={`${item.average} percent`} data-low={item.average < 60}>
                  <span style={{ width: `${item.average}%` }} />
                </div>
              </li>
            ))}
          </ul>
          {summary.retakes > 0 ? <p className="history-empty">Averages use first attempts only. Retakes are listed below.</p> : null}
        </>
      )}
    </section>
  );
}

function Figure({ value, label, quiet = false }: { value: string; label: string; quiet?: boolean }) {
  return (
    <div data-quiet={quiet}>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function HistoryRow({ session }: { session: SessionRecord }) {
  const content = (
    <>
      <span className="history-main">
        <span className="history-title">
          {session.kind === 'mock' ? `HSK ${session.level ?? ''} Mock Exam` : session.label}
        </span>
        <span className="history-meta">
          {session.kind !== 'mock' ? <span>{KIND[session.kind]}</span> : null}
          {session.retake ? <span>Retake</span> : null}
          <span>{formatDate(session.finishedAt)}</span>
          <span>{formatDuration(session.duration)}</span>
        </span>
      </span>
      <span className="result-badge" data-tone={session.kind === 'mock' ? (session.passed ? 'jade' : 'warm') : 'plain'}>
        {resultLabel(session)}
      </span>
    </>
  );
  if (session.kind === 'learn' && !session.wordIds) return <div className="history-row">{content}</div>;
  return (
    <button type="button" className="history-row" onClick={() => openOverlay({ type: session.kind === 'learn' ? 'lesson' : 'report', id: session.id })}>
      {content}
      <Icon name="forward" size={18} />
    </button>
  );
}

export function SessionHistory() {
  const sessions = useApp((state) => state.sessions);
  const [filter, setFilter] = useState<SessionKind | 'all'>('all');
  const [rows, setRows] = useState(FIRST_ROWS);
  const [clearing, setClearing] = useState(false);
  const [includeLearning, setIncludeLearning] = useState(false);
  const matching = filter === 'all' ? sessions : sessions.filter((session) => session.kind === filter);

  return (
    <section className="history" aria-labelledby="history-title">
      <h2 id="history-title" className="section-label">
        Session History
      </h2>
      <div className="history-filters" role="group" aria-label="Show">
        {FILTERS.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-pressed={filter === item.value}
            onClick={() => {
              setFilter(item.value);
              setRows(FIRST_ROWS);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {matching.length === 0 ? <p className="history-empty">{sessions.length === 0 ? 'No sessions yet.' : 'No sessions of this kind yet.'}</p> : null}
      <ul>
        {matching.slice(0, rows).map((session) => (
          <li key={session.id}>
            <HistoryRow session={session} />
          </li>
        ))}
      </ul>
      <div className="history-tools">
        {matching.length > rows ? (
          <button type="button" className="text-button" onClick={() => setRows(rows + MORE_ROWS)}>
            Show more
          </button>
        ) : null}
        {sessions.length > 0 ? (
          <button
            type="button"
            className="text-button text-button-warm"
            onClick={() => {
              setIncludeLearning(false);
              setClearing(true);
            }}
          >
            Clear History
          </button>
        ) : null}
      </div>
      {clearing ? (
        <Confirm
          title="Clear your session history?"
          confirmLabel={includeLearning ? 'Clear everything' : 'Clear History'}
          cancelLabel="Cancel"
          tone="terracotta"
          onCancel={() => setClearing(false)}
          onConfirm={() => {
            clearHistory(includeLearning);
            setClearing(false);
          }}
        >
          <p>This removes every exam, drill and session from the list. It cannot be undone.</p>
          <Toggle label="Also reset word mastery and bookmarks" detail={includeLearning ? 'Your review schedule, streak, saved words and pack results will be lost' : 'Your words, packs and streak are kept'} checked={includeLearning} onChange={setIncludeLearning} />
        </Confirm>
      ) : null}
    </section>
  );
}
