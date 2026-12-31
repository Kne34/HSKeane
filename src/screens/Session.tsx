import { useEffect, useMemo, useRef, useState } from 'react';
import { AudioButtons, useVoiceStatus } from '../components/Audio';
import { Meter, PageBar } from '../components/Controls';
import { Flashcard } from '../components/Flashcard';
import { Icon } from '../components/Icon';
import { Hanzi, LevelSeal, Pinyin, wordParts } from '../components/Text';
import { Example, ExpandableDetails, Meanings } from '../components/WordDetails';
import { Writing } from '../components/Writing';
import { NORMAL_RATE, SLOW_RATE, speech } from '../lib/speech';
import { restoreSteps, saveSteps, type SessionSource, type SessionTally } from '../lib/draft';
import { buildFromWords, buildLesson, buildPractice, planLesson, planPractice, repeatStep, type SessionMode, type SessionStep, type StepContext } from '../lib/session';
import { formatDue } from '../lib/time';
import { missedSession } from '../state/lessons';
import { goBack, replaceOverlay } from '../state/navigation';
import { finishPack, finishSession, getState, recordStudy, reviewWord, saveDraft, useApp } from '../state/store';
import type { Rating, Word } from '../types';

function createSteps(mode: SessionMode, source: SessionSource | null): SessionStep[] {
  const { words, records, settings, byId } = getState();
  const chosen = source?.wordIds.flatMap((id) => byId.get(id) ?? []) ?? [];
  const levels = new Set(source ? chosen.map((word) => word.hskLevel) : words.map((word) => word.hskLevel).filter((level) => Math.abs(level - settings.level) <= 1));
  const input = { words, records, level: settings.level, size: settings.sessionSize, now: Date.now() };
  const context: StepContext = {
    words: words.filter((word) => levels.has(word.hskLevel)),
    canListen: speech.available,
    canWrite: (word) => [...word.hanzi].length <= 3,
  };
  if (source) return buildFromWords(chosen, records, context);
  if (mode === 'lesson') return buildLesson(planLesson(input), context);
  return buildPractice(planPractice(input, mode), mode, context);
}

const LONGEST_STEP = 120_000;

const MODE_LABEL: Record<SessionMode, string> = { lesson: 'Lesson', flashcards: 'Flashcards', listening: 'Listening', writing: 'Writing' };

interface SessionStart {
  mode: SessionMode;
  steps: SessionStep[];
  position: number;
  tally: SessionTally;
  source: SessionSource | null;
  label: string;
}

function beginSession(mode: SessionMode, source: SessionSource | null, resume: boolean): SessionStart {
  const { draft, byId, settings } = getState();
  const restored = resume && draft ? restoreSteps(draft.steps, byId) : null;
  if (draft && restored) return { mode: draft.mode, steps: restored, position: draft.position, tally: { ...draft.tally, missed: [...draft.tally.missed] }, source: draft.source, label: draft.label };
  return {
    mode,
    steps: createSteps(mode, source),
    position: 0,
    tally: { id: `learn-${Date.now()}`, elapsed: 0, graded: 0, correct: 0, missed: [] },
    source,
    label: source?.label ?? `HSK ${settings.level} ${MODE_LABEL[mode]}`,
  };
}

