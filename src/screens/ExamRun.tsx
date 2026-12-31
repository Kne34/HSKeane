import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Confirm } from '../components/Confirm';
import { Meter, PageBar } from '../components/Controls';
import { Icon } from '../components/Icon';
import { GroupView, QuestionView } from '../components/Question';
import { AnswerNote } from '../components/ReviewCard';
import { Hanzi } from '../components/Text';
import { openExamLibrary } from '../data/examLibrary';
import { readSnapshot } from '../data/history';
import { loadThemes } from '../data/packs';
import { buildDrill, buildMock, buildTest, minutesFor, pagesOf, wordsInScope } from '../lib/exam/build';
import { isAnswered, isCorrect, isDrawn, missedQuestions, NOT_WRITTEN, percent, scoreMock, sectionScores } from '../lib/exam/grade';
import { formatClock, FOCUS_LABEL, scopeLabel } from '../lib/exam/labels';
import { findPack } from '../lib/lessonPacks';
import { SECTION_LABEL, type Question, type Response, type Responses, type RunConfig, type SessionRecord } from '../lib/exam/model';
import { speech } from '../lib/speech';
import { MINUTE } from '../lib/time';
import { goBack, guardLeaving, releaseGuard, replaceOverlay } from '../state/navigation';
import { finishPack, finishSession, getState, recordAnswer, useApp } from '../state/store';
import { HSK_LEVELS, type HskLevel } from '../types';

interface Paper {
  questions: Question[];
  pinyin: boolean;
  level: HskLevel | null;
  label: string;
  timed: boolean;
  sync: boolean;
  retake?: boolean;
  partial?: boolean;
  packId?: string;
}

const MISSED_LABEL = 'Missed questions';

async function preparePaper(config: RunConfig): Promise<Paper> {
  if (config.mode === 'retake') {
    const snapshot = await readSnapshot(config.sessionId);
    const source = getState().sessions.find((session) => session.id === config.sessionId);
    const all = config.which === 'all';
    const questions = snapshot?.questions ?? [];
    return {
      questions: snapshot && !all ? missedQuestions(questions, snapshot.responses) : questions,
      pinyin: snapshot?.pinyin ?? true,
      level: source?.level ?? null,
      label: all ? (source?.label ?? 'Practice') : MISSED_LABEL,
      timed: all && source?.kind === 'mock',
      sync: false,
      retake: true,
      partial: !all || source?.label === MISSED_LABEL,
      ...(source?.packId ? { packId: source.packId } : {}),
    };
  }
  const { words, records, bookmarks, settings } = getState();
  if (config.mode === 'test') {
    const pack = findPack(config.packId, words, (await loadThemes()) ?? []);
    const library = await openExamLibrary(words, [], speech.available);
    return {
      questions: pack ? buildTest(pack.words, library) : [],
      pinyin: false,
      level: pack?.level ?? null,
      label: `${pack?.title ?? 'Pack'} Test`,
      timed: false,
      sync: settings.quiz.syncReviews,
      packId: config.packId,
    };
  }
  if (config.mode === 'mock') {
    const library = await openExamLibrary(words, [config.level], speech.available);
    return { questions: buildMock(config, library), pinyin: config.pinyin, level: config.level, label: `HSK ${config.level}`, timed: true, sync: false };
  }
  const library = await openExamLibrary(words, typeof config.scope === 'number' ? [config.scope] : HSK_LEVELS, speech.available);
  const pool = wordsInScope(config.scope, { words, records, bookmarks, now: Date.now() });
  return {
    questions: buildDrill(config, pool, library),
    pinyin: config.pinyin,
    level: typeof config.scope === 'number' ? config.scope : null,
    label: `${scopeLabel(config.scope)} / ${FOCUS_LABEL[config.focus]}`,
    timed: false,
    sync: config.syncReviews,
  };
}

export function ExamRun({ config }: { config: RunConfig }) {
  const [paper, setPaper] = useState<Paper | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    preparePaper(config).then(
      (ready) => active && setPaper(ready),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [config]);

  if (paper && paper.questions.length > 0) return paper.timed ? <MockRun paper={paper} level={paper.level ?? 1} /> : <DrillRun paper={paper} />;
  return (
    <div className="page">
      <PageBar icon="close" onClose={goBack} />
      <div className="empty" role="status">
        {failed || paper ? 'No questions could be made from this list. Choose another list and try again.' : 'Preparing your paper'}
      </div>
    </div>
  );
}

