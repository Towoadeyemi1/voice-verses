import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { loadRole } from '@/lib/role';
import { LiveWorkspace } from '@/components/LiveWorkspace';
import { AppMode, loadAppMode } from '@/lib/appMode';
import ProPresenterLive from './ProPresenterLive';

const Index = () => {
  const [mode, setMode] = useState<AppMode>(loadAppMode);

  useEffect(() => {
    const update = () => setMode(loadAppMode());
    window.addEventListener('app-mode-changed', update);
    return () => window.removeEventListener('app-mode-changed', update);
  }, []);

  // A computer for preparing and preaching opens on its sermons (1.19.30)
  if (loadRole() === 'pulpit') return <Navigate to="/sermons" replace />;
  if (mode === 'propresenter') return <ProPresenterLive />;

  return <LiveWorkspace />;
};

export default Index;
