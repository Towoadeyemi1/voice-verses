import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { BookOpenText, FileText, Mic, Pause, Play, Podcast, Trash2 } from 'lucide-react';
import { AppShell, Section } from '@/components/shell/AppShell';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Empty, Loading, Problem } from '@/components/states';
import { Waveform } from '@/components/after-service/Waveform';
import { WriteWithAi } from '@/components/after-service/WriteWithAi';
import { SendEpisode } from '@/components/after-service/SendEpisode';
import { PublishWeek } from '@/components/after-service/PublishWeek';
import { devotionalText, questionsText, type SermonSource } from '@/ai/sermonWriter';
import { desktop, type RecordingMeta } from '@/lib/desktop';
import { loadFeatures } from '@/lib/features';
import {
  chapters as makeChapters,
  clock,
  episodeDescription,
  episodeTitle,
  fileName,
  findSermon,
  howLong,
  notesText,
  sermonNotes,
  transcript,
  within,
  type Review,
  type StoredSession,
  type TranscriptFormat,
} from '@/lib/afterService';

const KEEP_DAYS = 30;
/** "2026-12-06 Sunday Celebration - Hope that holds", or "2026-12-06 Sunday Celebration, Sunday 6 December" when the title already names the service */
const episodeFileName = (named: { service: string; startedAt: string }, title: string) => {
  const t = title.trim() || 'Sermon';
  const full = fileName(named, t, 'mp3').replace(/\.mp3$/, '');
  return named.service && t.includes(named.service) ? `${full.slice(0, 10)} ${t}` : full;
};
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const daysLeft = (iso: string) => Math.max(0, KEEP_DAYS - Math.floor((Date.now() - Date.parse(iso)) / 86_400_000));

/**
 * After the service (1.19.35; part B of the approved mock-up, screen 1 "Booth: ready"): each sermon
 * kept while Voice Verses listened (part A, D47), trimmed to the sermon by itself, played back, and
 * made into the podcast episode (its sound, title, description, chapters), the sermon's notes and its
 * transcript, each saved as a file where the church chooses. Nothing leaves this computer from here.
 */
const AfterService = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [list, setList] = useState<RecordingMeta[] | null>(null);
  const [problem, setProblem] = useState('');
  const rec = desktop?.recordings;

  const load = useCallback(() => {
    if (!rec) return;
    rec
      .list()
      .then((l) => {
        setList(l);
        setProblem('');
      })
      .catch((e) => setProblem(e instanceof Error ? e.message : String(e)));
  }, [rec]);
  useEffect(load, [load]);

  const id = params.get('id') ?? list?.[0]?.id ?? null;
  const chosen = list?.find((m) => m.id === id) ?? null;

  const subtitle = 'The sermon as Voice Verses heard it, kept on this computer. Nothing leaves it until you save a copy.';
  if (!rec)
    return (
      <AppShell title="After the service" subtitle={subtitle} part="after">
        <Section>
          <Empty icon={Mic} title="After the service is in the desktop app" text="The desktop app keeps the sermon while it listens, for the podcast, the notes and the transcript." />
        </Section>
      </AppShell>
    );

  return (
    <AppShell title="After the service" subtitle={subtitle} wide part="after">
      {problem ? (
        <Section>
          <Problem title="The recordings couldn’t be read" text={`${problem}. Nothing was changed.`} action={{ label: 'Try again', onClick: load }} />
        </Section>
      ) : !list ? (
        <Section>
          <Loading label="Finding the recordings" />
        </Section>
      ) : !list.length ? (
        <Section>
          <Empty
            icon={Mic}
            title="No sermon kept yet"
            text={
              loadFeatures().recordSermon
                ? 'When Voice Verses listens on Sunday, the sermon is kept here for the podcast, the notes and the transcript.'
                : 'Keeping the sermon is off. Turn it on, and the next time Voice Verses listens the sermon is kept here.'
            }
            actions={loadFeatures().recordSermon ? [] : [{ label: 'Turn it on in Settings', onClick: () => navigate('/settings?pane=features'), primary: true }]}
          />
        </Section>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)] items-start">
          <nav aria-label="Recordings" className="grid gap-2" data-recordings>
            {list.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setParams({ id: m.id })}
                aria-current={m.id === chosen?.id ? 'true' : undefined}
                className={`text-left rounded-2xl px-4 py-3 grid gap-0.5 transition ${m.id === chosen?.id ? 'bg-card shadow-[0_0_0_2px_hsl(var(--primary))]' : 'bg-muted/50 hover:bg-muted'}`}
                data-recording={m.id}
              >
                <span className="text-[13px] font-semibold text-muted-foreground">
                  {day(m.startedAt)} · {time(m.startedAt)}
                </span>
                <b className="text-[15px] leading-snug line-clamp-2">{m.service || 'Not part of a service'}</b>
                <span className="text-[13px] text-muted-foreground">
                  {m.recording ? '● Recording now' : `${howLong(m.seconds)} · ${m.keep ? 'Kept' : `Kept ${daysLeft(m.startedAt)} more day${daysLeft(m.startedAt) === 1 ? '' : 's'}`}`}
                </span>
              </button>
            ))}
          </nav>
          {chosen && <RecordingReview key={chosen.id} meta={chosen} onChanged={load} />}
        </div>
      )}
    </AppShell>
  );
};

