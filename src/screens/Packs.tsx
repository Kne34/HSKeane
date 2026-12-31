import { useEffect, useMemo, useState } from 'react';
import { LevelPicker, Meter, PageBar } from '../components/Controls';
import { Icon } from '../components/Icon';
import { LessonWords } from '../components/LessonWords';
import { Hanzi } from '../components/Text';
import { loadThemes } from '../data/packs';
import { findPack, learnedIn, levelPacks, nextPack, TEST_GOAL, themePacks, type LessonPack } from '../lib/lessonPacks';
import { useNow } from '../lib/useNow';
import { missedSession, resumeSession, sessionFrom, sourceOf } from '../state/lessons';
import { goBack, openOverlay } from '../state/navigation';
import { useApp } from '../state/store';
import type { HskLevel, WordTheme } from '../types';

const PREVIEW = 5;

function useThemes(): readonly WordTheme[] | null {
  const [themes, setThemes] = useState<readonly WordTheme[] | null>(null);
  useEffect(() => {
    let active = true;
    void loadThemes().then((found) => {
      if (active) setThemes(found ?? []);
    });
    return () => {
      active = false;
    };
  }, []);
  return themes;
}

function PackList({ packs }: { packs: readonly LessonPack[] }) {
  const records = useApp((state) => state.records);
  const lessons = useApp((state) => state.lessons);
  const upcoming = nextPack(packs, records);
  return (
    <ol className="pack-list">
      {packs.map((pack) => {
        const learned = learnedIn(pack, records);
        const best = lessons.get(pack.id)?.best ?? null;
        const suggested = pack.id === upcoming?.id;
        return (
          <li key={pack.id}>
            <button type="button" className="pack-row" data-suggested={suggested} onClick={() => openOverlay({ type: 'pack', id: pack.id })}>
              <span className="pack-number">{pack.number}</span>
              <span className="pack-main">
                <Hanzi className="pack-preview">{pack.words.slice(0, PREVIEW).map((word) => word.hanzi).join('  ')}</Hanzi>
                <Meter value={learned} total={pack.words.length} label={`${learned} of ${pack.words.length} words learned`} />
                <span className="pack-meta">
                  {suggested ? <strong>Next up</strong> : null}
                  <span>{learned === 0 ? 'New' : learned === pack.words.length ? 'All learned' : `${learned} of ${pack.words.length} learned`}</span>
                </span>
              </span>
              {best !== null ? (
                <span className="result-badge" data-tone={best >= TEST_GOAL ? 'jade' : 'warm'} aria-label={`Best test ${best} percent`}>
                  {best}%
                </span>
              ) : null}
              <Icon name="forward" size={18} />
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function Packs({ initialView }: { initialView: 'level' | 'theme' }) {
  const words = useApp((state) => state.words);
  const studyLevel = useApp((state) => state.settings.level);
  const [view, setView] = useState(initialView);
  const [level, setLevel] = useState<HskLevel>(studyLevel);
  const packs = useMemo(() => levelPacks(words, level), [words, level]);
  return (
    <div className="page">
      <PageBar title="Learn Packs" onClose={goBack} />
      <div className="setup-mode segmented" role="group" aria-label="Group packs">
        <button type="button" aria-pressed={view === 'level'} onClick={() => setView('level')}>
          By level
        </button>
        <button type="button" aria-pressed={view === 'theme'} onClick={() => setView('theme')}>
          By theme
        </button>
      </div>
      {view === 'level' ? (
        <div className="page-scroll packs" key={level}>
          <LevelPicker value={level} onChange={setLevel} />
          <PackList packs={packs} />
        </div>
      ) : (
        <ThemeList />
      )}
    </div>
  );
}

function ThemeList() {
  const themes = useThemes();
  const words = useApp((state) => state.words);
  const records = useApp((state) => state.records);
  const items = useMemo(() => (themes ?? []).map((theme) => ({ theme, packs: themePacks(theme, words) })).filter((item) => item.packs.length > 0), [themes, words]);
  if (!themes) return null;
  return (
    <div className="page-scroll packs">
      {items.length === 0 ? <p className="empty">The themes could not be loaded. Try again when you are online.</p> : null}
      <ul className="pack-list">
        {items.map(({ theme, packs }) => {
          const total = packs.reduce((sum, pack) => sum + pack.words.length, 0);
          const learned = packs.reduce((sum, pack) => sum + learnedIn(pack, records), 0);
          return (
            <li key={theme.id}>
              <button type="button" className="pack-row" onClick={() => openOverlay({ type: 'theme', id: theme.id })}>
                <span className="pack-main">
                  <span className="theme-title">
                    {theme.title} <Hanzi>{theme.hanzi}</Hanzi>
                  </span>
                  <Meter value={learned} total={total} label={`${learned} of ${total} words learned`} />
                  <span className="pack-meta">
                    <span>
                      {packs.length} {packs.length === 1 ? 'pack' : 'packs'}
                    </span>
                    <span>
                      {learned} of {total} learned
                    </span>
                  </span>
                </span>
                <Icon name="forward" size={18} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ThemePage({ id }: { id: string }) {
  const themes = useThemes();
  const words = useApp((state) => state.words);
  const theme = themes?.find((item) => item.id === id);
  const packs = useMemo(() => (theme ? themePacks(theme, words) : []), [theme, words]);
  return (
    <div className="page">
      <PageBar title={theme?.title ?? 'Theme'} onClose={goBack} />
      <div className="page-scroll packs">
        <PackList packs={packs} />
      </div>
    </div>
  );
}

export function PackPage({ id }: { id: string }) {
  const now = useNow();
  const themes = useThemes();
  const words = useApp((state) => state.words);
  const records = useApp((state) => state.records);
  const progress = useApp((state) => state.lessons.get(id));
  const draft = useApp((state) => state.draft);
  const pack = useMemo(() => (themes ? findPack(id, words, themes) : null), [id, themes, words]);
  if (!pack) return null;

  const learned = learnedIn(pack, records);
  const missed = (progress?.missed ?? []).filter((wordId) => pack.words.some((word) => word.id === wordId));
  const unfinished = draft?.source?.packId === pack.id ? draft : null;
  const learn = (): void => openOverlay(sessionFrom(sourceOf(pack)));

  return (
    <div className="page">
      <PageBar title={pack.title} onClose={goBack} />
      <div className="page-scroll">
        <div className="summary-figures">
          <div>
            <strong>
              {learned} / {pack.words.length}
            </strong>
            <span>Words learned</span>
          </div>
          <div data-quiet={!progress || progress.best === null}>
            <strong>{progress?.best === null || progress?.best === undefined ? 'No test yet' : `${progress.best}%`}</strong>
            <span>Best test</span>
          </div>
        </div>
        {missed.length > 0 ? (
          <button type="button" className="button button-outline practice-missed" onClick={() => openOverlay(missedSession(missed, sourceOf(pack)))}>
            Practice missed words ({missed.length})
          </button>
        ) : null}
        {unfinished ? (
          <button type="button" className="text-button" onClick={learn}>
            Start this pack from the beginning
          </button>
        ) : null}
        <LessonWords words={pack.words} missed={missed} now={now} />
      </div>
      <footer className="step-actions step-actions-pair">
        <button type="button" className="button button-outline" onClick={() => openOverlay({ type: 'run', config: { mode: 'test', packId: pack.id }, seed: Date.now() })}>
          Pack Test
        </button>
        <button type="button" className="button button-primary" onClick={unfinished ? () => openOverlay(resumeSession()) : learn}>
          {unfinished ? 'Continue' : learned === 0 ? 'Start' : learned < pack.words.length ? 'Keep learning' : 'Learn again'}
        </button>
      </footer>
    </div>
  );
}