function saveRun(record: Omit<SessionRecord, 'id' | 'finishedAt'>, paper: Paper, responses: Responses, startedAt: number): void {
  const finishedAt = Date.now();
  const id = `${record.kind}-${startedAt}`;
  const extra = { ...(paper.retake ? { retake: true } : {}), ...(paper.packId ? { packId: paper.packId } : {}) };
  finishSession({ ...record, ...extra, id, finishedAt }, { id, finishedAt, questions: paper.questions, responses: { ...responses }, pinyin: paper.pinyin });
  replaceOverlay({ type: 'report', id });
}

function useSeconds(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const refresh = (): void => setNow(Date.now());
    const timer = window.setInterval(refresh, 1000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return now;
}

type Asking = 'leave' | 'submit' | null;

function MockRun({ paper, level }: { paper: Paper; level: HskLevel }) {
  const { questions } = paper;
  const pages = useMemo(() => pagesOf(questions), [questions]);
  const [startedAt] = useState(() => Date.now());
  const [position, setPosition] = useState(0);
  const [responses, setResponses] = useState<Responses>({});
  const [flags, setFlags] = useState<ReadonlySet<string>>(new Set());
  const [plays, setPlays] = useState<Readonly<Record<string, number>>>({});
  const [sheet, setSheet] = useState(false);
  const [asking, setAsking] = useState<Asking>(null);
  const submitted = useRef(false);
  const now = useSeconds();
  const body = useRef<HTMLDivElement>(null);
  const deadline = startedAt + minutesFor(level, questions.length) * MINUTE;
  const left = Math.max(0, deadline - now);

  const page = pages[position] ?? [];
  const members = page.map((index) => questions[index] as Question);
  const lead = members[0] as Question;
  const unanswered = questions.filter((question) => !isAnswered(question, responses[question.id])).length;
  const flagged = members.every((question) => flags.has(question.id));
  const last = position === pages.length - 1;
  const section = SECTION_LABEL[lead.section];

  const submit = useCallback((): void => {
    if (submitted.current) return;
    submitted.current = true;
    speech.stop();
    const score = scoreMock(level, questions, responses);
    questions.forEach((question) => {
      if (question.target && isAnswered(question, responses[question.id])) recordAnswer(question.target, true, false);
    });
    saveRun(
      {
        kind: 'mock', duration: Math.min(Date.now(), deadline) - startedAt, level, label: paper.label, items: questions.length, graded: questions.length,
        correct: score.correct, sections: score.sections, total: score.total, maximum: score.maximum, passed: score.passed,
      },
      paper,
      responses,
      startedAt,
    );
  }, [level, deadline, paper, questions, responses, startedAt]);

  useEffect(() => guardLeaving(() => setAsking('leave')), []);
  useEffect(() => {
    if (left === 0) submit();
  }, [left, submit]);

  const go = (next: number): void => {
    speech.stop();
    setPosition(next);
    setSheet(false);
    body.current?.scrollTo({ top: 0 });
  };

  const respond = (changes: Record<string, Response | undefined>): void =>
    setResponses((current) => {
      const next: Record<string, Response> = { ...current };
      for (const [id, response] of Object.entries(changes)) {
        if (response === undefined) delete next[id];
        else next[id] = response;
      }
      return next;
    });

  const toggleFlag = (): void =>
    setFlags((current) => {
      const next = new Set(current);
      members.forEach((question) => (flagged ? next.delete(question.id) : next.add(question.id)));
      return next;
    });

  return (
    <div className="page exam">
      <PageBar icon="close" onClose={() => setAsking('leave')}>
        <span className="timer" role="timer" aria-label="Time left" data-low={left < 2 * MINUTE}>
          {formatClock(left)}
        </span>
        <button type="button" className="icon-button save-button" aria-expanded={sheet} aria-label="Answer sheet" onClick={() => setSheet(!sheet)}>
          <Icon name="sheet" />
        </button>
      </PageBar>
      {sheet ? <AnswerSheet questions={questions} pages={pages} position={position} responses={responses} flags={flags} onSelect={go} /> : null}
      <div ref={body} className="step-body">
        <div className="exam-part">
          <span>
            {section.part} {section.english} <Hanzi>{section.hanzi}</Hanzi>
          </span>
          <span className="exam-count">{countLabel(page, questions.length)}</span>
        </div>
        <div key={lead.id} className="session-settle">
          {lead.group ? (
            <GroupView questions={members} firstNumber={(page[0] ?? 0) + 1} responses={responses} onAssign={respond} revealed={false} pinyin={paper.pinyin} />
          ) : (
            <QuestionView
              question={lead}
              response={responses[lead.id]}
              onRespond={(response) => respond({ [lead.id]: response })}
              revealed={false}
              pinyin={paper.pinyin}
              plays={plays[lead.id] ?? 0}
              onPlay={() => setPlays((current) => ({ ...current, [lead.id]: (current[lead.id] ?? 0) + 1 }))}
              limited
              autoplay={false}
            />
          )}
        </div>
      </div>
      <footer className="step-actions exam-actions">
        <button type="button" className="button button-outline" aria-label="Previous question" disabled={position === 0} onClick={() => go(position - 1)}>
          <Icon name="back" size={20} />
        </button>
        <button type="button" className="button button-outline flag-button" aria-pressed={flagged} onClick={toggleFlag}>
          <Icon name="flag" size={20} filled={flagged} />
          {flagged ? 'Flagged' : 'Flag'}
        </button>
        <button type="button" className="button button-primary" onClick={() => (last ? setAsking('submit') : go(position + 1))}>
          {last ? 'Submit' : 'Next'}
        </button>
      </footer>
      {asking === 'leave' ? (
        <Confirm title="Leave this exam?" confirmLabel="Leave" cancelLabel="Keep going" tone="terracotta" onCancel={() => setAsking(null)} onConfirm={leave}>
          <p>Your answers will not be saved.</p>
        </Confirm>
      ) : null}
      {asking === 'submit' ? (
        <Confirm title="Submit your answers?" confirmLabel="Submit" cancelLabel="Go back" onCancel={() => setAsking(null)} onConfirm={submit}>
          <p>{unanswered === 0 ? 'Every question has an answer.' : `${unanswered} ${unanswered === 1 ? 'question has' : 'questions have'} no answer yet and will count as wrong.`}</p>
        </Confirm>
      ) : null}
    </div>
  );
}

function leave(): void {
  speech.stop();
  releaseGuard();
  goBack();
}

const number = (value: number): string => String(value).padStart(2, '0');

function countLabel(page: readonly number[], total: number): string {
  const first = (page[0] ?? 0) + 1;
  const final = (page.at(-1) ?? 0) + 1;
  return first === final ? `${number(first)} / ${total}` : `${number(first)} to ${number(final)} / ${total}`;
}

function AnswerSheet({
  questions,
  pages,
  position,
  responses,
  flags,
  onSelect,
}: {
  questions: readonly Question[];
  pages: readonly number[][];
  position: number;
  responses: Responses;
  flags: ReadonlySet<string>;
  onSelect: (page: number) => void;
}) {
  return (
    <section className="answer-sheet" aria-label="Answer sheet">
      <div className="sheet-grid">
        {questions.map((question, index) => {
          const page = pages.findIndex((members) => members.includes(index));
          const answered = isAnswered(question, responses[question.id]);
          const state = flags.has(question.id) ? 'flagged' : answered ? 'answered' : 'open';
          return (
            <button key={question.id} type="button" className="sheet-cell" data-state={state} data-answered={answered} aria-current={page === position ? 'step' : undefined} aria-label={`Question ${index + 1}, ${state === 'open' ? 'unanswered' : state}`} onClick={() => onSelect(page)}>
              {number(index + 1)}
            </button>
          );
        })}
      </div>
      <div className="sheet-legend" aria-hidden="true">
        <span data-state="open">Unanswered</span>
        <span data-state="answered">Answered</span>
        <span data-state="flagged">Flagged</span>
      </div>
    </section>
  );
}

function DrillRun({ paper }: { paper: Paper }) {
  const { questions, sync, packId } = paper;
  const pages = useMemo(() => pagesOf(questions), [questions]);
  const [startedAt] = useState(() => Date.now());
  const [position, setPosition] = useState(0);
  const [responses, setResponses] = useState<Responses>({});
  const [revealed, setRevealed] = useState(false);
  const [asking, setAsking] = useState(false);
  const autoplay = useApp((state) => state.settings.autoplay);
  const body = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const page = pages[position] ?? [];
  const members = page.map((index) => questions[index] as Question);
  const lead = members[0] as Question;
  const needsCheck = lead.group !== undefined || lead.kind === 'order';
  const ready = members.every((question) => isAnswered(question, responses[question.id]));
  const last = position === pages.length - 1;

  useEffect(() => guardLeaving(() => setAsking(true)), []);
  useEffect(() => {
    if (revealed) answer.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [revealed]);

  const reveal = (final: Responses): void => {
    setRevealed(true);
    members.forEach((question) => {
      if (question.target) recordAnswer(question.target, isCorrect(question, final[question.id]), sync);
    });
  };

  const change = (changes: Record<string, Response | undefined>): void => {
    if (revealed) return;
    const next: Record<string, Response> = { ...responses };
    for (const [id, response] of Object.entries(changes)) {
      if (response === undefined) delete next[id];
      else next[id] = response;
    }
    setResponses(next);
    if (!needsCheck) reveal(next);
  };

  const advance = (): void => {
    speech.stop();
    if (!last) {
      setPosition(position + 1);
      setRevealed(false);
      body.current?.scrollTo({ top: 0 });
      return;
    }
    const sections = sectionScores(questions, responses);
    if (packId) {
      const targets = questions.flatMap((question) => question.target ?? []);
      const missed = missedQuestions(questions, responses).flatMap((question) => question.target ?? []);
      finishPack({ packId, studied: targets, missed, ...(!paper.partial ? { score: percent(targets.length - missed.length, targets.length) } : {}) });
    }
    saveRun(
      { kind: 'practice', duration: Date.now() - startedAt, level: paper.level, label: paper.label, items: questions.length, graded: questions.length, correct: sections.reduce((sum, item) => sum + item.correct, 0), sections },
      paper,
      responses,
      startedAt,
    );
  };

  const correct = members.filter((question) => isCorrect(question, responses[question.id])).length;
  return (
    <div className="page exam">
      <PageBar icon="close" onClose={() => (Object.keys(responses).length > 0 ? setAsking(true) : leave())}>
        <Meter value={(page[0] ?? 0) + (revealed ? members.length : 0)} total={questions.length} label="Drill progress" />
      </PageBar>
      <div ref={body} className="step-body">
        <div className="exam-part">
          <span>
            {SECTION_LABEL[lead.section].english} <Hanzi>{SECTION_LABEL[lead.section].hanzi}</Hanzi>
          </span>
          <span className="exam-count">{countLabel(page, questions.length)}</span>
        </div>
        <div key={lead.id} className="session-settle">
          {lead.group ? (
            <GroupView questions={members} firstNumber={(page[0] ?? 0) + 1} responses={responses} onAssign={change} revealed={revealed} pinyin={paper.pinyin} />
          ) : (
            <QuestionView question={lead} response={responses[lead.id]} onRespond={(response) => change({ [lead.id]: response })} revealed={revealed} pinyin={paper.pinyin} plays={0} onPlay={() => undefined} limited={false} autoplay={autoplay && speech.available} />
          )}
          <div ref={answer} className="drill-answer" aria-live="polite">
            {revealed ? (
              <>
                <p className={correct === members.length ? 'verdict verdict-correct' : 'verdict verdict-wrong'}>
                  {members.length > 1 ? `${correct} of ${members.length} correct` : correct === 1 ? 'Correct' : isDrawn(lead) ? (responses[lead.id] === NOT_WRITTEN ? 'Study this one' : 'Too many strokes missed') : 'Not this one'}
                </p>
                {!lead.group ? <AnswerNote question={lead} /> : null}
              </>
            ) : null}
          </div>
        </div>
      </div>
      <footer className="step-actions">
        {needsCheck && !revealed ? (
          <button type="button" className="button button-primary" disabled={!ready} onClick={() => reveal(responses)}>
            Check
          </button>
        ) : (
          <button type="button" className="button button-primary" disabled={!revealed} onClick={advance}>
            {last ? 'See results' : 'Continue'}
          </button>
        )}
      </footer>
      {asking ? (
        <Confirm title="Leave this drill?" confirmLabel="Leave" cancelLabel="Keep going" tone="terracotta" onCancel={() => setAsking(false)} onConfirm={leave}>
          <p>It will not be added to your history. {percent(position, pages.length)}% done.</p>
        </Confirm>
      ) : null}
    </div>
  );
}