function RecordingReview({ meta, onChanged }: { meta: RecordingMeta; onChanged: () => void }) {
  const rec = desktop!.recordings;
  const [session, setSession] = useState<StoredSession | null | undefined>(undefined);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [problem, setProblem] = useState('');
  const [review, setReview] = useState<Review | null>(null);
  const [why, setWhy] = useState('');
  const [position, setPosition] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [removing, setRemoving] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);

  const read = useCallback(() => {
    Promise.all([rec.get(meta.id), rec.peaks(meta.id, 1200)])
      .then(([got, p]) => {
        const s = (got.session as StoredSession | null) ?? null;
        setSession(s);
        setPeaks(p);
        const found = findSermon(s, meta.seconds);
        const n = s ? sermonNotes(s.marks, s.review ?? found) : { points: [], scriptures: [] };
        setReview(
          s?.review ?? {
            from: found.from,
            to: found.to,
            title: s ? episodeTitle(s) : episodeTitle({ service: meta.service, startedAt: meta.startedAt }),
            description: s ? episodeDescription(n, makeChapters(s.marks, found)) : '',
          },
        );
        setWhy(s?.review?.moved ? 'Trimmed by hand. Drag either end to change it.' : found.why);
        setProblem('');
      })
      .catch((e) => setProblem(e instanceof Error ? e.message : String(e)));
  }, [rec, meta.id, meta.seconds, meta.service, meta.startedAt]);
  useEffect(read, [read]);

  // What the church changes is kept with the recording, half a second after it settles
  const first = useRef(true);
  useEffect(() => {
    if (!review || meta.recording) return;
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      const base: StoredSession = session ?? { version: 1, service: meta.service, serviceId: meta.serviceId, startedAt: meta.startedAt, lines: [], marks: [] };
      rec.saveSession(meta.id, { ...base, review }).catch(() => toast.error('The changes couldn’t be kept with the recording'));
    }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [review]);

  const trim = review ? { from: review.from, to: review.to } : { from: 0, to: meta.seconds };
  const notes = useMemo(() => (session ? sermonNotes(session.marks, trim) : { points: [], scriptures: [] }), [session, trim.from, trim.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const chapterList = useMemo(() => (session ? makeChapters(session.marks, trim) : []), [session, trim.from, trim.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const lines = useMemo(() => (session ? within(session.lines, trim) : []), [session, trim.from, trim.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const named = { service: meta.service, startedAt: meta.startedAt };
  const source = useMemo<SermonSource>(
    () => ({ title: review?.title ?? '', service: meta.service, words: lines.map((l) => l.text), scriptures: notes.scriptures, points: notes.points }),
    [review?.title, meta.service, lines, notes],
  );

  // The player: plays the sermon between the handles
  const playFrom = (at: number) => {
    const a = audio.current;
    if (!a) return;
    a.currentTime = at;
    void a.play();
  };
  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (!a.paused) return a.pause();
    playFrom(a.currentTime >= trim.from && a.currentTime < trim.to - 0.5 ? a.currentTime : trim.from);
  };
  const onTime = () => {
    const a = audio.current;
    if (!a) return;
    setPosition(a.currentTime);
    if (a.currentTime >= trim.to) a.pause();
  };

  const save = async (what: string, run: () => Promise<string | null>) => {
    try {
      const path = await run();
      if (path) toast.success(`${what} saved`, { description: path });
    } catch (e) {
      toast.error(`${what} couldn’t be saved`, { description: e instanceof Error ? e.message : String(e) });
    }
  };
  const saveText = (what: string, name: string, text: string) => save(what, () => rec.saveCopy({ name, bytes: new TextEncoder().encode(text) }));
  const saveSound = () => save('The sermon’s sound', () => rec.saveCopy({ name: fileName(named, 'sermon', 'wav'), id: meta.id, from: trim.from, to: trim.to }));
  const saveTranscript = (format: TranscriptFormat) => saveText('The transcript', fileName(named, 'transcript', format), transcript(session?.lines ?? [], trim, format));

  const remove = async () => {
    try {
      await rec.remove(meta.id);
      toast.success('The recording was removed');
      onChanged();
    } catch (e) {
      toast.error('The recording couldn’t be removed', { description: e instanceof Error ? e.message : String(e) });
    }
  };

  if (problem) return <Section><Problem title="This recording couldn’t be opened" text={`${problem}. Nothing was changed.`} action={{ label: 'Try again', onClick: read }} /></Section>;
  if (session === undefined || !review) return <Section><Loading label="Opening the recording" /></Section>;

  if (meta.recording)
    return (
      <Section>
        <Empty icon={Mic} title="Still recording" text="Voice Verses is listening and keeping this sermon. It is ready to review here when listening stops." actions={[{ label: 'Check again', onClick: onChanged }]} />
      </Section>
    );

  return (
    <div className="grid gap-5 min-w-0" data-review={meta.id}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="m-0 text-[22px] font-bold tracking-[-0.015em]">{meta.service ? `The sermon from ${meta.service}` : 'The sermon'} is ready to review</h2>
          <p className="m-0 mt-1 text-sm text-muted-foreground">
            {day(meta.startedAt)}, {time(meta.startedAt)} · {howLong(meta.seconds)} recorded from {meta.source === 'device' ? 'the preacher’s device' : 'the desk'}
            {meta.repaired ? ' · the app closed during it, so it ends where the app stopped' : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 min-h-[36px] text-sm font-semibold">
            <Switch checked={!!meta.keep} onCheckedChange={(on) => void rec.keep(meta.id, on).then(onChanged)} data-keep />
            Keep after {KEEP_DAYS} days
          </label>
          {removing ? (
            <span className="flex items-center gap-2">
              <Button variant="destructive" onClick={() => void remove()} data-remove-confirm>
                Remove it for good
              </Button>
              <Button variant="secondary" onClick={() => setRemoving(false)}>
                Keep it
              </Button>
            </span>
          ) : (
            <Button variant="secondary" onClick={() => setRemoving(true)} data-remove>
              <Trash2 className="w-4 h-4" /> Remove
            </Button>
          )}
        </div>
      </div>

      <Section
        title="The recording"
        description={why}
        actions={
          <>
            <Button variant="secondary" onClick={() => (setReview({ ...review, ...findSermon(session, meta.seconds), moved: false }), setWhy(findSermon(session, meta.seconds).why))} data-trim-auto>
              Find the sermon again
            </Button>
            <Button variant="secondary" onClick={() => (setReview({ ...review, from: 0, to: meta.seconds, moved: true }), setWhy('The whole recording. Drag either end to change it.'))}>
              Use all of it
            </Button>
          </>
        }
      >
        <Waveform
          peaks={peaks}
          seconds={meta.seconds}
          trim={trim}
          onTrim={(t) => {
            setReview({ ...review, ...t, moved: true });
            setWhy('Trimmed by hand. Drag either end to change it.');
          }}
          position={position}
          onSeek={playFrom}
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button onClick={toggle} className="min-w-[120px]" data-play>
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />} {playing ? 'Pause' : 'Play'}
          </Button>
          <span className="text-sm tabular-nums" data-trim-text>
            From <b>{clock(trim.from)}</b> to <b>{clock(trim.to)}</b> · the sermon is {howLong(trim.to - trim.from)}
          </span>
          {position !== null && <span className="text-sm text-muted-foreground tabular-nums">Playing at {clock(position)}</span>}
        </div>
        <audio ref={audio} src={`vv-recording://audio/${meta.id}`} preload="metadata" onTimeUpdate={onTime} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} className="hidden" />
      </Section>

      <div className="grid gap-5 xl:grid-cols-2 items-start">
        <Section
          title={<span className="flex items-center gap-2"><Podcast className="w-[18px] h-[18px] text-primary" aria-hidden="true" />Podcast episode</span>}
          description="The sermon’s sound between the handles, with a title, a description and chapters for podcast apps."
        >
          <div className="grid gap-3">
            <label className="grid gap-1.5">
              <span className="text-[13px] font-semibold text-muted-foreground">Title</span>
              <input value={review.title} onChange={(e) => setReview({ ...review, title: e.target.value })} className="h-10 rounded-[10px] bg-background px-3 text-[15px] shadow-[inset_0_0_0_1px_hsl(var(--border))]" data-episode-title />
            </label>
            <label className="grid gap-1.5">
              <span className="text-[13px] font-semibold text-muted-foreground">Description</span>
              <textarea value={review.description} onChange={(e) => setReview({ ...review, description: e.target.value })} rows={7} className="rounded-[10px] bg-background px-3 py-2 text-sm leading-relaxed shadow-[inset_0_0_0_1px_hsl(var(--border))]" data-episode-description />
            </label>
            {chapterList.length > 0 && (
              <div className="grid gap-1" data-chapters>
                <span className="text-[13px] font-semibold text-muted-foreground">Chapters, from what went on the screens</span>
                {chapterList.map((c) => (
                  <button key={c.at} type="button" onClick={() => playFrom(trim.from + c.at)} className="text-left grid grid-cols-[56px_minmax(0,1fr)] gap-2 min-h-[36px] items-center rounded-lg px-2 hover:bg-muted text-sm">
                    <span className="tabular-nums text-muted-foreground">{clock(c.at)}</span>
                    <span className="truncate">{c.title}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="secondary" onClick={() => void saveSound()} data-save-sound>
                Save the sound as WAV
              </Button>
              <Button variant="secondary" onClick={() => void saveText('The description', fileName(named, 'description', 'txt'), `${review.title}\n\n${review.description}\n`)}>
                Save the title and description
              </Button>
            </div>
            <p className="m-0 text-[13px] text-muted-foreground">The finished episode, as an MP3 with the chapters inside it, is made in Send the episode below.</p>
          </div>
        </Section>

        <Section
          title={<span className="flex items-center gap-2"><BookOpenText className="w-[18px] h-[18px] text-primary" aria-hidden="true" />Sermon notes</span>}
          description="The points and scriptures that went on the screens during the sermon."
          actions={
            <Button variant="secondary" onClick={() => void saveText('The notes', fileName(named, 'notes', 'txt'), notesText(review.title, notes))} disabled={!notes.points.length && !notes.scriptures.length} data-save-notes>
              Save the notes
            </Button>
          }
        >
          {!notes.points.length && !notes.scriptures.length ? (
            <p className="m-0 text-sm text-muted-foreground">No points or scriptures went on the screens between the handles.</p>
          ) : (
            <div className="grid gap-4" data-notes>
              {notes.points.length > 0 && (
                <div className="grid gap-1.5">
                  <span className="text-[13px] font-semibold text-muted-foreground">Points</span>
                  {notes.points.map((p) => (
                    <p key={`${p.title}${p.text}`} className="m-0 text-[15px]">
                      <b>{p.title}</b>
                      {p.text ? `: ${p.text}` : ''}
                    </p>
                  ))}
                </div>
              )}
              {notes.scriptures.length > 0 && (
                <div className="grid gap-2.5">
                  <span className="text-[13px] font-semibold text-muted-foreground">
                    {notes.scriptures.length} scripture{notes.scriptures.length === 1 ? '' : 's'}
                  </span>
                  {notes.scriptures.map((s) => (
                    <p key={s.reference} className="m-0 text-[15px] leading-relaxed">
                      <b className="block">{s.reference}</b>
                      {s.text && <span className="font-serif">{s.text.replace(/[{}]/g, '')}</span>}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </Section>
      </div>

      <SendEpisode
        recordingId={meta.id}
        trim={trim}
        review={review}
        chapters={chapterList}
        baseName={episodeFileName(named, review.title)}
        date={fileName(named, '', '').slice(0, 10)}
        preachedAt={meta.startedAt}
        onReview={(change) => setReview((r) => (r ? { ...r, ...change } : r))}
      />

      <WriteWithAi
        source={source}
        writing={review.writing}
        onWriting={(writing) => setReview({ ...review, writing })}
        onUseSummary={(summary) => {
          const list = chapterList.length ? `\n\nChapters\n${chapterList.map((c) => `${clock(c.at)} ${c.title}`).join('\n')}` : '';
          setReview({ ...review, description: `${summary}${list}` });
          toast.success('The summary is now the episode’s description');
        }}
        onSave={(what) => {
          const w = review.writing;
          if (!w) return;
          if (what === 'devotional') void saveText('The devotional', fileName(named, 'devotional', 'txt'), devotionalText(review.title, w.days));
          else if (what === 'questions') void saveText('The questions', fileName(named, 'small groups', 'txt'), questionsText(review.title, w.questions.map((q) => q.trim()).filter(Boolean)));
          else void saveText('The quotes', fileName(named, 'quotes', 'txt'), `${review.title}: key quotes\n\n${w.quotes.map((q) => `“${q}”`).join('\n\n')}\n`);
        }}
      />

      <PublishWeek
        recordingId={meta.id}
        trim={trim}
        review={review}
        onReview={(change) => setReview((r) => (r ? { ...r, ...change } : r))}
        chapters={chapterList}
        notes={notes}
        lines={lines}
        marks={session?.marks ?? []}
        preachedAt={meta.startedAt}
        playFrom={playFrom}
      />

      <Section
        title={<span className="flex items-center gap-2"><FileText className="w-[18px] h-[18px] text-primary" aria-hidden="true" />Transcript</span>}
        description="Every sentence Voice Verses heard in the sermon, with its time. Choose one to hear it."
        actions={
          <>
            <Button variant="secondary" onClick={() => void saveTranscript('txt')} disabled={!lines.length} data-save-transcript>
              Save as text
            </Button>
            <Button variant="secondary" onClick={() => void saveTranscript('srt')} disabled={!lines.length} title="Subtitles for a video of the sermon">
              Save as subtitles
            </Button>
          </>
        }
      >
        {!lines.length ? (
          <p className="m-0 text-sm text-muted-foreground">No words were heard between the handles.</p>
        ) : (
          <div className="max-h-[420px] overflow-y-auto grid gap-0.5 -mx-2" data-transcript>
            {lines.map((l) => (
              <button key={`${l.at}${l.text}`} type="button" onClick={() => playFrom(l.at)} className="text-left grid grid-cols-[64px_minmax(0,1fr)] gap-2 min-h-[36px] items-start rounded-lg px-2 py-1.5 hover:bg-muted">
                <span className="text-[13px] tabular-nums text-muted-foreground pt-0.5">{clock(l.at - trim.from)}</span>
                <span className="text-[15px] leading-snug">{l.text}</span>
              </button>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

export default AfterService;
