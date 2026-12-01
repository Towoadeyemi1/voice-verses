import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, BookOpen, Image as ImageIcon, ListTree, MessageSquareText, Presentation, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Loading, Problem } from '@/components/states';
import { CONNECT_BOOTH, useBooth } from '@/hooks/use-booth';
import { BibleParser } from '@/lib/bibleParser';
import { desktop } from '@/lib/desktop';
import { practising } from '@/lib/practice';
import { crossReferences, loadCrossReferences } from '@/lib/crossReferences';
import { scriptureSlidesFor } from '@/lib/servicePackage';
import { plainVerseText } from '@/lib/verseText';
import { deleteSermon, loadSermons, newBlockId, saveSermon, type Sermon, type SermonBlock } from '@/lib/sermons/sermon';
import { boothServices, needsSending, sendToBooth, sentWords } from '@/lib/sermons/send';
import { packageOf } from '@/lib/sermons/toService';
import type { BibleVerse } from '@/types/bible';

const KINDS: { kind: SermonBlock['kind']; label: string; icon: typeof BookOpen }[] = [
  { kind: 'point', label: 'Point', icon: ListTree },
  { kind: 'words', label: 'Words to say', icon: MessageSquareText },
  { kind: 'scripture', label: 'Scripture', icon: BookOpen },
  { kind: 'picture', label: 'Picture', icon: ImageIcon },
];
const PICTURE_LIMIT = 6 * 1024 * 1024;

const blank = (kind: SermonBlock['kind']): SermonBlock =>
  kind === 'point' ? { id: newBlockId(), kind, text: '' } : kind === 'words' ? { id: newBlockId(), kind, text: '' } : kind === 'scripture' ? { id: newBlockId(), kind, reference: '' } : { id: newBlockId(), kind, name: '', dataUrl: '' };

