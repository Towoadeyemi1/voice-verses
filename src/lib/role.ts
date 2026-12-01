/**
 * What this computer is for (1.19.30, approved mock-up docs/design/sermon-preparation.html): the
 * booth (the live screen and every output) or preparing and preaching (My sermons and In the pulpit
 * only). One download, two roles (OWNER_REQUESTS, 1 Dec 2026).
 */
export type Role = 'booth' | 'pulpit';
const KEY = 'voice-verses-role';
export const ROLE_CHANGED = 'voice-verses-role-changed';

export function loadRole(): Role {
  try {
    return localStorage.getItem(KEY) === 'pulpit' ? 'pulpit' : 'booth';
  } catch {
    return 'booth';
  }
}

export function setRole(role: Role): void {
  localStorage.setItem(KEY, role);
  window.dispatchEvent(new Event(ROLE_CHANGED));
}
