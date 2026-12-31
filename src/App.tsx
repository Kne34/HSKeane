import { useEffect } from 'react';
import { Meter } from './components/Controls';
import { Icon, type IconName } from './components/Icon';
import { speech } from './lib/speech';
import { applyTheme, handleBackButton, requestDurableStorage } from './native/shell';
import { ExamRun } from './screens/ExamRun';
import { ExamSetup } from './screens/ExamSetup';
import { LessonReport } from './screens/LessonReport';
import { Learn } from './screens/Learn';
import { Library } from './screens/Library';
import { PackPage, Packs, ThemePage } from './screens/Packs';
import { Progress } from './screens/Progress';
import { Report, Review } from './screens/Report';
import { Session } from './screens/Session';
import { WordPage, WritePage } from './screens/WordPage';
import { openTab, startNavigation, useNavigation, type Overlay, type Tab } from './state/navigation';
import { startApp, useApp } from './state/store';

const TABS: readonly { tab: Tab; label: string; icon: IconName }[] = [
  { tab: 'learn', label: 'Learn', icon: 'learn' },
  { tab: 'library', label: 'Library', icon: 'library' },
  { tab: 'progress', label: 'Progress', icon: 'progress' },
];

export function App() {
  const phase = useApp((state) => state.phase);
  const theme = useApp((state) => state.settings.theme);
  const { tab, overlays } = useNavigation();

  useEffect(() => {
    void startApp();
    void speech.prepare();
    requestDurableStorage();
    const stopNavigation = startNavigation();
    const stopBackButton = handleBackButton();
    return () => {
      stopNavigation();
      stopBackButton();
    };
  }, []);

  useEffect(() => {
    if (phase === 'ready') return applyTheme(theme);
    return undefined;
  }, [phase, theme]);

  if (phase !== 'ready') return <Opening failed={phase === 'failed'} />;

  return (
    <>
      <div className="app" inert={overlays.length > 0}>
        <main className="app-main">
          {tab === 'learn' ? <Learn /> : null}
          {tab === 'library' ? <Library /> : null}
          {tab === 'progress' ? <Progress /> : null}
        </main>
        <nav className="tabs" aria-label="Main">
          {TABS.map((item) => (
            <button key={item.tab} type="button" aria-current={tab === item.tab ? 'page' : undefined} onClick={() => openTab(item.tab)}>
              <Icon name={item.icon} size={24} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </div>
      {overlays.map((overlay, index) => (
        <div key={index} className="overlay" inert={index < overlays.length - 1}>
          <OverlayView overlay={overlay} />
        </div>
      ))}
    </>
  );
}

function OverlayView({ overlay }: { overlay: Overlay }) {
  const byId = useApp((state) => state.byId);
  if (overlay.type === 'session') return <Session key={overlay.seed} mode={overlay.mode} source={overlay.source ?? null} resume={overlay.resume === true} />;
  if (overlay.type === 'packs') return <Packs initialView={overlay.view} />;
  if (overlay.type === 'theme') return <ThemePage id={overlay.id} />;
  if (overlay.type === 'pack') return <PackPage id={overlay.id} />;
  if (overlay.type === 'lesson') return <LessonReport id={overlay.id} />;
  if (overlay.type === 'exam') return <ExamSetup initialMode={overlay.mode} {...(overlay.scope ? { initialScope: overlay.scope } : {})} />;
  if (overlay.type === 'run') return <ExamRun key={overlay.seed} config={overlay.config} />;
  if (overlay.type === 'report') return <Report key={overlay.id} id={overlay.id} />;
  if (overlay.type === 'review') return <Review id={overlay.id} only={overlay.only} />;
  const word = byId.get(overlay.id);
  if (!word) return null;
  return overlay.type === 'word' ? <WordPage word={word} /> : <WritePage word={word} position={overlay.position ?? 0} />;
}

function Opening({ failed }: { failed: boolean }) {
  const progress = useApp((state) => state.progress);
  return (
    <main className="opening">
      <h1>HSKeane</h1>
      {failed ? (
        <>
          <p>The word list could not be opened. Close other copies of the app, then try again.</p>
          <button type="button" className="button button-primary" onClick={() => void startApp()}>
            Try again
          </button>
        </>
      ) : progress ? (
        <>
          <p aria-live="polite">Preparing your dictionary. This happens once.</p>
          <Meter value={progress.done} total={progress.total} label="Words prepared" />
        </>
      ) : null}
    </main>
  );
}
