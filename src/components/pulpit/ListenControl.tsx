import { useEffect, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { useBooth } from '@/hooks/use-booth';
import { desktop } from '@/lib/desktop';
import { loadPulpitMic, PULPIT_LISTEN_CHANGED, pulpitListen, savePulpitMic, start, stop } from '@/lib/pulpitListen';
import { listMicrophones } from '@/speech/audioInput';

const plugged = (label: string) => /usb|wireless|dji|rode|lav|shure|sennheiser|receiver|audio-technica|boya|hollyland|saramonic|headset/i.test(label);
const builtIn = (label: string) => /built-in|internal|macbook|imac|ipad|array|integrated/i.test(label);
const hint = (label: string) =>
  plugged(label) ? 'A microphone plugged in: best when it is on the preacher, as it hears you, not the room.' : builtIn(label) ? 'This computer’s own microphone: works on the pulpit, but hears the room and the speakers too.' : 'A microphone or sound input.';

function useListen() {
  const [s, set] = useState(pulpitListen);
  useEffect(() => {
    const on = () => set(pulpitListen());
    window.addEventListener(PULPIT_LISTEN_CHANGED, on);
    return () => window.removeEventListener(PULPIT_LISTEN_CHANGED, on);
  }, []);
  return s;
}

/**
 * Listen with this computer (1.19.32, approved mock-up docs/design/pulpit-connection.html, screen 4):
 * the chip in the preacher's top bar says whether the booth is hearing the preacher, and opens the
 * switch, the microphone and its level.
 */
export function ListenControl() {
  const listen = useListen();
  const { status } = useBooth();
  const [open, setOpen] = useState(false);
  const [mics, setMics] = useState<MediaDeviceInfo[] | null>(null);
  useEffect(() => {
    if (!open) return;
    void listMicrophones().then(setMics);
  }, [open]);
  if (!desktop?.booth) return null;
  const sending = status?.listen?.state;
  const micName = listen.mic.name ?? 'this computer’s microphone';
  const label = !listen.on ? 'Listening: Off' : sending === 'sending' && status?.connected ? `Listening: ${micName}` : sending === 'refused' ? 'Listening stopped' : 'Listening: reconnecting…';
  const tone = !listen.on ? 'off' : sending === 'sending' && status?.connected ? 'ok' : 'warn';
  const chosen = listen.mic.deviceId ?? mics?.[0]?.deviceId ?? null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`h-9 px-3 rounded-full flex items-center gap-2 text-[13.5px] font-semibold whitespace-nowrap max-w-[300px] ${tone === 'ok' ? 'bg-[hsl(var(--next)/0.16)] text-foreground' : tone === 'warn' ? 'bg-[hsl(38_92%_50%/0.16)] text-[hsl(38_92%_62%)]' : 'bg-muted text-foreground'}`}
        data-listen-chip={tone}
        title="Listen with this computer: send your voice to the booth"
      >
        {listen.on ? <i className={`w-2.5 h-2.5 rounded-full shrink-0 ${tone === 'ok' ? 'bg-[hsl(var(--next))]' : 'bg-[hsl(38_92%_55%)]'}`} aria-hidden="true" /> : <MicOff className="w-4 h-4" />}
        <span className="truncate">{label}</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[620px]" data-listen-dialog>
          <div className="flex items-start gap-4">
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-[22px]">Listen with this computer</DialogTitle>
              <DialogDescription className="mt-1">
                Your voice goes to the booth, which finds the verses as you read them, with the same rule as always: on the screens by itself only when said outright or 99% sure.
              </DialogDescription>
            </div>
            <Switch className="mt-1 mr-8" checked={listen.on} onCheckedChange={(v) => void (v ? start() : stop())} aria-label="Listen with this computer" data-listen-switch />
          </div>
          {listen.problem && (
            <p className="m-0 rounded-xl bg-[hsl(var(--warning)/0.14)] px-4 py-3 text-sm" role="alert" data-field-problem>
              {listen.problem}
            </p>
          )}
          {listen.on && status?.listen?.problem && (
            <p className="m-0 rounded-xl bg-[hsl(var(--warning)/0.14)] px-4 py-3 text-sm" role="status" data-listen-problem>
              {status.listen.problem}
            </p>
          )}
          <b className="text-[13px] text-muted-foreground">Microphone</b>
          <div className="grid gap-2" role="radiogroup" aria-label="Microphone" data-listen-mics>
            {mics === null ? (
              <span className="text-sm text-muted-foreground">Looking for microphones…</span>
            ) : !mics.length ? (
              <span className="text-sm text-muted-foreground">No microphone is connected. Plug one in.</span>
            ) : (
              mics.map((m) => {
                const on = m.deviceId === chosen;
                return (
                  <button
                    key={m.deviceId}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => savePulpitMic({ deviceId: m.deviceId, name: m.label || null })}
                    className={`grid grid-cols-[auto_minmax(0,1fr)_auto] gap-3 items-center text-left min-h-[56px] px-4 py-2.5 rounded-xl bg-muted/50 ${on ? 'shadow-[inset_0_0_0_2px_hsl(var(--primary))]' : ''}`}
                    data-listen-mic={m.label}
                  >
                    <span className={`w-[18px] h-[18px] rounded-full ${on ? 'shadow-[inset_0_0_0_6px_hsl(var(--primary))]' : 'shadow-[inset_0_0_0_2px_hsl(var(--muted-foreground))]'}`} aria-hidden="true" />
                    <span className="min-w-0">
                      <b className="block text-[14.5px] truncate">{m.label || 'Microphone'}</b>
                      <span className="block text-[13px] text-muted-foreground">{hint(m.label)}</span>
                    </span>
                    {on && listen.on && listen.level > 3 && <span className="rounded-full bg-primary/15 text-primary px-2.5 py-0.5 text-[12.5px] font-bold">Hearing you</span>}
                  </button>
                );
              })
            )}
          </div>
          <b className="text-[13px] text-muted-foreground">How loud you are</b>
          <div className="h-3 rounded-full bg-muted overflow-hidden" role="meter" aria-label="How loud you are" aria-valuemin={0} aria-valuemax={100} aria-valuenow={listen.level} data-listen-level>
            <i className="block h-full rounded-full bg-[hsl(var(--next))] transition-[width] duration-100" style={{ width: `${Math.min(100, listen.level * 2)}%` }} />
          </div>
          <p className="m-0 text-[13px] text-muted-foreground">
            Say a few words: the bar should reach the middle. Keep this computer plugged in: listening uses power. Only the booth receives the sound; nothing is recorded or kept. In the booth, Settings → Listening chooses to hear this computer.
          </p>
          <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Mic className="w-4 h-4" />
            {!listen.on ? 'Off: the booth listens to the desk.' : !status?.connected ? 'Not connected: the booth isn’t hearing you.' : status.listen?.state === 'sending' ? 'The booth is receiving your voice.' : status.listen?.problem ?? 'Connecting…'}
          </span>
        </DialogContent>
      </Dialog>
    </>
  );
}
