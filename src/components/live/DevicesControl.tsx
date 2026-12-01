import { useEffect, useState, type CSSProperties } from 'react';
import { Pause, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { desktop } from '@/lib/desktop';
import { useDevices } from '@/hooks/use-devices';
import { REMOTE_CHANGED, remoteOnLive } from '@/lib/remoteControl';

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const today = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

/**
 * The live screen's devices button (1.19.29, approved mock-up docs/design/device-control.html): how
 * many paired devices may control the screens, one switch to pause them all (they can still see
 * what's on; nothing is unpaired), and what they did today. Shown only while devices can control.
 */
export function DevicesControl() {
  const [status, refresh] = useDevices();
  const [busy, setBusy] = useState(false);
  if (!status?.running || !desktop?.api?.setPaused) return null;
  const controllers = status.devices.filter((d) => d.scopes.includes('control') && !d.stopped);
  if (!controllers.length && !status.paused) return null;
  const paused = Boolean(status.paused);
  const turn = async (pause: boolean) => {
    setBusy(true);
    try {
      await desktop!.api!.setPaused!(pause);
      await refresh();
      toast(pause ? 'Devices paused' : 'Devices can control the screens again', { description: pause ? 'They can still see what’s on. Only this computer changes the screens.' : undefined });
    } finally {
      setBusy(false);
    }
  };
  const done = (status.activity ?? []).filter((a) => a.device && today(a.at)).slice(0, 5);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={`h-9 px-3 rounded-xl flex items-center gap-2 text-[13.5px] font-semibold whitespace-nowrap ${paused ? 'bg-[hsl(38_92%_50%/0.16)] text-[hsl(38_92%_62%)]' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
          data-devices-control={paused ? 'paused' : 'on'}
          aria-label={paused ? 'Devices paused' : `${controllers.length} device${controllers.length === 1 ? '' : 's'} can control the screens`}
        >
          {paused ? <Pause className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
          {paused ? (
            'Devices paused'
          ) : (
            <span>
              {controllers.length} device{controllers.length === 1 ? '' : 's'}
              {/* On a narrower window the words are in its label */}
              <span className="hidden min-[1760px]:inline"> can control</span>
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[380px] p-4 grid gap-3">
        <div className="flex items-start gap-3">
          <span className="min-w-0 flex-1">
            <b className="block text-[14.5px]">Let devices control the screens</b>
            <span className="block text-[13px] text-muted-foreground">
              {paused ? 'Paused: devices can still see what’s on, but can’t change it. Nothing is unpaired.' : 'Paired devices that may control can Take, Next, Clear and show the logo.'}
            </span>
          </span>
          <button type="button" role="switch" aria-checked={!paused} aria-label="Let devices control the screens" disabled={busy} onClick={() => void turn(!paused)} className="st-switch-like relative w-[46px] h-7 flex-none rounded-full transition-colors" style={{ background: paused ? 'hsl(var(--muted))' : 'hsl(var(--primary))' }} data-devices-switch>
            <span className="absolute top-[3px] left-[3px] w-[22px] h-[22px] rounded-full bg-white shadow transition-transform" style={{ transform: paused ? 'none' : 'translateX(18px)' }} />
          </button>
        </div>
        {done.length > 0 ? (
          <ul className="m-0 p-0 list-none text-[13.5px] divide-y divide-border/60" aria-label="What devices did, today" data-devices-today>
            {done.map((a, i) => (
              <li key={i} className="grid grid-cols-[72px_minmax(0,1fr)] gap-2.5 py-1.5">
                <span className="text-muted-foreground tabular-nums whitespace-nowrap">{hhmm(a.at)}</span>
                <span>
                  <b className="font-semibold">{a.action}{a.detail ? `: ${a.detail}` : ''}</b>, from {a.device}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-[13px] text-muted-foreground">No device has done anything today.</p>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Under Live: the device that put up what is on the screens now, until something else goes up */
export function RemoteBy({ style, className = '' }: { style?: CSSProperties; className?: string }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const update = () => tick((n) => n + 1);
    window.addEventListener(REMOTE_CHANGED, update);
    window.addEventListener('storage', update);
    const t = setInterval(update, 30_000); // "just now" → "2 minutes ago"
    return () => {
      window.removeEventListener(REMOTE_CHANGED, update);
      window.removeEventListener('storage', update);
      clearInterval(t);
    };
  }, []);
  const by = remoteOnLive();
  if (!by) return null;
  const minutes = Math.round((Date.now() - Date.parse(by.at)) / 60_000);
  return (
    <div style={style} className={`${className} flex items-center gap-2 text-[13.5px] px-3 py-2 rounded-xl bg-muted/50 flex-shrink-0`} data-remote-by={by.name}>
      <Smartphone className="w-4 h-4 text-muted-foreground flex-shrink-0" aria-hidden="true" />
      <span className="min-w-0 truncate">
        Put on by <b className="font-semibold">{by.name}</b> · {minutes < 1 ? 'just now' : `${minutes} minute${minutes === 1 ? '' : 's'} ago`}
      </span>
    </div>
  );
}
