import { useMemo, useState } from 'react';
import { VoiceNotice } from '../components/Audio';
import { Choice, LevelPicker, PageBar, Toggle } from '../components/Controls';
import { Hanzi } from '../components/Text';
import { MINIMUM_WORDS, mockItems, passMark, maximumScore, timeLimit, wordsInScope } from '../lib/exam/build';
import { FOCUS_LABEL, scopeLabel } from '../lib/exam/labels';
import { SECTION_LABEL, type RunConfig, type SectionId } from '../lib/exam/model';
import { useNow } from '../lib/useNow';
import { goBack, replaceOverlay } from '../state/navigation';
import { changeSettings, useApp } from '../state/store';
import { HSK_LEVELS, type DrillFocus, type DrillScope, type ExamLength, type HskLevel, type QuizPreferences } from '../types';

const LENGTHS: readonly { value: ExamLength; label: string }[] = [
  { value: 15, label: 'Mini 15' },
  { value: 30, label: 'Standard 30' },
  { value: 45, label: 'Full 45' },
];
const DRILL_LENGTHS = [5, 10, 20, 30].map((value) => ({ value, label: String(value) }));
const SCOPES: readonly DrillScope[] = ['all', ...HSK_LEVELS, 'weak', 'saved'];
const FOCUSES = Object.keys(FOCUS_LABEL) as DrillFocus[];

const start = (config: RunConfig): void => replaceOverlay({ type: 'run', config, seed: Date.now() });

export function ExamSetup({ initialMode, initialScope }: { initialMode: 'mock' | 'practice'; initialScope?: DrillScope }) {
  const [mode, setMode] = useState(initialMode);
  return (
    <div className="page">
      <PageBar title="HSK Quiz" onClose={goBack} icon="close" />
      <div className="setup-mode segmented" role="group" aria-label="Kind of quiz">
        <button type="button" aria-pressed={mode === 'mock'} onClick={() => setMode('mock')}>
          Mock Exam
        </button>
        <button type="button" aria-pressed={mode === 'practice'} onClick={() => setMode('practice')}>
          Practice Drill
        </button>
      </div>
      {mode === 'mock' ? <MockSetup /> : <DrillSetup initialScope={initialScope} />}
    </div>
  );
}

const changeQuiz = (quiz: QuizPreferences, patch: Partial<QuizPreferences>): void => changeSettings({ quiz: { ...quiz, ...patch } });

function MockSetup() {
  const studyLevel = useApp((state) => state.settings.level);
  const quiz = useApp((state) => state.settings.quiz);
  const [level, setLevel] = useState<HskLevel>(studyLevel);
  const [pinyin, setPinyin] = useState<boolean | null>(null);
  const showPinyin = pinyin ?? level <= 2;
  const extraWriting = level <= 2 && quiz.extraWriting;
  const config = { mode: 'mock' as const, level, length: quiz.examLength, pinyin: showPinyin, extraWriting };
  const items = mockItems(config);
  const total = items.listening + items.reading + items.writing;

  return (
    <>
      <div className="page-scroll setup">
        <LevelPicker
          value={level}
          onChange={(next) => {
            setLevel(next);
            setPinyin(null);
          }}
        />
        <Choice label="Length" value={quiz.examLength} options={LENGTHS} onChange={(examLength) => changeQuiz(quiz, { examLength })} />
        <table className="paper">
          <tbody>
            {(Object.keys(SECTION_LABEL) as SectionId[])
              .filter((section) => items[section] > 0)
              .map((section) => (
                <tr key={section}>
                  <th scope="row">
                    <small>{SECTION_LABEL[section].part}</small>
                    {SECTION_LABEL[section].english} <Hanzi>{SECTION_LABEL[section].hanzi}</Hanzi>
                  </th>
                  <td>{items[section]} questions</td>
                </tr>
              ))}
          </tbody>
        </table>
        <Toggle label="Show pinyin" detail={level <= 2 ? 'The real test shows it at this level' : 'The real test hides it at this level'} checked={showPinyin} onChange={setPinyin} />
        {level <= 2 ? <Toggle label="Add a writing section" detail="Extra practice, not part of the score" checked={quiz.extraWriting} onChange={(next) => changeQuiz(quiz, { extraWriting: next })} /> : null}
        <VoiceNotice />
      </div>
      <footer className="step-actions">
        <p className="setup-summary">
          {total} questions, {timeLimit(config)} minutes. Pass with {passMark(level)} of {maximumScore(level)}.
        </p>
        <button type="button" className="button button-primary" onClick={() => start(config)}>
          Start exam
        </button>
      </footer>
    </>
  );
}

