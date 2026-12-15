import { useEffect } from 'react';
import { usePrefs } from '@/core/prefs';
import { useProject } from '@/core/store';
import { OverlayHost } from '@/ui';
import Home from '@/features/home/Home';
import Workspace from './Workspace';

export default function App() {
  const status = useProject((s) => s.status);
  const uiScale = usePrefs((s) => s.uiScale);

  // All chrome is sized in rem, so this one value scales the interface.
  useEffect(() => {
    document.documentElement.style.fontSize = `${uiScale}%`;
  }, [uiScale]);

  return (
    <>
      {status === 'ready' ? <Workspace /> : <Home />}
      <OverlayHost />
    </>
  );
}
