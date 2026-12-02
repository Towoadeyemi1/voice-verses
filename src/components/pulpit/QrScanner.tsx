import { useEffect, useRef, useState } from 'react';
import { desktop } from '@/lib/desktop';
import { parsePairLink, type PairLink } from '@/lib/pairLink';

/** What went wrong opening the camera, in words */
function cameraProblem(e: unknown): string {
  const name = e instanceof DOMException || e instanceof Error ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'The computer isn’t letting Voice Verses use the camera. Allow it in its privacy settings (on a Mac: System Settings → Privacy & Security → Camera), or type the code instead.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'This computer has no camera. Type the code instead.';
  if (name === 'NotReadableError') return 'Another app is using the camera. Close it, or type the code instead.';
  return 'The camera didn’t start. Type the code instead.';
}

type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * Reads the booth's QR code with this computer's camera (1.19.32, approved mock-up
 * docs/design/pulpit-connection.html, screen 2). Uses the system's own barcode reader where there is
 * one, else jsQR; only a Voice Verses booth's code counts.
 */
export function QrScanner({ onFound }: { onFound: (link: PairLink) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [seen, setSeen] = useState(false);
  const found = useRef(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    const canvas = document.createElement('canvas');
    const start = async () => {
      try {
        await desktop?.camera?.ask();
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        const v = video.current!;
        v.srcObject = stream;
        await v.play().catch(() => {});
        const Native = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
        const native = Native ? new Native({ formats: ['qr_code'] }) : null;
        const jsQR = native ? null : (await import('jsqr')).default;
        const look = async () => {
          if (stopped || found.current) return;
          if (v.videoWidth) {
            let texts: string[] = [];
            if (native) texts = (await native.detect(v).catch(() => [])).map((c) => c.rawValue);
            else if (jsQR) {
              const w = Math.min(v.videoWidth, 960);
              const h = Math.round((v.videoHeight / v.videoWidth) * w);
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
              ctx.drawImage(v, 0, 0, w, h);
              const r = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
              if (r) texts = [r.data];
            }
            for (const t of texts) {
              const link = parsePairLink(t);
              if (link) {
                found.current = true;
                return onFound(link);
              }
              setSeen(true);
            }
          }
          timer = window.setTimeout(() => void look(), 200);
        };
        void look();
      } catch (e) {
        setProblem(cameraProblem(e));
      }
    };
    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onFound]);

  if (problem)
    return (
      <p className="m-0 rounded-xl bg-muted/50 p-4 text-sm" role="alert" data-field-problem>
        {problem}
      </p>
    );
  return (
    <div className="grid gap-2" data-qr-scanner>
      <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-black">
        <video ref={video} muted playsInline className="absolute inset-0 w-full h-full object-cover" />
        <span aria-hidden="true" className="absolute left-1/2 top-1/2 w-[46%] aspect-square -translate-x-1/2 -translate-y-1/2 rounded-[22px] shadow-[0_0_0_9999px_rgba(0,0,0,.45)] outline outline-[3px] outline-offset-4 outline-primary" />
      </div>
      <p className="m-0 text-sm text-muted-foreground" role="status">
        {seen ? 'That code isn’t a Voice Verses booth’s. In the booth: Settings → Other apps and devices → Show a pairing code.' : 'Hold the QR code on the booth’s screen in front of the camera.'}
      </p>
    </div>
  );
}