export function Session({ mode: requestedMode, source: requested, resume }: { mode: SessionMode; source: SessionSource | null; resume: boolean }) {
  const [begun] = useState(() => beginSession(requestedMode, requested, resume));
  const { mode, source, label } = begun;
  const tally = useRef(begun.tally);
  const since = useRef(Date.now());
  const recorded = useRef(false);
  const [steps, setSteps] = useState(begun.steps);
  const [position, setPosition] = useState(begun.position);
  const step = steps[position];
  const studied = useMemo(() => {
    const unique = new Map<string, Word>();
    steps.forEach((item) => unique.set(item.word.id, item.word));
    return [...unique.values()];
  }, [steps]);

  useEffect(() => () => speech.stop(), []);

  useEffect(() => {
    const started = since.current;
    const spent = Date.now() - started;
    since.current = Date.now();
    tally.current.elapsed += Math.min(spent, LONGEST_STEP);
    if (step) {
      if (position > 0) saveDraft({ mode, source, label, steps: saveSteps(steps), position, tally: { ...tally.current, missed: [...tally.current.missed] }, savedAt: Date.now() });
      return;
    }
    if (recorded.current || studied.length === 0) return;
    recorded.current = true;
    const { id, elapsed, graded, correct, missed } = tally.current;
    const wordIds = studied.map((word) => word.id);
    saveDraft(null);
    if (source?.packId) finishPack({ packId: source.packId, studied: wordIds, missed });
    finishSession({
      id,
      kind: 'learn',
      finishedAt: Date.now(),
      duration: elapsed,
      level: source ? source.level : getState().settings.level,
      label,
      items: studied.length,
      graded,
      correct,
      sections: [],
      wordIds,
      missed,
      ...(source?.packId ? { packId: source.packId } : {}),
    });
  }, [label, mode, position, source, step, steps, studied]);

  const advance = (): void => {
    speech.stop();
    setPosition((current) => current + 1);
  };

  const grade = (word: Word, correct: boolean): void => {
    tally.current.graded += 1;
    if (correct) tally.current.correct += 1;
    else if (!tally.current.missed.includes(word.id)) tally.current.missed.push(word.id);
  };

  const rate = (word: Word, rating: Rating): void => {
    reviewWord(word.id, rating);
    grade(word, rating !== 'again');
    if (rating === 'again') setSteps((current) => repeatStep(current, position));
    advance();
  };

  if (!step) return <Summary words={studied} mode={mode} source={source} missed={tally.current.missed} />;

  return (
    <div className="page session">
      <PageBar icon="close" onClose={goBack}>
        <Meter value={position} total={steps.length} label="Session progress" />
      </PageBar>
      <div className="session-step" key={step.key}>
        {step.kind === 'discover' ? <Discover word={step.word} onNext={advance} /> : null}
        {step.kind === 'recall' ? <Flashcard word={step.word} onRate={(rating) => rate(step.word, rating)} /> : null}
        {step.kind === 'quiz' ? <Quiz step={step} onAnswer={(correct) => grade(step.word, correct)} onNext={advance} /> : null}
        {step.kind === 'write' ? <Write word={step.word} onNext={advance} /> : null}
      </div>
    </div>
  );
}

function Discover({ word, onNext }: { word: Word; onNext: () => void }) {
  const autoplay = useApp((state) => state.settings.autoplay);
  useEffect(() => {
    if (autoplay && speech.available) speech.speak(word.hanzi);
  }, [autoplay, word]);

  return (
    <>
      <div className="step-body">
        <div className="step-tag">
          <span className="chip">New word</span>
          <LevelSeal level={word.hskLevel} />
        </div>
        <div className="specimen">
          <Hanzi className={`specimen-hanzi length-${Math.min(5, [...word.hanzi].length)}`}>{word.hanzi}</Hanzi>
          <Pinyin parts={wordParts(word.pinyin)} className="specimen-pinyin" />
          <AudioButtons text={word.hanzi} label={word.hanzi} />
        </div>
        <Meanings word={word} />
        <Example word={word} />
        <ExpandableDetails word={word} />
      </div>
      <footer className="step-actions">
        <button type="button" className="button button-primary" onClick={onNext}>
          Continue
        </button>
      </footer>
    </>
  );
}

