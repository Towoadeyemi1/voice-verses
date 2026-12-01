import { useEffect, useState } from 'react';
import { desktop, type ApiStatus } from '@/lib/desktop';

/** Other apps and devices (the local API), kept current: null in the web build or until known */
export function useDevices(): [ApiStatus | null, () => Promise<void>] {
  const [status, setStatus] = useState<ApiStatus | null>(null);
  const refresh = async () => {
    if (desktop?.api) setStatus(await desktop.api.status().catch(() => null));
  };
  useEffect(() => {
    if (!desktop?.api) return;
    void refresh();
    return desktop.api.onChange(() => void refresh());
  }, []);
  return [status, refresh];
}
