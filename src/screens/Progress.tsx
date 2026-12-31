import { useMemo } from 'react';
import { VoiceNotice } from '../components/Audio';
import { Choice, Meter, Toggle } from '../components/Controls';
import { QuizSummary, SessionHistory } from '../components/History';
import { LevelSeal } from '../components/Text';
import { isMastered } from '../lib/srs';
import { currentStreak, recentDays } from '../lib/streak';
import { dayKey } from '../lib/time';
import { useNow } from '../lib/useNow';
import { changeSettings, useApp } from '../state/store';
import { HSK_LEVELS } from '../types';

const GOALS = [5, 10, 15, 20].map((value) => ({ value, label: String(value) }));
const SIZES = [5, 6, 7, 8, 9, 10].map((value) => ({ value, label: String(value) }));
const THEMES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const;

export function Progress() {
  const now = useNow();
  const words = useApp((state) => state.words);
  const records = useApp((state) => state.records);
  const activity = useApp((state) => state.activity);
  const settings = useApp((state) => state.settings);
  const edition = useApp((state) => state.edition);

  const studied = activity.get(dayKey(now))?.wordIds.length ?? 0;
  const streak = currentStreak(activity, now);
  const week = recentDays(activity, now, 7);
  const peak = Math.max(settings.dailyGoal, ...week.map((day) => day.count));

  const levels = useMemo(
    () =>
      HSK_LEVELS.map((level) => {
        const members = words.filter((word) => word.hskLevel === level);
        const started = members.filter((word) => records.has(word.id));
        const mastered = started.filter((word) => isMastered(records.get(word.id)));
        return { level, total: members.length, started: started.length, mastered: mastered.length };
      }),
    [words, records],
  );

  return (
    <div className="screen progress">
      <header className="screen-head">
        <h1>Progress</h1>
      </header>

      <section className="today" aria-label="Today">
        <div className="figure">
          <strong>{studied}</strong>
          <span>of {settings.dailyGoal} words today</span>
        </div>
        <div className="figure">
          <strong>{streak}</strong>
          <span>{streak === 1 ? 'day in a row' : 'days in a row'}</span>
        </div>
      </section>
      <Meter value={studied} total={settings.dailyGoal} label="Daily word goal" />

      <section className="week" aria-label="Words studied in the last seven days">
        {week.map((day) => (
          <div key={day.day} className="week-day" role="img" aria-label={`${day.day}: ${day.count} words`}>
            <div className="week-track">
              <span style={{ height: `${(day.count / peak) * 100}%` }} data-met={day.count >= settings.dailyGoal} />
            </div>
            <span className="week-label" aria-hidden="true">
              {day.label}
            </span>
          </div>
        ))}
      </section>

      <section aria-labelledby="mastery-title">
        <h2 id="mastery-title" className="section-label">
          Mastery by level
        </h2>
        <ul className="mastery">
          {levels.map((item) => (
            <li key={item.level}>
              <LevelSeal level={item.level} size="large" />
              <div className="mastery-body">
                <div className="mastery-line">
                  <span>HSK {item.level}</span>
                  <span className="mastery-count">
                    {item.mastered} of {item.total}
                  </span>
                </div>
                <div className="mastery-bar" role="img" aria-label={`${item.mastered} mastered, ${item.started - item.mastered} learning, ${item.total} in total`}>
                  <span className="bar-mastered" style={{ width: `${item.total ? (item.mastered / item.total) * 100 : 0}%` }} />
                  <span className="bar-learning" style={{ width: `${item.total ? ((item.started - item.mastered) / item.total) * 100 : 0}%` }} />
                </div>
              </div>
            </li>
          ))}
        </ul>
        <div className="legend">
          <span className="legend-mastered">Mastered</span>
          <span className="legend-learning">Learning</span>
        </div>
      </section>

      <QuizSummary />
      <SessionHistory />

      <section aria-labelledby="settings-title">
        <h2 id="settings-title" className="section-label">
          Preferences
        </h2>
        <div className="settings">
          <Choice label="Words per day" value={settings.dailyGoal} options={GOALS} onChange={(dailyGoal) => changeSettings({ dailyGoal })} />
          <Choice label="Words per session" value={settings.sessionSize} options={SIZES} onChange={(sessionSize) => changeSettings({ sessionSize })} />
          <Choice label="Theme" value={settings.theme} options={THEMES} onChange={(theme) => changeSettings({ theme })} />
          <Toggle label="Color pinyin by tone" checked={settings.toneColors} onChange={(toneColors) => changeSettings({ toneColors })} />
          <Toggle label="Play audio automatically" checked={settings.autoplay} onChange={(autoplay) => changeSettings({ autoplay })} />
        </div>
        <VoiceNotice />
        <p className="colophon">
          {edition}. {words.length.toLocaleString('en')} words on this device. Definitions from CC-CEDICT, sentences from Tatoeba, strokes and character origins from Make Me a Hanzi.
        </p>
      </section>
    </div>
  );
}
