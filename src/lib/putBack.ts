import { ServiceStorage } from './serviceStorage';
import { desktop } from './desktop';
import { Change, logChange, markPutBack, withoutLog } from './people';
import type { MediaItem, Service } from '@/types/service';

/**
 * Put it back (Who changed what, 1.19.38): undoes one change, only if nothing has changed it since,
 * so putting back an old change never throws away a newer one.
 */
export type PutBackResult = 'done' | 'changed-since' | 'cannot';

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const stamp = (x: unknown) => (x as { updatedAt?: string } | null)?.updatedAt;

/** Tell the open pages that a setting changed (they listen for "<key>-changed" or a storage event) */
function announce(key: string, value: string | null) {
  window.dispatchEvent(new Event(`${key}-changed`));
  try {
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: value, storageArea: localStorage }));
  } catch {
    /* older engines: the custom event is enough */
  }
  window.dispatchEvent(new CustomEvent('settings-updated'));
}

export async function putBack(change: Change): Promise<PutBackResult> {
  const undo = change.undo;
  if (!undo || change.putBack) return 'cannot';
  if (undo.type === 'key') {
    if (localStorage.getItem(undo.key) !== undo.after) return 'changed-since';
    await withoutLog(() => (undo.before === null ? localStorage.removeItem(undo.key) : localStorage.setItem(undo.key, undo.before)));
    announce(undo.key, undo.before);
  } else if (undo.type === 'service') {
    const current = (await ServiceStorage.getServices()).find((s) => s.id === undo.id) ?? null;
    if (undo.after ? !current || stamp(current) !== stamp(undo.after) : current) return 'changed-since';
    await withoutLog(() => (undo.before ? ServiceStorage.saveService({ ...(undo.before as Service), date: new Date((undo.before as Service).date) }) : ServiceStorage.deleteService(undo.id)));
  } else if (undo.type === 'media') {
    const current = (await ServiceStorage.getMedia()).find((m) => m.id === undo.id) ?? null;
    if (undo.after ? !current || stamp(current) !== stamp(undo.after) : current) return 'changed-since';
    await withoutLog(() => (undo.before ? ServiceStorage.saveMediaItem(undo.before as MediaItem) : ServiceStorage.deleteMediaItem(undo.id)));
  } else if (undo.type === 'screens') {
    if (!desktop) return 'cannot';
    const current = await desktop.screens.get();
    if (!same(current, undo.after)) return 'changed-since';
    await desktop.screens.set(undo.before as Parameters<typeof desktop.screens.set>[0]);
    window.dispatchEvent(new Event('voice-verses-screens-changed'));
  }
  await markPutBack(change.id);
  logChange({ part: change.part, what: `put back: ${change.by} ${change.what}`, detail: change.detail });
  return 'done';
}
