import { useEffect, useState } from 'react';
import { isChecking, PCO_CHANGED, pcoState, type PcoState } from '@/lib/planningCenter/sync';

/** "2 minutes ago" */
export function ago(iso?: string): string {
  if (!iso) return 'not yet';
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** The Planning Center state, kept current */
export function usePlanningCenter(): [PcoState, boolean] {
  const [state, setState] = useState(pcoState);
  const [checking, setChecking] = useState(isChecking);
  useEffect(() => {
    const update = () => {
      setState(pcoState());
      setChecking(isChecking());
    };
    window.addEventListener(PCO_CHANGED, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(PCO_CHANGED, update);
      window.removeEventListener('storage', update);
    };
  }, []);
  return [state, checking];
}
