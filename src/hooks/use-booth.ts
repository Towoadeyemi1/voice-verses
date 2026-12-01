import { useEffect, useState } from 'react';
import { desktop, type BoothStatus } from '@/lib/desktop';

export const CONNECT_BOOTH = 'voice-verses-connect-booth';

/** What the screens show now, as the booth tells this pulpit */
export interface LiveNow {
  kind: string;
  reference?: string;
  text?: string;
  title?: string;
}

/** The pulpit's connection to the booth (1.19.30), kept current; and what the screens show */
export function useBooth(): { status: BoothStatus | null; live: LiveNow | null } {
  const [status, setStatus] = useState<BoothStatus | null>(null);
  const [live, setLive] = useState<LiveNow | null>(null);
  useEffect(() => {
    const b = desktop?.booth;
    if (!b) return;
    void b.status().then(setStatus);
    const offState = b.onState(setStatus);
    const offEvent = b.onEvent((e) => {
      const name = String(e.name ?? e.type ?? '').replace(/^org\.voiceverses\./, '').replace(/\.v\d+$/, '');
      if (name !== 'live.changed') return;
      const d = (e.data ?? {}) as { kind?: string; reference?: string; text?: string; slide?: { title?: string; content?: string } };
      setLive({ kind: d.kind ?? 'clear', reference: d.reference, text: d.text ?? d.slide?.content, title: d.slide?.title });
    });
    return () => {
      offState();
      offEvent();
    };
  }, []);
  return { status, live };
}