function Quiz({ step, onAnswer, onNext }: { step: Extract<SessionStep, { kind: 'quiz' }>; onAnswer: (correct: boolean) => void; onNext: () => void }) {
  const { word, quiz, options } = step;
  const [choice, setChoice] = useState<string | null>(null);
  const status = useVoiceStatus();
  const listening = quiz !== 'read-meaning';
  const answered = choice !== null;
  const correct = choice === word.id;

  useEffect(() => {
    if (listening) speech.speak(word.hanzi);
  }, [listening, word]);

  const answer = (id: string): void => {
    if (answered) return;
    setChoice(id);
    onAnswer(id === word.id);
    recordStudy(word.id);
    if (speech.available && (!listening || id !== word.id)) speech.speak(word.hanzi);
  };

  const question = quiz === 'listen-hanzi' ? 'Which word did you hear?' : 'What does this word mean?';

  return (
    <>
      <div className="step-body quiz">
        <h2 className="question">{question}</h2>
        {listening ? (
          <div className="listen">
            <button type="button" className="listen-main" aria-label="Play at normal speed" onClick={() => speech.speak(word.hanzi, NORMAL_RATE)}>
              <Icon name="speaker" size={44} />
            </button>
            <button type="button" className="button button-quiet" onClick={() => speech.speak(word.hanzi, SLOW_RATE)} disabled={status === 'missing'}>
              Play slowly
            </button>
          </div>
        ) : (
          <div className="specimen specimen-short">
            <Hanzi className={`specimen-hanzi length-${Math.min(5, [...word.hanzi].length)}`}>{word.hanzi}</Hanzi>
          </div>
        )}
        <div className={`options ${quiz === 'listen-hanzi' ? 'options-grid' : ''}`} role="group" aria-label="Answers">
          {options.map((option) => {
            const result = !answered ? undefined : option.id === word.id ? 'correct' : option.id === choice ? 'wrong' : 'rest';
            return (
              <button key={option.id} type="button" className="option" data-result={result} aria-disabled={answered} onClick={() => answer(option.id)}>
                {quiz === 'listen-hanzi' ? <Hanzi className="option-hanzi">{option.hanzi}</Hanzi> : <span>{option.meanings[0]}</span>}
              </button>
            );
          })}
        </div>
        <div className="answer" aria-live="polite">
          {answered ? (
            <>
              <p className={correct ? 'verdict verdict-correct' : 'verdict verdict-wrong'}>{correct ? 'Correct' : 'Not this one'}</p>
              <p className="answer-word">
                <Hanzi className="answer-hanzi">{word.hanzi}</Hanzi>
                <Pinyin parts={wordParts(word.pinyin)} />
                <span className="answer-meaning">{word.meanings[0]}</span>
              </p>
            </>
          ) : null}
        </div>
      </div>
      <footer className="step-actions">
        <button type="button" className="button button-primary" onClick={onNext} disabled={!answered}>
          Continue
        </button>
      </footer>
    </>
  );
}

function Write({ word, onNext }: { word: Word; onNext: () => void }) {
  const [finished, setFinished] = useState(false);
  const finish = (): void => {
    setFinished(true);
    recordStudy(word.id);
  };
  return (
    <>
      <div className="step-body">
        <h2 className="question">Trace the strokes</h2>
        <p className="write-prompt">
          <Pinyin parts={wordParts(word.pinyin)} />
          <span>{word.meanings[0]}</span>
        </p>
        <Writing word={word} initialMode="trace" onFinished={finish} />
      </div>
      <footer className="step-actions">
        <button type="button" className={`button ${finished ? 'button-primary' : 'button-outline'}`} onClick={onNext}>
          {finished ? 'Continue' : 'Skip writing'}
        </button>
      </footer>
    </>
  );
}

function Summary({ words, mode, source, missed }: { words: Word[]; mode: SessionMode; source: SessionSource | null; missed: readonly string[] }) {
  const records = useApp((state) => state.records);
  const now = Date.now();
  return (
    <div className="page session">
      <PageBar icon="close" onClose={goBack} />
      <div className="session-step">
        <div className="step-body">
          <h1 className="summary-title">{words.length === 0 ? 'Nothing to practice yet' : 'Session complete'}</h1>
          {missed.length > 0 ? (
            <button type="button" className="button button-outline practice-missed" onClick={() => replaceOverlay(missedSession(missed, source))}>
              Practice missed words ({missed.length})
            </button>
          ) : null}
          {words.length === 0 ? (
            <p className="summary-note">Start a session first. The words you meet there will appear here.</p>
          ) : (
            <ul className="summary-list">
              {words.map((word) => {
                const record = records.get(word.id);
                return (
                  <li key={word.id}>
                    <Hanzi className="summary-hanzi">{word.hanzi}</Hanzi>
                    <span className="summary-text">
                      <Pinyin parts={wordParts(word.pinyin)} />
                      <span>{word.meanings[0]}</span>
                    </span>
                    <span className="summary-due" data-missed={missed.includes(word.id)}>
                      {missed.includes(word.id) ? 'Missed' : record ? formatDue(record.due, now).replace('Next review ', '') : 'Practiced'}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <footer className="step-actions step-actions-pair">
          <button type="button" className="button button-outline" onClick={goBack}>
            Done
          </button>
          {source?.packId ? (
            <button type="button" className="button button-primary" onClick={() => replaceOverlay({ type: 'run', config: { mode: 'test', packId: source.packId as string }, seed: Date.now() })}>
              Pack Test
            </button>
          ) : (
            <button
              type="button"
              className="button button-primary"
              onClick={() => replaceOverlay({ type: 'session', mode: words.length === 0 ? 'lesson' : mode, seed: Date.now(), ...(source ? { source } : {}) })}
            >
              {words.length === 0 ? 'Start session' : source ? 'Learn again' : 'Another session'}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
