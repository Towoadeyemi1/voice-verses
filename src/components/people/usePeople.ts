import { useEffect, useState } from 'react';
import { canChange, canManagePeople, currentPerson, loadPeople, PEOPLE_CHANGED, type PartId, type People, type Person } from '@/lib/people';

/** People and roles as they are now, kept up to date in every page and window */
export function usePeople(): { people: People; me: Person | null; tick: number } {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const again = () => setTick((n) => n + 1);
    const storage = (e: StorageEvent) => (e.key === 'voice-verses-people' || e.key === 'voice-verses-at-booth') && again();
    window.addEventListener(PEOPLE_CHANGED, again);
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener(PEOPLE_CHANGED, again);
      window.removeEventListener('storage', storage);
    };
  }, []);
  const people = loadPeople();
  return { people, me: currentPerson(people), tick };
}

/** Whether this part is locked for whoever is at the booth now (kept up to date) */
export function useLocked(part?: PartId | 'people'): boolean {
  const { people } = usePeople();
  if (!part || !people.enabled) return false;
  return part === 'people' ? !canManagePeople(people) : !canChange(part, people);
}

/** While it is up, keys never reach the page behind it (Space would take on the live screen) */
export function useHoldKeys() {
  useEffect(() => {
    const hold = (e: KeyboardEvent) => e.key !== 'Tab' && e.stopPropagation();
    window.addEventListener('keydown', hold, true);
    window.addEventListener('keyup', hold, true);
    return () => {
      window.removeEventListener('keydown', hold, true);
      window.removeEventListener('keyup', hold, true);
    };
  }, []);
}