/** The verses a written reference means, in the Bible chosen here (none while it isn't one) */
function useVerses(reference: string): BibleVerse[] | null {
  const [verses, setVerses] = useState<BibleVerse[] | null>(null);
  useEffect(() => {
    if (!reference.trim()) return setVerses(null);
    let live = true;
    const t = setTimeout(() => {
      let n = 0;
      void scriptureSlidesFor(reference, () => `p${n++}`)
        .then((slides) => live && setVerses(slides.map((s) => s.verse)))
        .catch(() => live && setVerses([]));
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [reference]);
  return verses;
}

const refOf = (v: { book: string; chapter: number; verse: number }) => `${v.book} ${v.chapter}:${v.verse}`;

function ScripturePreview({ reference }: { reference: string }) {
  const verses = useVerses(reference);
  if (!reference.trim()) return <p className="m-0 text-[13px] text-muted-foreground">Type a reference, like John 3:16 or Romans 8:28-30.</p>;
  if (verses === null) return <p className="m-0 text-[13px] text-muted-foreground">Looking it up…</p>;
  if (!verses.length)
    return (
      <p className="m-0 text-[13px] text-[hsl(38_92%_60%)]" data-field-problem>
        This isn’t a reference the Bible here knows. Check the book, chapter and verse.
      </p>
    );
  return (
    <div className="grid gap-1" data-verse-preview>
      <span className="text-[13px] font-bold text-muted-foreground">
        {verses.length === 1 ? refOf(verses[0]) : `${refOf(verses[0])}–${verses[verses.length - 1].verse}`} · {BibleParser.getVersionLabel()} · {verses.length} slide{verses.length === 1 ? '' : 's'}
      </span>
      <p className="m-0 text-[15px] leading-relaxed">
        {verses.slice(0, 3).map((v) => plainVerseText(v.text)).join(' ')}
        {verses.length > 3 ? ' …' : ''}
      </p>
    </div>
  );
}

/** Verses that go with the one being written about (OpenBible.info cross references, on this computer) */
function GoesWith({ reference, onAdd }: { reference: string; onAdd: (reference: string) => void }) {
  const verses = useVerses(reference);
  const [list, setList] = useState<{ ref: string; text: string }[] | null>(null);
  useEffect(() => {
    const first = verses?.[0];
    if (!first) return setList(null);
    let live = true;
    void loadCrossReferences().then(async () => {
      const refs = crossReferences(first).slice(0, 6);
      const out: { ref: string; text: string }[] = [];
      for (const r of refs) {
        const v = await BibleParser.getVerse(r.book, r.chapter, r.verse).catch(() => null);
        if (v) out.push({ ref: refOf(r), text: plainVerseText(v.text) });
      }
      if (live) setList(out);
    });
    return () => {
      live = false;
    };
  }, [verses]);
  if (!reference.trim()) return <p className="m-0 text-sm text-muted-foreground">Choose a scripture in your sermon, and verses that go with it show here.</p>;
  if (!list) return <Loading label="Finding verses that go with it" rows={3} icon={false} />;
  if (!list.length) return <p className="m-0 text-sm text-muted-foreground">No verses are linked to {reference} here.</p>;
  return (
    <div className="grid gap-2" data-goes-with>
      <span className="text-[13px] font-bold text-muted-foreground">Go with {reference}</span>
      {list.map((s) => (
        <div key={s.ref} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-start rounded-xl bg-muted/50 p-3">
          <span className="min-w-0">
            <b className="block text-sm">{s.ref}</b>
            <span className="block text-[13px] text-muted-foreground line-clamp-2">{s.text}</span>
          </span>
          <Button size="sm" variant="secondary" onClick={() => onAdd(s.ref)} data-add-verse={s.ref}>
            Add
          </Button>
        </div>
      ))}
    </div>
  );
}

/**
 * Writing a sermon (1.19.30, approved mock-up docs/design/sermon-preparation.html, screen 3): its day
 * and service, its points, words, scriptures and pictures in order, the points as an outline, and help
 * beside it. Saved as it is typed, and sent to the booth as it changes while connected.
 */
const SermonEditor = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { status } = useBooth();
  const connected = !!status?.connected;
  const [sermon, setSermon] = useState<Sermon | null | undefined>(undefined);
  const [saved, setSaved] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<'verses' | 'slides' | 'ideas'>('verses');
  const [services, setServices] = useState<{ id: string; name: string; time: string }[] | null>(null);
  const [sendProblem, setSendProblem] = useState('');
  const [failed, setFailed] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [pictureProblem, setPictureProblem] = useState('');

  useEffect(() => {
    void loadSermons()
      .then((l) => setSermon(l.find((s) => s.id === id) ?? null))
      .catch(() => setSermon(null));
  }, [id]);

  // Saved as it is typed (half a second after the last change), then sent if the booth is there
  useEffect(() => {
    if (!sermon || saved) return;
    const t = setTimeout(() => {
      void saveSermon(sermon).then(() => setSaved(true));
    }, 500);
    return () => clearTimeout(t);
  }, [sermon, saved]);

  const send = async (s: Sermon) => {
    const r = await sendToBooth(s);
    if (!r.ok) {
      // Not again until it changes or the booth connects again: no retrying every two seconds
      setFailed(true);
      return setSendProblem(r.message ?? 'The booth didn’t take it.');
    }
    setSendProblem(r.missing?.length ? `The booth couldn’t find ${r.missing.join(', ')} in its Bible.` : '');
    const fresh = (await loadSermons()).find((x) => x.id === s.id);
    if (fresh) setSermon((cur) => (cur ? { ...cur, sentAt: fresh.sentAt, sentSig: fresh.sentSig } : cur));
  };
  // Sent two seconds after it settles, while connected
  useEffect(() => {
    if (!sermon || !saved || !connected || failed || practising() || !needsSending(sermon)) return;
    const t = setTimeout(() => void send(sermon), 2000);
    return () => clearTimeout(t);
  }, [sermon, saved, connected, failed]);
  useEffect(() => {
    if (connected) setFailed(false);
  }, [connected]);

  // The booth's services that day
  useEffect(() => {
    if (!sermon?.date || !connected) return setServices(null);
    let live = true;
    void boothServices(sermon.date).then((l) => live && setServices(l));
    return () => {
      live = false;
    };
  }, [sermon?.date, connected]);

  const change = (fn: (s: Sermon) => Sermon) => {
    setSermon((cur) => (cur ? fn(cur) : cur));
    setSaved(false);
    setFailed(false);
  };
  const setBlock = (bid: string, patch: Partial<SermonBlock>) => change((s) => ({ ...s, blocks: s.blocks.map((b) => (b.id === bid ? ({ ...b, ...patch } as SermonBlock) : b)) }));
  const insert = (block: SermonBlock, after = selected) =>
    change((s) => {
      const at = after ? s.blocks.findIndex((b) => b.id === after) : -1;
      const blocks = [...s.blocks];
      blocks.splice(at < 0 ? blocks.length : at + 1, 0, block);
      return { ...s, blocks };
    });
  const add = (kind: SermonBlock['kind']) => {
    const b = blank(kind);
    insert(b);
    setSelected(b.id);
    setTimeout(() => document.querySelector<HTMLElement>(`[data-block-id="${b.id}"] textarea, [data-block-id="${b.id}"] input`)?.focus(), 50);
  };
  const move = (bid: string, by: number) =>
    change((s) => {
      const i = s.blocks.findIndex((b) => b.id === bid);
      const j = i + by;
      if (i < 0 || j < 0 || j >= s.blocks.length) return s;
      const blocks = [...s.blocks];
      [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
      return { ...s, blocks };
    });
  const remove = (bid: string) => change((s) => ({ ...s, blocks: s.blocks.filter((b) => b.id !== bid) }));
  const toggleService = (svc: { id: string; name: string; time: string }) =>
    change((s) => ({ ...s, services: s.services.some((x) => x.id === svc.id) ? s.services.filter((x) => x.id !== svc.id) : [...s.services, svc] }));

  const readPicture = (bid: string, file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return setPictureProblem('Choose a picture: a JPEG, PNG or similar.');
    if (file.size > PICTURE_LIMIT) return setPictureProblem('That picture is larger than 6 MB. Make it smaller first.');
    setPictureProblem('');
    const r = new FileReader();
    r.onload = () => setBlock(bid, { name: file.name.replace(/\.[^.]+$/, ''), dataUrl: String(r.result) });
    r.readAsDataURL(file);
  };

  const pkg = useMemo(() => (sermon ? packageOf(sermon) : null), [sermon]);
  const chosen = sermon?.blocks.find((b) => b.id === selected);
  const helpReference = chosen?.kind === 'scripture' ? chosen.reference : (sermon?.blocks.find((b) => b.kind === 'scripture') as { reference?: string } | undefined)?.reference ?? '';

  if (sermon === undefined)
    return (
      <AppShell title="Your sermon">
        <Loading label="Loading your sermon" rows={4} />
      </AppShell>
    );
  if (!sermon)
    return (
      <AppShell title="Your sermon">
        <Problem title="This sermon isn’t on this computer" text="It may have been removed. Your other sermons are in My sermons." action={{ label: 'My sermons', onClick: () => navigate('/sermons') }} />
      </AppShell>
    );

  const points = sermon.blocks.filter((b) => b.kind === 'point') as Extract<SermonBlock, { kind: 'point' }>[];

  return (
    <AppShell
      wide
      title={
        <input
          value={sermon.title}
          onChange={(e) => change((s) => ({ ...s, title: e.target.value }))}
          aria-label="Sermon title"
          className="bg-transparent outline-none rounded-lg focus-visible:ring-2 focus-visible:ring-ring w-full max-w-[22ch]"
          data-sermon-title
        />
      }
      subtitle="Its scriptures, points and pictures go to its service in the booth. Nothing changes on the screens until it’s shown."
      actions={
        <>
          {confirmRemove ? (
            <>
              <span className="text-sm text-muted-foreground">Remove “{sermon.title}” from this computer?</span>
              <Button variant="destructive" onClick={() => void deleteSermon(sermon.id).then(() => navigate('/sermons'))}>
                Remove
              </Button>
              <Button variant="ghost" onClick={() => setConfirmRemove(false)}>
                Keep it
              </Button>
            </>
          ) : (
            <Button variant="ghost" onClick={() => setConfirmRemove(true)}>
              <Trash2 className="w-4 h-4" /> Remove
            </Button>
          )}
          <Button onClick={() => navigate(`/pulpit/${sermon.id}`)} data-open-pulpit>
            <Presentation className="w-4 h-4" /> In the pulpit
          </Button>
        </>
      }
    >
      {/* Its day and service */}
      <div className="mb-5 flex flex-wrap items-center gap-3" data-sermon-for>
        <label className="flex items-center gap-2 text-sm font-semibold">
          Day
          <Input type="date" value={sermon.date} onChange={(e) => change((s) => ({ ...s, date: e.target.value, services: [] }))} className="w-[170px] h-10" data-sermon-date />
        </label>
        <span className="text-sm font-semibold">For</span>
        {!desktop?.booth ? (
          <span className="text-sm text-muted-foreground">Choosing its service needs the desktop app.</span>
        ) : !connected ? (
          <>
            {sermon.services.map((x) => (
              <span key={x.id} className="rounded-full bg-primary/15 text-primary px-3 py-1.5 text-sm font-bold">
                {x.name}
                {x.time ? ` · ${x.time}` : ''}
              </span>
            ))}
            <Button variant="secondary" onClick={() => window.dispatchEvent(new Event(CONNECT_BOOTH))}>
              {status?.paired ? 'Looking for the booth…' : 'Connect to the booth to choose its service'}
            </Button>
          </>
        ) : !services ? (
          <span className="text-sm text-muted-foreground">Asking the booth for its services…</span>
        ) : !services.length ? (
          <span className="text-sm text-muted-foreground">The booth has no service that day yet. Ask the booth to plan it, or choose another day.</span>
        ) : (
          services.map((x) => {
            const on = sermon.services.some((s) => s.id === x.id);
            return (
              <button
                key={x.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleService(x)}
                className={`min-h-[36px] rounded-full px-3.5 text-sm font-bold ${on ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground hover:bg-muted/70'}`}
                data-service-choice={x.name}
              >
                {on ? '✓ ' : ''}
                {x.name}
                {x.time ? ` · ${x.time}` : ''}
              </button>
            );
          })
        )}
      </div>

      <div className="grid gap-5 xl:grid-cols-[200px_minmax(0,1fr)_340px] lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* The points, as an outline */}
        <nav className="hidden xl:grid content-start gap-1" aria-label="Points" data-outline>
          <b className="text-[13px] text-muted-foreground mb-1">Points</b>
          {points.length ? (
            points.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSelected(p.id);
                  document.querySelector(`[data-block-id="${p.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
                }}
                aria-current={selected === p.id ? 'true' : undefined}
                className={`text-left rounded-lg px-2.5 py-2 text-sm ${selected === p.id ? 'bg-muted font-bold' : 'text-muted-foreground hover:bg-muted/60'}`}
              >
                {p.text || 'A point with no words yet'}
              </button>
            ))
          ) : (
            <span className="text-sm text-muted-foreground">Add a point and it shows here.</span>
          )}
        </nav>

        {/* The sermon */}
        <div className="grid content-start gap-3 min-w-0" data-blocks>
          {sermon.blocks.map((b, i) => {
            const kind = KINDS.find((k) => k.kind === b.kind)!;
            const Icon = kind.icon;
            return (
              <div
                key={b.id}
                data-block-id={b.id}
                data-block={b.kind}
                onFocus={() => setSelected(b.id)}
                onClick={() => setSelected(b.id)}
                className={`rounded-2xl bg-card p-4 grid gap-2 ${selected === b.id ? 'shadow-[0_0_0_2px_hsl(var(--ring))]' : 'shadow-[0_0_0_1px_hsl(var(--border))]'}`}
              >
                <div className="flex items-center gap-2">
                  <Icon className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
                  <span className="text-[13px] font-bold text-muted-foreground">{kind.label}</span>
                  <span className="ml-auto flex gap-1">
                    <Button size="icon" variant="ghost" className="h-9 w-9" disabled={i === 0} onClick={() => move(b.id, -1)} aria-label="Move up">
                      <ArrowUp className="w-4 h-4" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-9 w-9" disabled={i === sermon.blocks.length - 1} onClick={() => move(b.id, 1)} aria-label="Move down">
                      <ArrowDown className="w-4 h-4" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => remove(b.id)} aria-label={`Remove this ${kind.label.toLowerCase()}`}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </span>
                </div>
                {b.kind === 'point' && <Input value={b.text} onChange={(e) => setBlock(b.id, { text: e.target.value })} placeholder="The point, as the screens show it" className="h-11 text-[17px] font-bold" data-point-text />}
                {b.kind === 'words' && <Textarea value={b.text} onChange={(e) => setBlock(b.id, { text: e.target.value })} placeholder="What you’ll say here. Only you and the stage monitor see it." rows={3} className="text-[15px]" data-words-text />}
                {b.kind === 'scripture' && (
                  <>
                    <Input value={b.reference} onChange={(e) => setBlock(b.id, { reference: e.target.value })} placeholder="John 3:16" className="h-11 text-[16px] font-bold max-w-[320px]" data-scripture-ref />
                    <ScripturePreview reference={b.reference} />
                  </>
                )}
                {b.kind === 'picture' && (
                  <div className="flex flex-wrap items-center gap-3">
                    {b.dataUrl ? <img src={b.dataUrl} alt={b.name} className="h-24 rounded-lg object-contain bg-black" /> : <span className="text-sm text-muted-foreground">No picture chosen yet.</span>}
                    <label className="min-h-[36px] inline-flex items-center rounded-[10px] bg-muted px-4 text-sm font-semibold cursor-pointer hover:bg-muted/70">
                      {b.dataUrl ? 'Choose another' : 'Choose a picture'}
                      <input type="file" accept="image/*" className="sr-only" onChange={(e) => readPicture(b.id, e.target.files?.[0])} data-picture-file />
                    </label>
                    {pictureProblem && selected === b.id && (
                      <span className="text-[13px] text-[hsl(38_92%_60%)]" data-field-problem>
                        {pictureProblem}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2" data-add-blocks>
            {KINDS.map((k) => {
              const Icon = k.icon;
              return (
                <Button key={k.kind} variant="secondary" onClick={() => add(k.kind)} data-add-block={k.kind}>
                  <Icon className="w-4 h-4" /> Add {k.label.toLowerCase()}
                </Button>
              );
            })}
          </div>
          <p className="m-0 mt-2 text-[13.5px] text-muted-foreground flex flex-wrap gap-x-2" data-sermon-foot>
            <span>{saved ? '✓ Saved on this computer' : 'Saving…'}</span>
            <span aria-hidden="true">·</span>
            <span data-sent>{failed ? 'Not sent to the booth yet' : sentWords(sermon, connected)}</span>
            {sendProblem && <span className="basis-full text-[hsl(38_92%_60%)]">{sendProblem}</span>}
          </p>
        </div>

        {/* Help beside it */}
        <aside className="rounded-2xl bg-card shadow-[0_0_0_1px_hsl(var(--border))] p-4 grid content-start gap-3 self-start" data-sermon-help>
          <div className="flex p-1 rounded-full bg-muted/70" role="tablist">
            {(['verses', 'slides', 'ideas'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`flex-1 h-9 rounded-full text-sm font-semibold ${tab === t ? 'bg-card shadow-sm' : 'text-muted-foreground'}`}
              >
                {t === 'verses' ? 'Verses' : t === 'slides' ? 'Slides' : 'Ideas'}
              </button>
            ))}
          </div>
          {tab === 'verses' && (
            <>
              <GoesWith
                reference={helpReference}
                onAdd={(reference) => {
                  const b: SermonBlock = { id: newBlockId(), kind: 'scripture', reference };
                  insert(b, chosen?.kind === 'scripture' ? chosen.id : selected);
                  setSelected(b.id);
                }}
              />
              <p className="m-0 text-[13px] text-muted-foreground">Cross references from OpenBible.info, on this computer.</p>
            </>
          )}
          {tab === 'slides' && (
            <div className="grid gap-1.5" data-booth-gets>
              <span className="text-[13px] font-bold text-muted-foreground">What the booth gets</span>
              {pkg?.items.length ? (
                pkg.items.map((it) => (
                  <div key={it.id} className="rounded-xl bg-muted/50 px-3 py-2">
                    <b className="block text-sm">{it.kind === 'point' ? it.text : it.kind === 'scripture' ? it.reference : it.name || 'Picture'}</b>
                    <span className="block text-[13px] text-muted-foreground">
                      {it.kind === 'point' ? 'A slide of the point' : it.kind === 'scripture' ? 'Its verses, a slide each; listening expects them' : 'A picture slide'}
                      {it.notes ? ' · with your words on the stage monitor' : ''}
                    </span>
                  </div>
                ))
              ) : (
                <p className="m-0 text-sm text-muted-foreground">Nothing yet. Points, scriptures and pictures become slides; your words go on the stage monitor.</p>
              )}
            </div>
          )}
          {tab === 'ideas' && (
            <p className="m-0 text-sm text-muted-foreground">
              Ideas from AI (an outline, an illustration, slides from your points) come in a later version, only if your church switches them on. Everything else works without it.
            </p>
          )}
        </aside>
      </div>
    </AppShell>
  );
};

export default SermonEditor;
