import { useSearchParams } from 'react-router-dom';
import { AppShell } from '@/components/shell/AppShell';
import { SettingsPanel, type Pane } from '@/components/SettingsPanel';

/** Settings as a page (the live screen opens the same panel over itself); ?pane= opens one page of it. */
const Settings = () => {
  const [params] = useSearchParams();
  const pane = params.get('pane') as Pane | null;
  return (
    <AppShell title="Settings" subtitle="Everything saves as you change it.">
      <SettingsPanel framed={false} initial={pane ?? undefined} key={pane ?? ''} />
    </AppShell>
  );
};

export default Settings;
