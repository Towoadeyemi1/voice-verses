import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Keyboard } from 'lucide-react';
import { QrScanner } from './QrScanner';
import type { PairLink } from '@/lib/pairLink';
import { Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { desktop, type FoundBooth } from '@/lib/desktop';
import { CONNECT_BOOTH } from '@/hooks/use-booth';

/**
 * Connect to your church's booth, once (1.19.30, approved mock-up docs/design/sermon-preparation.html,
 * screen 1): the booths found on this network, the fingerprint to check against the booth's screen,
 * and the pairing code shown there. Opens from the connection chip, or by itself on My sermons.
 */
export function ConnectBooth() {
  const [open, setOpen] = useState(false);
  const [looking, setLooking] = useState(false);
  const [found, setFound] = useState<FoundBooth[] | null>(null);
  const [pick, setPick] = useState(0);
  const [code, setCode] = useState('');
  const [name, setName] = useState('Pastor’s laptop');
  // Read when the code is found, so typing the name doesn't restart the camera
  const nameRef = useRef(name);
  nameRef.current = name;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [address, setAddress] = useState('');
  const [addressProblem, setAddressProblem] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  /** Scanning the booth's QR code (1.19.32): the first way where this computer has a camera */
  const [hasCamera, setHasCamera] = useState(false);
  const [scan, setScan] = useState(false);
  const [scanned, setScanned] = useState<PairLink | null>(null);

  const look = async () => {
    if (!desktop?.booth) return;
    setLooking(true);
    setProblem(null);
    try {
      setFound(await desktop.booth.find());
      setPick(0);
    } finally {
      setLooking(false);
    }
  };
  // The network came back: look for the booth now (1.19.31)
  useEffect(() => {
    const wake = () => void desktop?.booth?.wake();
    window.addEventListener('online', wake);
    return () => window.removeEventListener('online', wake);
  }, []);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(CONNECT_BOOTH, show);
    return () => window.removeEventListener(CONNECT_BOOTH, show);
  }, []);
  useEffect(() => {
    if (!open) return;
    setScanned(null);
    void navigator.mediaDevices
      ?.enumerateDevices()
      .then((d) => {
        const cam = d.some((x) => x.kind === 'videoinput');
        setHasCamera(cam);
        setScan(cam);
      })
      .catch(() => setHasCamera(false));
  }, [open]);
  /** The booth's own code: its address, fingerprint and pairing code, so pair at once */
  const pairScanned = useCallback(
    async (link: PairLink) => {
      if (!desktop?.booth) return;
      setScanned(link);
      setBusy(true);
      setProblem(null);
      try {
        await desktop.booth.pair({ host: link.host, port: link.port, fingerprint: link.fingerprint, code: link.code, device: nameRef.current.trim() || 'Pastor’s laptop' });
        toast.success('Connected to the booth', { description: 'From now on this computer finds it by itself on the church Wi-Fi.' });
        setOpen(false);
      } catch (e) {
        setProblem((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
        setScanned(null);
      } finally {
        setBusy(false);
      }
    },
    [],
  );
  useEffect(() => {
    if (open && !found) void look();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /** Where the Wi-Fi doesn't let computers find each other: the address the booth shows */
  const lookAt = async () => {
    if (!desktop?.booth) return;
    setAddressProblem(null);
    setLooking(true);
    try {
      const b = await desktop.booth.lookAt(address);
      const list = [b, ...(found ?? []).filter((x) => x.fingerprint !== b.fingerprint)];
      setFound(list);
      setPick(0);
      setTyping(false);
    } catch (e) {
      setAddressProblem((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    } finally {
      setLooking(false);
    }
  };
  const typeAddress = (
    <div className="grid gap-1.5" data-connect-address>
      <label className="grid gap-1 text-[13px] font-semibold text-muted-foreground">
        The booth’s address (in the booth: Settings → Other apps and devices)
        <span className="flex gap-2">
          <input
            className="h-10 min-w-0 flex-1 rounded-xl bg-muted px-3 text-[15px] text-foreground"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && address.trim() && void lookAt()}
            placeholder="192.168.1.20:47101"
            aria-invalid={!!addressProblem}
            data-connect-address-input
          />
          <Button variant="secondary" disabled={!address.trim() || looking} onClick={() => void lookAt()} data-connect-address-go>
            Look there
          </Button>
        </span>
      </label>
      {addressProblem && (
        <p className="m-0 text-[13.5px] text-[#ff8a84]" role="alert" data-field-problem>
          {addressProblem}
        </p>
      )}
    </div>
  );

  const booth = found?.[pick];
  const connect = async () => {
    if (!booth || !desktop?.booth) return;
    setBusy(true);
    setProblem(null);
    try {
      await desktop.booth.pair({ host: booth.host, port: booth.port, fingerprint: booth.fingerprint, code, device: name.trim() || 'Pastor’s laptop' });
      toast.success('Connected to the booth', { description: 'From now on this computer finds it by itself on the church Wi-Fi.' });
      setOpen(false);
    } catch (e) {
      setProblem((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-[560px]" data-connect-booth>
        <DialogTitle className="text-[22px]">Connect to your church’s booth</DialogTitle>
        <DialogDescription>Once. After that this computer finds the booth by itself on the church Wi-Fi.</DialogDescription>
        {scan ? (
          <div className="grid gap-3" data-connect-scan>
            <span className="text-[15px] font-semibold">Scan the code on the booth’s screen</span>
            <span className="text-[13.5px] text-muted-foreground">In the booth: Settings → Other apps and devices → Show a pairing code.</span>
            {scanned ? (
              <p className="m-0 rounded-xl bg-muted/50 p-4 text-[15px] font-semibold" role="status" data-scan-found>
                Found Voice Verses at {scanned.host}. Connecting…
              </p>
            ) : (
              <QrScanner onFound={(l) => void pairScanned(l)} />
            )}
            <label className="grid gap-1 text-[13px] font-semibold text-muted-foreground">
              This computer’s name in the booth
              <input className="h-10 rounded-xl bg-muted px-3 text-[15px] text-foreground" value={name} onChange={(e) => setName(e.target.value)} data-connect-name />
            </label>
            {problem && (
              <p className="m-0 text-[13.5px] text-[#ff8a84]" role="alert" data-field-problem>
                {problem}
              </p>
            )}
            <Button variant="secondary" className="justify-self-start" onClick={() => (setScan(false), setProblem(null))} data-connect-type-code>
              <Keyboard className="w-4 h-4" /> Type the code instead
            </Button>
          </div>
        ) : (
          <>
            {hasCamera && (
              <Button variant="secondary" className="justify-self-start" onClick={() => (setScan(true), setProblem(null))} data-connect-scan-instead>
                <Camera className="w-4 h-4" /> Scan the booth’s code instead
              </Button>
            )}
            {looking ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                <Loader2 className="w-4 h-4 motion-safe:animate-spin" /> Looking on this Wi-Fi…
              </p>
            ) : !found?.length ? (
              <div className="rounded-xl bg-muted/50 p-4 grid gap-2" data-connect-none>
                <b>No booth found on this Wi-Fi</b>
                <span className="text-sm text-muted-foreground">In the booth, open Settings → Other apps and devices and switch it on. This computer must be on the same Wi-Fi.</span>
                <Button variant="secondary" className="justify-self-start" onClick={() => void look()}>
                  <RefreshCw className="w-4 h-4" /> Look again
                </Button>
                <span className="text-sm text-muted-foreground">Some church Wi-Fi keeps computers from finding each other. Then type the booth’s address:</span>
                {typeAddress}
              </div>
            ) : (
              <div className="grid gap-3">
                <div className="rounded-xl bg-muted/50 divide-y divide-border/60">
                  {found.map((b, i) => (
                    <label key={`${b.host}:${b.port}`} className="flex items-center gap-3 px-4 py-3 cursor-pointer" data-found-booth={b.label}>
                      <input type="radio" name="booth" checked={i === pick} onChange={() => setPick(i)} className="w-4 h-4" />
                      <span className="min-w-0 flex-1">
                        <b className="block text-[15px]">{b.label}</b>
                        <span className="block text-[13px] text-muted-foreground">Check this matches the booth’s screen (Settings → Other apps and devices)</span>
                      </span>
                      <span className="font-mono font-bold tracking-wider px-2 py-1 rounded-md bg-muted text-[15px]" data-found-fingerprint>
                        {b.short}
                      </span>
                    </label>
                  ))}
                </div>
                {typing ? (
                  typeAddress
                ) : (
                  <button
                    type="button"
                    className="justify-self-start min-h-[36px] text-[13.5px] font-semibold text-primary underline underline-offset-4"
                    onClick={() => setTyping(true)}
                    data-connect-type
                  >
                    Not in the list? Type its address
                  </button>
                )}
                <label className="grid gap-1 text-[13px] font-semibold text-muted-foreground">
                  The pairing code shown in the booth
                  <input
                    className="h-12 rounded-xl bg-muted px-4 text-[22px] font-bold tracking-[0.3em] text-foreground"
                    inputMode="numeric"
                    maxLength={7}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="000000"
                    data-connect-code
                    aria-invalid={!!problem}
                    aria-describedby={problem ? 'connect-problem' : undefined}
                  />
                </label>
                <label className="grid gap-1 text-[13px] font-semibold text-muted-foreground">
                  This computer’s name in the booth
                  <input className="h-10 rounded-xl bg-muted px-3 text-[15px] text-foreground" value={name} onChange={(e) => setName(e.target.value)} data-connect-name />
                </label>
                {problem && (
                  <p className="m-0 text-[13.5px] text-[#ff8a84]" id="connect-problem" role="alert" data-field-problem>
                    {problem}
                  </p>
                )}
                <div className="flex items-center gap-3 flex-wrap">
                  <Button onClick={() => void connect()} disabled={busy || code.replace(/\D/g, '').length !== 6} data-connect-go>
                    {busy ? 'Connecting…' : 'Connect'}
                  </Button>
                  <span className="text-[13px] text-muted-foreground">Encrypted, and only to this booth.</span>
                </div>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