function DrillSetup({ initialScope }: { initialScope: DrillScope | undefined }) {
  const now = useNow();
  const words = useApp((state) => state.words);
  const records = useApp((state) => state.records);
  const bookmarks = useApp((state) => state.bookmarks);
  const studyLevel = useApp((state) => state.settings.level);
  const quiz = useApp((state) => state.settings.quiz);
  const [scope, setScope] = useState<DrillScope>(initialScope ?? studyLevel);
  const [pinyin, setPinyin] = useState<boolean | null>(null);
  const counts = useMemo(() => new Map(SCOPES.map((item) => [item, wordsInScope(item, { words, records, bookmarks, now }).length])), [words, records, bookmarks, now]);
  const available = counts.get(scope) ?? 0;
  const enough = available >= MINIMUM_WORDS;
  const showPinyin = pinyin ?? (typeof scope === 'number' ? scope <= 2 : studyLevel <= 2);

  return (
    <>
      <div className="page-scroll setup">
        <div className="setting setting-stacked">
          <span className="setting-text">Words</span>
          <div className="scope-grid" role="group" aria-label="Words">
            {SCOPES.map((item) => {
              const count = counts.get(item) ?? 0;
              return (
                <button key={item} type="button" className="scope" aria-pressed={scope === item} disabled={count < MINIMUM_WORDS && scope !== item} onClick={() => setScope(item)}>
                  <span>{item === 'all' ? 'All' : scopeLabel(item)}</span>
                  <small>{count.toLocaleString('en')} {count === 1 ? 'word' : 'words'}</small>
                </button>
              );
            })}
          </div>
        </div>
        <div className="setting setting-stacked">
          <span className="setting-text">Focus</span>
          <div className="focus-list" role="group" aria-label="Focus">
            {FOCUSES.map((focus) => (
              <button key={focus} type="button" className="scope" aria-pressed={quiz.focus === focus} onClick={() => changeQuiz(quiz, { focus })}>
                {FOCUS_LABEL[focus]}
              </button>
            ))}
          </div>
        </div>
        <Choice label="Questions" value={quiz.drillLength} options={DRILL_LENGTHS} onChange={(drillLength) => changeQuiz(quiz, { drillLength })} />
        <Toggle label="Show pinyin" checked={showPinyin} onChange={setPinyin} />
        <Toggle label="Sync with SRS" detail="Answers adjust when words come back for review" checked={quiz.syncReviews} onChange={(syncReviews) => changeQuiz(quiz, { syncReviews })} />
        <VoiceNotice />
      </div>
      <footer className="step-actions">
        {!enough ? (
          <p className="setup-summary">
            {scopeLabel(scope)} has {available} {available === 1 ? 'word' : 'words'}. A drill needs at least {MINIMUM_WORDS}.
          </p>
        ) : null}
        <button
          type="button"
          className="button button-primary"
          disabled={!enough}
          onClick={() => start({ mode: 'practice', scope, focus: quiz.focus, length: quiz.drillLength, pinyin: showPinyin, syncReviews: quiz.syncReviews })}
        >
          Start drill
        </button>
      </footer>
    </>
  );
}
