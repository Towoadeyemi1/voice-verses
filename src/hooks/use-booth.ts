import { useEffect, useState } from 'react';
import { desktop, type BoothStatus } from '@/lib/desktop';
import { plainVerseText } from '@/lib/verseText';

export const CONNECT_BOOTH = 'voice-verses-connect-booth';

/** What the screens show now, as the booth tells this pulpit */
export interface LiveNow {
  kind: string;
  reference?: string;
  text?: string;
  title?: string;
  slideId?: string;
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
      if (name === 'live.changed') setLive(liveOf(e.data));
    });
    return () => {
      offState();
      offEvent();
    };
  }, []);
  // What is on now, when the connection comes (events only say what changes)
  const connected = !!status?.connected;
  useEffect(() => {
    if (!connected || !desktop?.booth) return;
    void desktop.booth.request('/live').then((r) => r.status === 200 && setLive(liveOf(r.json?.live)));
  }, [connected]);
  return { status, live };
}

function liveOf(data: unknown): LiveNow {
  const d = (data ?? {}) as { kind?: string; reference?: string; text?: string; slide?: { id?: string; title?: string; content?: string } };
  const text = d.text ?? d.slide?.content;
  return { kind: d.kind ?? 'clear', reference: d.reference, text: text ? plainVerseText(text) : undefined, title: d.slide?.title, slideId: d.slide?.id };
}

/** Where the connection stands, in a few words */
export function boothWords(status: BoothStatus | null): { label: string; tone: 'ok' | 'warn' | 'off'; why?: string } {
  if (!status?.paired) return { label: 'Not connected to a booth yet', tone: 'off' };
  if (status.connected) return { label: 'Connected to the booth', tone: 'ok' };
  if (status.reason === 'reconnecting' || !status.reason) return { label: 'Reconnecting…', tone: 'warn', why: status.problem ?? undefined };
  return { label: 'Not connected', tone: 'off', why: status.problem ?? undefined };
}

