/**
 * Which device did what (1.19.29, approved mock-up docs/design/device-control.html): when a paired
 * device changes the screens, the live screen says so under Live ("Put on by Stream Deck in the booth ·
 * just now") until something else goes up. The full record (7 days) is kept by the desktop app
 * (electron/api.js) and shown in Settings → Other apps and devices and the live screen's devices button.
 */
const KEY = 'voice-verses-remote';
export const REMOTE_CHANGED = 'voice-verses-remote-changed';
const LIVE_KEY = 'voice-verses-live';

/** What a command did, as the booth reads it */
export function actionWords(command: string, body: Record<string, unknown> = {}): string {
  const ref = typeof body.reference === 'string' ? body.reference : '';
  switch (command) {
    case 'live.show':
      return `Show${ref ? `: ${ref}` : ''}`;
    case 'live.next':
      return `Next${ref ? `: ${ref}` : ''}`;
    case 'live.take':
      return 'Take';
    case 'live.clear':
      return 'Clear';
    case 'live.logo':
      return 'Logo';
    case 'live.advance':
      return 'Forward';
    case 'live.back':
      return 'Back';
    default:
      return command;
  }
}

/** Commands that change what the room sees (Next doesn't) */
const CHANGES_LIVE = new Set(['live.show', 'live.take', 'live.clear', 'live.logo', 'live.advance', 'live.back']);

/** A device changed the screens: remembered with what is on now, so the note goes when that changes */
export function noteRemote(by: { id: string; name: string }, command: string, body: Record<string, unknown>): void {
  if (!CHANGES_LIVE.has(command)) return;
  // What is on is written a moment after the command is answered
  setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ name: by.name, action: actionWords(command, body), at: new Date().toISOString(), live: localStorage.getItem(LIVE_KEY) }));
      window.dispatchEvent(new Event(REMOTE_CHANGED));
    } catch {
      // Storage full: the note is only a courtesy
    }
  }, 300);
}

/** The device that put up what is on the screens now, if a device did */
export function remoteOnLive(): { name: string; action: string; at: string } | null {
  try {
    const note = JSON.parse(localStorage.getItem(KEY) || 'null');
    return note && note.live === localStorage.getItem(LIVE_KEY) ? { name: note.name, action: note.action, at: note.at } : null;
  } catch {
    return null;
  }
}
