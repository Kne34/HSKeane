import { useMemo } from 'react';
import { VoiceNotice } from '../components/Audio';
import { LevelPicker, Meter } from '../components/Controls';
import { Icon } from '../components/Icon';
import { Hanzi } from '../components/Text';
import { learnedIn, levelPacks, nextPack } from '../lib/lessonPacks';
import { planLesson, type SessionMode } from '../lib/session';
import { statusOf } from '../lib/srs';
import { dayKey } from '../lib/time';
import { useNow } from '../lib/useNow';
import { passMark, maximumScore } from '../lib/exam/build';
import { resumeSession } from '../state/lessons';
import { openOverlay } from '../state/navigation';
import { changeSettings, saveDraft, useApp } from '../state/store';

const start = (mode: SessionMode): void => openOverlay({ type: 'session', mode, seed: Date.now() });

export function Learn() {
  const now = useNow();
  const words = useApp((state) => state.words);
  const records = useApp((state) => state.records);
  const activity = useApp((state) => state.activity);
  const settings = useApp((state) => state.settings);
  const source = useApp((state) => state.source);

  const plan = useMemo(
    () => planLesson({ words, records, level: settings.level, size: settings.sessionSize, now }),
    [words, records, settings.level, settings.sessionSize, now],
  );
  const dueCount = useMemo(() => [...records.values()].filter((record) => statusOf(record, now) === 'due').length, [records, now]);
  const studied = activity.get(dayKey(now))?.wordIds.length ?? 0;
  const lesson = [...plan.review, ...plan.fresh];
  const draft = useApp((state) => state.draft);
  const packs = useMemo(() => levelPacks(words, settings.level), [words, settings.level]);
  const upcoming = nextPack(packs, records);

  return (
    <div className="screen learn">
      <header className="masthead">
        <h1>HSKeane</h1>
        <p className="masthead-goal">
          <strong>{studied}</strong> of {settings.dailyGoal} words today
        </p>
      </header>
      <Meter value={studied} total={settings.dailyGoal} label="Daily word goal" />

      <LevelPicker value={settings.level} onChange={(level) => changeSettings({ level })} />

      {draft ? (
        <section className="resume" aria-labelledby="resume-title">
          <div className="resume-text">
            <h2 id="resume-title">{draft.label}</h2>
            <p>
              Stopped at card {draft.position + 1} of {draft.steps.length}
            </p>
          </div>
          <button type="button" className="button button-primary" onClick={() => openOverlay(resumeSession())}>
            Continue
          </button>
          <button type="button" className="icon-button" aria-label="Discard the unfinished session" onClick={() => saveDraft(null)}>
            <Icon name="close" size={20} />
          </button>
        </section>
      ) : null}

      <section className="lesson" aria-labelledby="lesson-title">
        <div className="lesson-head">
          <h2 id="lesson-title">Next session</h2>
          <div className="chips">
            {plan.fresh.length > 0 ? <span className="chip">{plan.fresh.length} new</span> : null}
            {plan.review.length > 0 ? <span className="chip chip-warm">{plan.review.length} to review</span> : null}
          </div>
        </div>
        <ul className="lesson-words" aria-label="Words in this session">
          {lesson.map((word) => (
            <li key={word.id}>
              <Hanzi>{word.hanzi}</Hanzi>
            </li>
          ))}
        </ul>
        <button type="button" className="button button-primary" onClick={() => start('lesson')} disabled={lesson.length === 0}>
          Start session
        </button>
      </section>

      <section className="skills" aria-labelledby="packs-title">
        <h2 id="packs-title" className="section-label">
          Learn packs
        </h2>
        {upcoming ? (
          <button type="button" className="row" onClick={() => openOverlay({ type: 'pack', id: upcoming.id })}>
            <span className="row-title">Next: Pack {upcoming.number}</span>
            <span className="row-detail">
              {learnedIn(upcoming, records)} of {upcoming.words.length} learned
            </span>
            <Icon name="forward" size={18} />
          </button>
        ) : null}
        <button type="button" className="row" onClick={() => openOverlay({ type: 'packs', view: 'level' })}>
          <span className="row-title">All HSK {settings.level} packs</span>
          <span className="row-detail">
            {packs.length} {packs.length === 1 ? 'pack' : 'packs'}
          </span>
          <Icon name="forward" size={18} />
        </button>
        <button type="button" className="row" onClick={() => openOverlay({ type: 'packs', view: 'theme' })}>
          <span className="row-title">Packs by theme</span>
          <span className="row-detail">Food, travel, work</span>
          <Icon name="forward" size={18} />
        </button>
      </section>

      <section className="booklet" aria-labelledby="booklet-title">
        <div className="booklet-cover">
          <Hanzi className="booklet-hanzi">汉语水平考试</Hanzi>
          <h2 id="booklet-title">HSK Mock Exam</h2>
          <p>
            Level {settings.level}. Pass with {passMark(settings.level)} of {maximumScore(settings.level)}.
          </p>
          <ul className="booklet-parts" aria-label="Sections">
            <li>Listening</li>
            <li>Reading</li>
            {settings.level > 2 ? <li>Writing</li> : null}
          </ul>
          <div className="booklet-actions">
            <button type="button" className="button button-primary" onClick={() => openOverlay({ type: 'exam', mode: 'mock' })}>
              Mock Exam
            </button>
            <button type="button" className="button button-outline" onClick={() => openOverlay({ type: 'exam', mode: 'practice' })}>
              Practice Drill
            </button>
          </div>
        </div>
      </section>

      <section className="skills" aria-labelledby="skills-title">
        <h2 id="skills-title" className="section-label">
          Practice one skill
        </h2>
        <button type="button" className="row" onClick={() => start('flashcards')} disabled={records.size === 0}>
          <span className="row-title">Flashcards</span>
          <span className="row-detail">{records.size === 0 ? 'After your first session' : dueCount > 0 ? `${dueCount} due` : 'Nothing due'}</span>
          <Icon name="forward" size={18} />
        </button>
        <button type="button" className="row" onClick={() => start('listening')}>
          <span className="row-title">Listening</span>
          <span className="row-detail">Hear it, choose it</span>
          <Icon name="forward" size={18} />
        </button>
        <button type="button" className="row" onClick={() => start('writing')}>
          <span className="row-title">Writing</span>
          <span className="row-detail">Stroke by stroke</span>
          <Icon name="forward" size={18} />
        </button>
      </section>

      <VoiceNotice />
      {source === 'starter' ? (
        <div className="notice" role="status">
          <p>You are using the 50 word starter pack. Run the dataset build to add all five levels.</p>
        </div>
      ) : null}
    </div>
  );
}
