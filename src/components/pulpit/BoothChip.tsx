import { Check, Loader2, Unplug } from 'lucide-react';
import { useBooth, CONNECT_BOOTH } from '@/hooks/use-booth';
import { desktop } from '@/lib/desktop';

/** Whether this pulpit is connected to the booth, always in words (1.19.30); opens Connect when it isn't paired */
export function BoothChip() {
  const { status } = useBooth();
  if (!desktop?.booth) return null;
  const paired = status?.paired;
  const connected = paired && status?.connected;
  const label = !paired ? 'Not connected to a booth yet' : connected ? 'Connected to the booth' : 'Looking for the booth…';
  return (
    <button
      type="button"
      onClick={() => !connected && window.dispatchEvent(new Event(CONNECT_BOOTH))}
      className={`h-9 px-3 rounded-full flex items-center gap-2 text-[13.5px] font-semibold whitespace-nowrap ${connected ? 'bg-muted text-foreground' : 'bg-[hsl(38_92%_50%/0.16)] text-[hsl(38_92%_62%)]'}`}
      data-booth-chip={!paired ? 'none' : connected ? 'connected' : 'looking'}
      title={status?.problem ?? label}
    >
      {connected ? <Check className="w-4 h-4" /> : paired ? <Loader2 className="w-4 h-4 motion-safe:animate-spin" /> : <Unplug className="w-4 h-4" />}
      {label}
    </button>
  );
}
