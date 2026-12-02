import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, GraduationCap, PenLine } from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { Button } from '@/components/ui/button';
import { Empty, Loading } from '@/components/states';
import { CONNECT_BOOTH, useBooth, type LiveNow } from '@/hooks/use-booth';
import { desktop } from '@/lib/desktop';
import { PRACTICE_CHANGED, practising, setPractice } from '@/lib/practice';
import { scriptureSlidesFor } from '@/lib/servicePackage';
import { plainVerseText } from '@/lib/verseText';
import { loadSermons, partsOf, SERMONS_CHANGED, type Sermon, type SermonBlock } from '@/lib/sermons/sermon';
import { slideId } from '@/lib/sermons/toService';
import type { BibleVerse } from '@/types/bible';

/** What Show asks the booth to put up: the sermon's own slide, or (if the booth hasn't got it) the same words */
type Showable = { key: string; label: string; text: string; slideId: string; fallback?: Record<string, string> };

function useVersesOf(reference: string): BibleVerse[] | null {
  const [verses, setVerses] = useState<BibleVerse[] | null>(null);
  useEffect(() => {
    let live = true;
    let n = 0;
    void scriptureSlidesFor(reference, () => `v${n++}`)
      .then((slides) => live && setVerses(slides.map((s) => s.verse)))
      .catch(() => live && setVerses([]));
    return () => {
      live = false;
    };
  }, [reference]);
  return verses;
}

const ago = (at: number, now: number) => (now - at < 60_000 ? 'just now' : `${Math.round((now - at) / 60_000)} min ago`);

/**
 * In the pulpit (1.19.30, approved mock-up docs/design/sermon-preparation.html, screens 4 and 5): the
 * sermon a part at a time in large type, Show beside each scripture, point and picture, and what the
 * screens show now. Show changes the screens only if the booth allows it; while the booth has paused
 * devices, a tap waits in Next for the booth. It says when it isn't connected, and never pretends.
 * In practice (Training, 1.19.31) Show changes only this computer's preview: nothing reaches the
 * booth, and it works with no booth at all (practising at home).
 */
