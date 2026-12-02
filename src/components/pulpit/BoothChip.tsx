import { useEffect, useState } from 'react';
import { Check, Loader2, Unplug, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { boothWords, useBooth, CONNECT_BOOTH } from '@/hooks/use-booth';
import { desktop, type BoothStatus } from '@/lib/desktop';

const secondsAgo = (ms: number | null | undefined) => {
  if (!ms) return 'not yet';
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  return s < 2 ? 'just now' : s < 90 ? `${s} seconds ago` : `${Math.round(s / 60)} minutes ago`;
};
const tapTime = (rtt: number | null | undefined) => (rtt == null ? 'not measured yet' : rtt < 1000 ? `about ${Math.max(0.1, Math.round(rtt / 100) / 10)} s` : `${Math.round(rtt / 100) / 10} s (slow)`);
const clock = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');

/**
 * The connection, always in words (1.19.32, approved mock-up docs/design/pulpit-connection.html,
 * screen 3): Connected to the booth, Reconnecting…, or Not connected with why. Connected, it opens
 * how recently the booth was heard and how fast a tap reaches the screens; otherwise Connect.
 */
export function BoothChip() {
  const { status } = useBooth();
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);
  // While open: measure a tap's time once, and keep "heard … ago" current
  useEffect(() => {
    if (!open) return;
    void desktop?.booth?.request('/me');
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [open]);
  const [fresh, setFresh] = useState<BoothStatus | null>(null);
  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => void desktop?.booth?.status().then(setFresh), 1000);
    void desktop?.booth?.status().then(setFresh);
    return () => clearInterval(t);
  }, [open]);
  if (!desktop?.booth) return null;
  const words = boothWords(status);
  const s = fresh ?? status;
  const chip = (
    <button
      type="button"
      onClick={() => words.tone !== 'ok' && !status?.connected && window.dispatchEvent(new Event(CONNECT_BOOTH))}
      className={`h-9 px-3 rounded-full flex items-center gap-2 text-[13.5px] font-semibold whitespace-nowrap ${words.tone === 'ok' ? 'bg-muted text-foreground' : words.tone === 'warn' ? 'bg-[hsl(38_92%_50%/0.16)] text-[hsl(38_92%_62%)]' : 'bg-muted text-foreground'}`}
      data-booth-chip={!status?.paired ? 'none' : status.connected ? 'connected' : status.reason ?? 'looking'}
      title={words.why ?? words.label}
    >
      {words.tone === 'ok' ? (
        <Check className="w-4 h-4 text-[hsl(var(--next))]" />
      ) : words.tone === 'warn' ? (
        <Loader2 className="w-4 h-4 motion-safe:animate-spin" />
      ) : status?.paired ? (
        <X className="w-4 h-4" />
      ) : (
        <Unplug className="w-4 h-4" />
      )}
      {words.label}
    </button>
  );
  if (!status?.connected) return chip;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{chip}</PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] grid gap-2.5" data-booth-details>
        <b className="text-[15px]">Connected to {s?.name ?? 'the booth'}</b>
        {[
          ['Last heard from the booth', secondsAgo(s?.lastHeard)],
          ['A tap reaches the screens in', tapTime(s?.rtt)],
          ['The booth’s address', s?.host ?? ''],
          ['Connected since', clock(s?.since)],
        ].map(([k, v]) => (
          <span key={k} className="flex justify-between gap-3 text-[13.5px]">
            <span className="text-muted-foreground">{k}</span>
            <span className="font-semibold text-right">{v}</span>
          </span>
        ))}
        <span className="text-[13px] text-muted-foreground">If the Wi-Fi drops, it reconnects by itself within seconds. Your notes never need the booth.</span>
        <Button variant="ghost" className="justify-self-start" onClick={() => setOpen(false)}>
          Close
        </Button>
      </PopoverContent>
    </Popover>
  );
}
