import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { clampTrim, clock } from '@/lib/afterService';

/**
 * The recording along its length (After the service, 1.19.35): how loud it is, the sermon between two
 * gold handles to drag (or move with the arrow keys: a second, ten with Shift), what is outside the
 * handles quieter, and where the player is. A click plays from there.
 */
export function Waveform({
  peaks,
  seconds,
  trim,
  onTrim,
  position,
  onSeek,
}: {
  peaks: number[];
  seconds: number;
  trim: { from: number; to: number };
  onTrim: (trim: { from: number; to: number }) => void;
  position: number | null;
  onSeek: (at: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef<'from' | 'to' | null>(null);

  // Drawn again when the trim, the size or the theme changes
  useEffect(() => {
    const draw = () => {
      const c = canvas.current;
      if (!c) return;
      const w = c.clientWidth;
      const h = c.clientHeight;
      const ratio = window.devicePixelRatio || 1;
      c.width = Math.round(w * ratio);
      c.height = Math.round(h * ratio);
      const g = c.getContext('2d');
      if (!g) return;
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.clearRect(0, 0, w, h);
      const style = getComputedStyle(c);
      const inside = `hsl(${style.getPropertyValue('--primary').trim()})`;
      const outside = `hsl(${style.getPropertyValue('--muted-foreground').trim()} / 0.45)`;
      const bars = Math.max(1, Math.floor(w / 3));
      for (let i = 0; i < bars; i++) {
        const at = ((i + 0.5) / bars) * seconds;
        const v = peaks.length ? peaks[Math.min(peaks.length - 1, Math.floor((i / bars) * peaks.length))] : 0;
        const bh = Math.max(2, Math.min(1, v * 1.15) * (h - 8));
        g.fillStyle = at >= trim.from && at <= trim.to ? inside : outside;
        g.fillRect(i * 3, (h - bh) / 2, 2, bh);
      }
    };
    draw();
    const observer = new ResizeObserver(draw);
    if (canvas.current) observer.observe(canvas.current);
    return () => observer.disconnect();
  }, [peaks, seconds, trim.from, trim.to]);

  const timeAt = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    return Math.max(0, Math.min(seconds, ((clientX - r.left) / r.width) * seconds));
  };
  const move = (which: 'from' | 'to', at: number) => onTrim({ ...clampTrim(which === 'from' ? at : trim.from, which === 'to' ? at : trim.to, seconds) });

  const down = (which: 'from' | 'to') => (e: PointerEvent) => {
    e.stopPropagation();
    dragging.current = which;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const drag = (e: PointerEvent) => {
    if (dragging.current) move(dragging.current, timeAt(e.clientX));
  };
  const up = () => {
    dragging.current = null;
  };
  const key = (which: 'from' | 'to') => (e: KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      move(which, trim[which] + (e.key === 'ArrowLeft' ? -step : step));
    }
  };
  const pct = (at: number) => `${(at / Math.max(1, seconds)) * 100}%`;

  const handle = (which: 'from' | 'to') => (
    <button
      key={which}
      type="button"
      role="slider"
      aria-label={which === 'from' ? 'Where the sermon starts' : 'Where the sermon ends'}
      aria-valuemin={0}
      aria-valuemax={Math.round(seconds)}
      aria-valuenow={Math.round(trim[which])}
      aria-valuetext={clock(trim[which])}
      title={`${which === 'from' ? 'Starts' : 'Ends'} at ${clock(trim[which])}. Drag, or use the arrow keys`}
      onPointerDown={down(which)}
      onPointerMove={drag}
      onPointerUp={up}
      onKeyDown={key(which)}
      onClick={(e) => e.stopPropagation()}
      className="absolute -top-1.5 -bottom-1.5 w-9 -ml-[18px] grid place-items-center cursor-ew-resize touch-none focus-visible:outline-none group"
      style={{ left: pct(trim[which]) }}
      data-trim={which}
    >
      <i className="block h-full w-[4px] rounded-full bg-primary shadow-[0_0_0_2px_hsl(var(--background))] group-focus-visible:w-[6px]" />
    </button>
  );

  return (
    <div
      ref={box}
      className="relative h-24 rounded-xl bg-muted/40 cursor-pointer select-none"
      onClick={(e) => onSeek(timeAt(e.clientX))}
      onPointerMove={drag}
      onPointerUp={up}
      data-waveform
    >
      <canvas ref={canvas} className="absolute inset-0 w-full h-full" aria-hidden="true" />
      {position !== null && <i className="absolute top-0 bottom-0 w-[2px] bg-foreground pointer-events-none" style={{ left: pct(position) }} data-playhead />}
      {handle('from')}
      {handle('to')}
    </div>
  );
}