const Pulpit = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { status, live: boothLive } = useBooth();
  const [practice, setPracticeOn] = useState(practising);
  const [practiceLive, setPracticeLive] = useState<LiveNow | null>(null);
  const live = practice ? practiceLive : boothLive;
  const connected = !!status?.connected;
  /** Show works: connected to the booth, or practising (nothing leaves this computer) */
  const canShow = connected || practice;
  useEffect(() => {
    const on = () => {
      setPracticeOn(practising());
      setPracticeLive(null);
    };
    window.addEventListener(PRACTICE_CHANGED, on);
    return () => window.removeEventListener(PRACTICE_CHANGED, on);
  }, []);
  // The screen stays on in the pulpit (a laptop that sleeps mid-sermon drops the booth)
  useEffect(() => {
    void desktop?.booth?.keepAwake(true);
    return () => void desktop?.booth?.keepAwake(false);
  }, []);
  const [sermons, setSermons] = useState<Sermon[] | null>(null);
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const [last, setLast] = useState<{ label: string; where: 'screens' | 'next'; at: number } | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState('');
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const load = () => void loadSermons().then(setSermons).catch(() => setSermons([]));
    load();
    window.addEventListener(SERMONS_CHANGED, load);
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      window.removeEventListener(SERMONS_CHANGED, load);
      clearInterval(t);
    };
  }, []);
  // Whether the booth has paused devices, as soon as it is connected
  useEffect(() => {
    if (connected) void desktop?.booth?.request('/me').then((r) => r.status === 200 && setPaused(!!r.json?.paused));
  }, [connected]);

  const sermon = sermons?.find((s) => s.id === id);
  const parts = useMemo(() => (sermon ? partsOf(sermon) : []), [sermon]);
  const part = parts[Math.min(at, parts.length - 1)];

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea')) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') setAt((n) => Math.min(n + 1, parts.length - 1));
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') setAt((n) => Math.max(n - 1, 0));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [parts.length]);

  const ask = async (path: string, body: Record<string, unknown>) => (await desktop?.booth?.request(path, { method: 'POST', body })) ?? { status: 0, json: null };

  /** Show: the sermon's slide (or its words), on the screens, or in Next while the booth has paused devices */
  const show = async (s: Showable) => {
    if (practice) {
      setPracticeLive({ kind: 'slide', reference: s.fallback?.reference, text: s.text || s.label, title: s.label });
      return setLast({ label: s.label, where: 'screens', at: Date.now() });
    }
    if (!connected) return;
    setBusy(s.key);
    setProblem('');
    try {
      const go = async (path: string) => {
        let r = await ask(path, { slideId: s.slideId });
        if (r.status === 404 && s.fallback) r = await ask(path, s.fallback);
        return r;
      };
      let r = await go('/live/show');
      if (r.status === 423) {
        setPaused(true);
        r = await go('/live/next');
        if (r.status === 200) return setLast({ label: s.label, where: 'next', at: Date.now() });
      } else if (r.status === 200) {
        setPaused(false);
        return setLast({ label: s.label, where: 'screens', at: Date.now() });
      }
      setProblem(r.status === 404 ? 'The booth doesn’t have this yet. It goes when the sermon is sent to its service.' : r.status === 0 ? 'The booth didn’t answer. Nothing changed on the screens.' : r.json?.error?.message ?? 'The booth didn’t take it. Nothing changed on the screens.');
    } finally {
      setBusy('');
    }
  };
  const clear = async () => {
    if (practice) return void (setPracticeLive({ kind: 'clear' }), setLast(null));
    const r = await ask('/live/clear', {});
    if (r.status === 423) setPaused(true);
    else if (r.status === 200) setLast(null);
    else setProblem('The booth didn’t answer. Nothing changed on the screens.');
  };

  if (!sermons)
    return (
      <AppShell title="In the pulpit">
        <Loading label="Loading your sermons" rows={3} />
      </AppShell>
    );
  if (id && !sermon)
    return (
      <AppShell title="In the pulpit">
        <Empty title="This sermon isn’t on this computer" text="It may have been removed. Your other sermons are in My sermons." actions={[{ label: 'My sermons', onClick: () => navigate('/sermons'), primary: true }]} />
      </AppShell>
    );
  if (!sermon) {
    // The next sermon (today's or the next one), else the latest written
    const today = new Date().toISOString().slice(0, 10);
    const next = [...sermons].filter((s) => s.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0] ?? [...sermons].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (next) return <Navigate to={`/pulpit/${next.id}`} replace />;
    return (
      <AppShell title="In the pulpit">
        <Empty title="No sermon to preach yet" text="Write one in My sermons, and it opens here with Show beside each scripture and point." actions={[{ label: 'My sermons', onClick: () => navigate('/sermons'), primary: true }]} />
      </AppShell>
    );
  }

  const offScreens = !live || live.kind === 'clear';
  return (
    <AppShell
      wide
      title={sermon.title}
      subtitle={parts.length > 1 ? `Part ${at + 1} of ${parts.length}. The arrow keys move between parts.` : undefined}
      actions={
        <>
          {sermons.length > 1 && (
            <select value={sermon.id} onChange={(e) => (setAt(0), navigate(`/pulpit/${e.target.value}`))} className="h-10 rounded-[10px] bg-muted px-3 text-sm font-semibold" aria-label="Sermon">
              {sermons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          )}
          {!practice && (
            <Button variant="secondary" onClick={() => setPractice(true, 'Practising your sermon')} title="Rehearse it: Show works here, and nothing reaches the booth" data-practise>
              <GraduationCap className="w-4 h-4" /> Practise
            </Button>
          )}
          <Button variant="secondary" onClick={() => navigate(`/sermons/${sermon.id}`)}>
            <PenLine className="w-4 h-4" /> Write
          </Button>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid content-start gap-4 min-w-0" data-pulpit-notes>
          {!practice && connected && paused && (
            <div className="rounded-2xl bg-[hsl(var(--warning)/0.14)] p-4" role="status" data-paused-banner>
              <b className="block text-[16px]">Your taps wait in Next for the booth</b>
              <span className="block text-sm text-muted-foreground">The booth has paused control from devices for now. Your notes are all here.</span>
            </div>
          )}
          {!practice && !connected && desktop?.booth && (
            <div className="rounded-2xl bg-muted/60 p-4 flex flex-wrap items-center gap-3" role="status" data-not-connected>
              <span className="min-w-0 flex-1">
                <b className="block text-[16px]">{!status?.paired ? 'Not connected to a booth yet' : status.reason === 'reconnecting' ? 'Reconnecting to the booth…' : 'Not connected to the booth right now'}</b>
                <span className="block text-sm text-muted-foreground">
                  {status?.paired && status.reason && status.reason !== 'reconnecting' ? `${status.problem} ` : ''}Your notes are all here. Show works again as soon as the booth answers.
                </span>
              </span>
              {(!status?.paired || status.reason === 'unpaired') && <Button onClick={() => window.dispatchEvent(new Event(CONNECT_BOOTH))}>Connect</Button>}
            </div>
          )}
          {problem && (
            <p className="m-0 rounded-xl bg-[hsl(var(--warning)/0.14)] px-4 py-3 text-sm font-semibold" role="alert" data-pulpit-problem>
              {problem}
            </p>
          )}
          {part ? (
            <>
              <h2 className="m-0 text-[30px] font-bold leading-tight" data-part-title>
                {part.title}
              </h2>
              {part.blocks.map((b) => (
                <PulpitBlock key={b.id} sermonId={sermon.id} block={b} connected={canShow} paused={paused && !practice} busy={busy} onShow={show} />
              ))}
              <div className="flex flex-wrap gap-2 pt-2">
                <Button variant="secondary" disabled={at === 0} onClick={() => setAt(at - 1)} data-part-back>
                  <ChevronLeft className="w-4 h-4" /> {at > 0 ? parts[at - 1].title : 'Back'}
                </Button>
                <Button disabled={at >= parts.length - 1} onClick={() => setAt(at + 1)} data-part-on>
                  {at < parts.length - 1 ? parts[at + 1].title : 'The end'} <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </>
          ) : (
            <Empty title="This sermon has nothing in it yet" text="Add its points and scriptures, and they show here." actions={[{ label: 'Write', onClick: () => navigate(`/sermons/${sermon.id}`), primary: true }]} />
          )}
        </div>

        <aside className="grid content-start gap-3 rounded-2xl bg-card shadow-[0_0_0_1px_hsl(var(--border))] p-4 self-start lg:sticky lg:top-24" data-pulpit-live>
          <span className="flex items-center gap-2 text-sm font-bold">
            <i className={`w-2.5 h-2.5 rounded-full ${offScreens || practice ? 'bg-muted-foreground' : 'bg-[hsl(var(--destructive))]'}`} aria-hidden="true" />
            {practice ? (offScreens ? 'Practice: nothing shown' : 'Practice: shown here only') : offScreens ? 'Nothing on the screens' : 'Live on the screens'}
          </span>
          <div className="min-h-[120px] rounded-xl bg-black text-white p-4 grid place-items-center text-center text-[17px] leading-snug" data-live-now>
            {!canShow ? (
              <span className="text-[15px] text-white/80">Shows here when connected to the booth.</span>
            ) : offScreens ? (
              <span className="text-[15px] text-white/80">{live?.kind === 'logo' ? 'The church logo' : 'Clear'}</span>
            ) : (
              <span>
                {live?.reference && <b className="block mb-1">{live.reference}</b>}
                <span className="line-clamp-4">{live?.text || live?.title || (live?.kind === 'logo' ? 'The church logo' : '')}</span>
              </span>
            )}
          </div>
          {last && (
            <span className="text-[13.5px] text-muted-foreground" data-last-tap>
              {practice ? `${last.label}: in practice, only this computer sees it` : last.where === 'screens' ? `${last.label}: put on from this computer · ${ago(last.at, now)}` : `${last.label}: waiting in Next for the booth · ${ago(last.at, now)}`}
            </span>
          )}
          {!practice && connected && paused && <span className="text-[13.5px] text-muted-foreground">Only the booth changes the screens now.</span>}
          {(practice || (connected && !paused)) && !offScreens && (
            <Button variant="ghost" onClick={() => void clear()} data-take-off>
              Take it off the screens
            </Button>
          )}
        </aside>
      </div>
    </AppShell>
  );
};

function ShowButton({ s, connected, paused, busy, onShow }: { s: Showable; connected: boolean; paused: boolean; busy: string; onShow: (s: Showable) => void }) {
  return (
    <Button
      onClick={() => onShow(s)}
      disabled={!connected || busy === s.key}
      variant={paused ? 'secondary' : 'default'}
      className="min-w-[132px] h-12 text-[16px] font-bold shrink-0"
      title={!connected ? 'Works once this computer is connected to the booth' : paused ? 'The booth has paused devices: this waits in Next for the booth' : 'Put this on the screens'}
      data-show={s.label}
    >
      {busy === s.key ? 'Sending…' : paused ? 'Ask the booth' : 'Show'}
    </Button>
  );
}

function PulpitBlock({ sermonId, block: b, ...rest }: { sermonId: string; block: SermonBlock; connected: boolean; paused: boolean; busy: string; onShow: (s: Showable) => void }) {
  if (b.kind === 'words') return b.text.trim() ? <p className="m-0 text-[22px] leading-relaxed whitespace-pre-wrap" data-pulpit-words>{b.text}</p> : null;
  if (b.kind === 'scripture') return b.reference.trim() ? <PulpitScripture sermonId={sermonId} block={b} {...rest} /> : null;
  if (b.kind === 'point') {
    if (!b.text.trim()) return null;
    const s: Showable = { key: b.id, label: b.text, text: b.text, slideId: slideId(sermonId, b.id), fallback: { text: b.text, title: b.text } };
    return (
      <Card label="Point slide" text={b.text}>
        <ShowButton s={s} {...rest} />
      </Card>
    );
  }
  if (!b.dataUrl) return null;
  const s: Showable = { key: b.id, label: b.name || 'Picture', text: '', slideId: slideId(sermonId, b.id) };
  return (
    <Card label={b.name || 'Picture'} picture={b.dataUrl}>
      <ShowButton s={s} {...rest} />
    </Card>
  );
}

function PulpitScripture({ sermonId, block, ...rest }: { sermonId: string; block: Extract<SermonBlock, { kind: 'scripture' }>; connected: boolean; paused: boolean; busy: string; onShow: (s: Showable) => void }) {
  const verses = useVersesOf(block.reference);
  if (!verses) return <Card label={block.reference} text="Looking it up…" />;
  if (!verses.length) return <Card label={block.reference} text="The Bible here doesn’t know this reference. Check it in Write." />;
  return (
    <>
      {verses.map((v, n) => {
        const ref = `${v.book} ${v.chapter}:${v.verse}`;
        const s: Showable = { key: `${block.id}-${n}`, label: ref, text: plainVerseText(v.text), slideId: slideId(sermonId, block.id, n), fallback: { reference: ref } };
        return (
          <Card key={ref} label={ref} text={plainVerseText(v.text)}>
            <ShowButton s={s} {...rest} />
          </Card>
        );
      })}
    </>
  );
}

function Card({ label, text, picture, children }: { label: string; text?: string; picture?: string; children?: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 items-center rounded-2xl bg-card shadow-[0_0_0_1px_hsl(var(--border))] p-4" data-pulpit-card={label}>
      <span className="min-w-0">
        <b className="block text-[15px] text-muted-foreground">{label}</b>
        {picture ? <img src={picture} alt={label} className="mt-2 max-h-40 rounded-lg object-contain bg-black" /> : <span className="block text-[20px] leading-snug">{text}</span>}
      </span>
      {children}
    </div>
  );
}

export default Pulpit;
