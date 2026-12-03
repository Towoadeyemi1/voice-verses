import { useEffect, useState } from 'react';
import { useDoubleClickFullscreen } from '@/hooks/use-pointer-active';
import { RunSheetPhone, RunSheetScreen, useRunSheet } from '@/components/RunSheetScreen';

/**
 * The run sheet window (1.19.33): on a screen in Settings → Screens, or in any browser through
 * network outputs (a TV backstage, a phone). A phone-sized window gets the phone layout.
 */
const RunSheet = () => {
  const { sheet, now } = useRunSheet();
  const measure = () => ({ width: window.innerWidth, height: window.innerHeight });
  const [size, setSize] = useState(measure);
  useEffect(() => {
    const resize = () => setSize(measure());
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  useDoubleClickFullscreen();
  if (size.width < 720) return <RunSheetPhone sheet={sheet} now={now} />;
  // Drawn at 1920×1080 and fitted to the screen, centred on any shape
  const scale = Math.min(size.width / 1920, size.height / 1080);
  return (
    <div className="fixed inset-0 overflow-hidden" style={{ background: '#0b0a0d' }}>
      <RunSheetScreen
        sheet={sheet}
        now={now}
        style={{ position: 'absolute', left: (size.width - 1920 * scale) / 2, top: (size.height - 1080 * scale) / 2, transform: `scale(${scale})`, transformOrigin: '0 0' }}
      />
    </div>
  );
};

export default RunSheet;
