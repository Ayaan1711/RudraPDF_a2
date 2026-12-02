import { lazy, Suspense, useEffect, useState } from 'react';
import LandingPage from './components/LandingPage';
import { applyTheme, readStoredThemeId, storeThemeId, themeById } from './lib/theme';
import { goToLanding, goToStudio, readIntent, readView, subscribeToView, type StudioIntent, type View } from './lib/route';

/** The studio holds the PDF engine and its dialogs, so it loads behind the home page's first paint. */
const StudioApp = lazy(() => import('./StudioApp'));

export default function App() {
  const [view, setView] = useState<View>(() => readView());
  const [intent, setIntent] = useState<StudioIntent | null>(() => readIntent());
  const [openedStudio, setOpenedStudio] = useState<boolean>(() => readView() === 'studio');
  const [themeId, setThemeId] = useState<string>(() => readStoredThemeId());

  useEffect(() => { applyTheme(themeById(themeId)); storeThemeId(themeId); }, [themeId]);

  useEffect(() => subscribeToView(() => {
    const next = readView();
    setView(next); setIntent(readIntent());
    if (next === 'studio') setOpenedStudio(true);
  }), []);

  /** The studio stays mounted while the home page is shown, so going home never throws away the open document. */
  return <>
    {openedStudio && <div className={view === 'studio' ? 'studio-host' : 'studio-host studio-host-hidden'}>
      <Suspense fallback={<div className="studio-loading">Opening the studio…</div>}>
        <StudioApp themeId={themeId} onTheme={setThemeId} intent={intent} active={view === 'studio'} onHome={goToLanding} />
      </Suspense>
    </div>}
    {view === 'landing' && <LandingPage themeId={themeId} onThemeChange={setThemeId} onEnter={(next) => goToStudio(next)} />}
  </>;
}
