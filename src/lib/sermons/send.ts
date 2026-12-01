/**
 * Sending a sermon to the booth (1.19.30): over the pulpit's connection (electron/booth.js), into the
 * services it is for. Sent as it changes, and again when the booth is back; never pretends it arrived.
 */
import { desktop } from '@/lib/desktop';
import { practising } from '@/lib/practice';
import { markSent, type Sermon } from './sermon';
import { packageOf } from './toService';

/** What a sermon would send now, as a short signature (to know whether the booth has it) */
export function sigOf(s: Sermon): string {
  const text = JSON.stringify(packageOf(s));
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

export const needsSending = (s: Sermon) => s.services.length > 0 && s.sentSig !== sigOf(s);

export async function sendToBooth(s: Sermon): Promise<{ ok: boolean; message?: string; services?: string[]; missing?: string[] }> {
  if (!desktop?.booth) return { ok: false, message: 'Sending to the booth needs the desktop app.' };
  // Practice (Training) sends nothing
  if (practising()) return { ok: false, message: 'Not sent while you practise.' };
  if (!s.services.length) return { ok: false, message: 'Choose the service it is for first.' };
  const r = await desktop.booth.request('/sermons', { method: 'POST', body: packageOf(s) });
  if (r.status === 200) {
    await markSent(s.id, sigOf(s));
    return { ok: true, services: r.json?.services, missing: r.json?.missing };
  }
  return { ok: false, message: r.json?.error?.message ?? 'The booth didn’t take it. It will be sent again.' };
}

/** The booth's services on a day: [{ id, name, time }] (empty when not connected) */
export async function boothServices(date: string): Promise<{ id: string; name: string; time: string }[]> {
  if (!desktop?.booth || !date) return [];
  const r = await desktop.booth.request(`/services?date=${encodeURIComponent(date)}`);
  if (r.status !== 200) return [];
  return (r.json?.services ?? []).map((s: { id: string; name: string; time?: string | null }) => ({ id: s.id, name: s.name, time: s.time ?? '' }));
}

const ago = (iso?: string) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  return m < 1 ? 'just now' : m < 60 ? `${m} minute${m === 1 ? '' : 's'} ago` : `on ${new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`;
};
/** Where a sermon stands with the booth, in words */
export function sentWords(s: Sermon, connected: boolean): string {
  if (!s.services.length) return 'Choose its service to send it to the booth';
  if (!needsSending(s)) return `✓ Sent to the booth ${ago(s.sentAt)}`;
  return connected ? 'Sending to the booth…' : 'Goes to the booth when it is connected';
}

