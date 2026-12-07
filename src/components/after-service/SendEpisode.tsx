import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowRight, Check, Copy, ExternalLink, FolderOpen, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Section } from '@/components/shell/AppShell';
import { desktop, type MadeEpisode, type PodcastSound, type SendHost } from '@/lib/desktop';
import { clock, howLong, type Review } from '@/lib/afterService';
import { aroundIt, bumpersFor, episodesNeeded, isHost, loadPodcast, PODCAST_CHANGED_EVENT, placeName, READY_HOSTS, sendsStraight, withChapters, type PodcastPlace } from '@/lib/podcastPlaces';
import { BOOTH_CHANGED, boothState } from '@/lib/online/boothSync';
import { ourPodcast, sendToOurPodcast, type OurPodcast } from '@/lib/online/podcast';
import { LISTEN_ORDER, LISTEN_PLACES } from '@/lib/online/podcastWords';

type Status = { state: 'waiting' | 'saved' | 'ready' | 'sending' | 'sent' | 'done' | 'problem'; path?: string; message?: string; made?: MadeEpisode; fraction?: number; url?: string; as?: 'draft' | 'published' | 'waiting' };

const plainError = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

/**
 * Send the episode (After the service, 1.19.37; approved mock-up docs/design/where-sermons-go.html,
 * screen 1): the sermon between the handles, with each place's welcome and closing, made into an MP3
 * and sent to the places this computer sends sermons: saved in the church's folder, sent straight to a
 * connected host as a draft or published (part C2, 1.19.40), or made ready for a host that takes no
 * episodes from other apps (screen 5). Nothing goes anywhere until Send.
 */
export function SendEpisode({
  recordingId,
  trim,
  review,
  chapters,
  baseName,
  date,
  preachedAt,
  onReview,
}: {
  recordingId: string;
  trim: { from: number; to: number };
  review: Review;
  chapters: { at: number; title: string }[];
  /** "2026-12-06 Sunday Celebration - Hope that holds" */
  baseName: string;
  date: string;
  /** When the recording started (ISO): the episode's date in our podcast */
  preachedAt?: string;
  onReview: (change: Partial<Review>) => void;
}) {
  const navigate = useNavigate();
  const podcast = desktop?.podcast;
  const [settings, setSettings] = useState(loadPodcast);
  const [sounds, setSounds] = useState<PodcastSound[]>([]);
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [readyFor, setReadyFor] = useState<PodcastPlace | null>(null);
  const [connected, setConnected] = useState<Partial<Record<SendHost, boolean>>>({});
  const [booth, setBooth] = useState(boothState);
  // Our podcast (D61): undefined while looking, null when the church hasn't made it
  const [ours, setOurs] = useState<OurPodcast | null | undefined>(undefined);
  const wantsOurs = settings.places.some((p) => p.kind === 'ours');

  useEffect(() => {
    const reload = () => setSettings(loadPodcast());
    window.addEventListener(PODCAST_CHANGED_EVENT, reload);
    window.addEventListener('storage', reload);
    return () => {
      window.removeEventListener(PODCAST_CHANGED_EVENT, reload);
      window.removeEventListener('storage', reload);
    };
  }, []);
  useEffect(() => {
    void podcast?.sounds().then(setSounds).catch(() => setSounds([]));
  }, [podcast, settings]);
  useEffect(() => podcast?.onProgress((p) => p.id === recordingId && setBusy(p.fraction)), [podcast, recordingId]);
  useEffect(() => void podcast?.hostsConnected?.().then(setConnected).catch(() => setConnected({})), [podcast, settings]);
  useEffect(() => {
    const changed = () => setBooth(boothState());
    window.addEventListener(BOOTH_CHANGED, changed);
    return () => window.removeEventListener(BOOTH_CHANGED, changed);
  }, []);
  useEffect(() => {
    if (!wantsOurs || !booth) return setOurs(null);
    let live = true;
    ourPodcast(booth.churchId)
      .then((p) => live && setOurs(p))
      .catch(() => live && setOurs(null));
    return () => {
      live = false;
    };
  }, [wantsOurs, booth]);
  useEffect(
    () => podcast?.onSendProgress?.((p) => setStatus((s) => (s[p.placeId]?.state === 'sending' ? { ...s, [p.placeId]: { ...s[p.placeId], fraction: p.fraction } } : s))),
    [podcast],
  );

  const known = (id: string) => (id && sounds.some((s) => s.id === id) ? id : '');
  const places = settings.places.map((p) => ({ ...p, start: known(p.start), end: known(p.end) }));
  const isTicked = (p: PodcastPlace) => ticked[p.id] ?? p.on;
  const chosen = places.filter(isTicked);
  const plain = !!review.plain;
  const anyAround = places.some((p) => p.start || p.end);
  const first = chosen.find((p) => p.start || p.end) ?? chosen[0];
  const firstAround = first ? bumpersFor(first, plain) : { start: '', end: '' };
  const length = (id: string) => sounds.find((s) => s.id === id)?.seconds ?? 0;
  const total = useMemo(() => {
    const a = length(firstAround.start);
    const b = length(firstAround.end);
    return (a ? a + 0.5 : 0) + (trim.to - trim.from) + (b ? b + 1 : 0);
  }, [firstAround.start, firstAround.end, trim.from, trim.to, sounds]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!podcast) return null;

  /** Where the church keeps its sermons: the first folder on this computer it sends to */
  const churchFolder = places.find((p) => p.kind === 'computer')?.folder ?? '';

  const send = async () => {
    setBusy(0);
    setStatus({});
    const sent = { ...(review.sent ?? {}) };
    let problems = 0;
    for (const group of episodesNeeded(chosen, plain)) {
      let made: MadeEpisode;
      try {
        made = await podcast.make({ id: recordingId, from: trim.from, to: trim.to, start: group.start, end: group.end, title: review.title, artist: settings.author, date, chapters });
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        problems += group.places.length;
        for (const p of group.places) setStatus((s) => ({ ...s, [p.id]: { state: 'problem', message: plainError(message) } }));
        continue;
      }
      for (const p of group.places) {
        let path: string | undefined;
        try {
          // A host still gets the file saved in the church's folder, named for it (its welcome and
          // closing may differ from the church's own copy): to upload from, or kept if it was sent
          path = await podcast.save({ file: made.file, folder: p.kind === 'computer' ? p.folder : churchFolder, name: p.kind === 'computer' ? baseName : `${baseName} (for ${placeName(p)})` });
          if (p.kind === 'computer') {
            sent[p.id] = { at: new Date().toISOString(), path };
            setStatus((s) => ({ ...s, [p.id]: { state: 'saved', path, made } }));
          } else if (p.kind === 'ours') {
            if (!booth) throw new Error('This computer isn’t connected to Voice Verses Online. The episode is saved; connect in Settings → Online and send it again.');
            if (!ours) throw new Error('The church’s podcast isn’t made yet. The episode is saved; make the podcast in Settings → Podcast and send it again.');
            if (!podcast.read) throw new Error('Update Voice Verses to send to the church’s podcast.');
            setStatus((s) => ({ ...s, [p.id]: { state: 'sending', path, made, fraction: 0 } }));
            const mp3 = new Uint8Array(await podcast.read(made.file));
            const state = await sendToOurPodcast(
              {
                churchId: booth.churchId,
                podcastId: ours.id,
                sourceId: recordingId,
                title: review.title,
                description: withChapters(review.description, made.chapters),
                preachedAt: preachedAt || `${date}T12:00:00Z`,
                seconds: made.seconds,
                mp3,
                publish: p.publish !== false,
                branchId: booth.branchId ?? null,
              },
              (step) => setStatus((s) => (s[p.id]?.state === 'sending' ? { ...s, [p.id]: { ...s[p.id], fraction: step === 'sound' ? 0.1 : 0.9 } } : s)),
            );
            sent[p.id] = { at: new Date().toISOString(), path, state: state === 'published' ? 'published' : 'draft' };
            setStatus((s) => ({ ...s, [p.id]: { state: 'sent', path, made, as: state } }));
          } else if (sendsStraight(p, connected) && podcast.send) {
            setStatus((s) => ({ ...s, [p.id]: { state: 'sending', path, made, fraction: 0 } }));
            const result = await podcast.send({
              file: made.file,
              kind: p.kind as SendHost,
              placeId: p.id,
              podcastId: p.podcastId!,
              title: review.title,
              description: withChapters(review.description, made.chapters),
              author: settings.author,
              chapters: made.chapters.map((c) => ({ at: c.at, title: c.title })),
              publish: !!p.publish,
            });
            sent[p.id] = { at: new Date().toISOString(), path, state: result.state, url: result.url };
            setStatus((s) => ({ ...s, [p.id]: { state: 'sent', path, made, url: result.url, as: result.state } }));
          } else setStatus((s) => ({ ...s, [p.id]: { state: 'ready', path, made } }));
        } catch (e) {
          problems++;
          // Kept the file? Then it can still be put up by hand
          setStatus((s) => ({ ...s, [p.id]: { state: 'problem', message: plainError(e), path, made } }));
        }
      }
    }
    onReview({ sent });
    setBusy(null);
    const byHand = chosen.filter((p) => isHost(p.kind) && !sendsStraight(p, connected)).map(placeName);
    const straight = chosen.filter((p) => sendsStraight(p, connected) || p.kind === 'ours');
    if (problems) toast.error(`${problems} place${problems === 1 ? '' : 's'} couldn’t be done`, { description: 'Each says why. The rest are done.' });
    else
      toast.success(straight.length ? `Sent to ${straight.map(placeName).join(' and ')}` : 'The episode is made', {
        description: byHand.length ? `Saved. Get it ready for ${byHand.join(' and ')} below.` : straight.length ? 'And saved where your church keeps its sermons.' : 'Saved where your church keeps its sermons.',
      });
  };

  const saveAs = async () => {
    try {
      setBusy(0);
      const around = first ? bumpersFor(first, plain) : { start: '', end: '' };
      const made = await podcast.make({ id: recordingId, from: trim.from, to: trim.to, ...around, title: review.title, artist: settings.author, date, chapters });
      setBusy(null);
      const path = await podcast.saveAs({ file: made.file, name: baseName });
      if (path) toast.success('The episode is saved', { description: path });
    } catch (e) {
      setBusy(null);
      toast.error('The episode couldn’t be saved', { description: e instanceof Error ? e.message : String(e) });
    }
  };

  const done = (p: PodcastPlace) => {
    const st = status[p.id];
    onReview({ sent: { ...(review.sent ?? {}), [p.id]: { at: new Date().toISOString(), path: st?.path } } });
    setStatus((s) => ({ ...s, [p.id]: { ...st, state: 'done' } }));
    setReadyFor(null);
  };

  const describe = (p: PodcastPlace) => {
    const st = status[p.id];
    if (st?.state === 'problem') return st.message;
    if (p.kind === 'ours') return ourWords(p, st);
    if (st?.state === 'sending') return `Sending to ${READY_HOSTS[p.kind as SendHost].name}… ${Math.round((st.fraction ?? 0) * 100)}%`;
    if (st?.state === 'sent') {
      const host = READY_HOSTS[p.kind as SendHost].name;
      return `In “${p.podcastTitle || 'your podcast'}” on ${host}${st.as === 'draft' ? `, as a draft until someone publishes it there` : ''} · a copy kept on this computer`;
    }
    if (st?.path) return st.path;
    const around = bumpersFor(p, plain);
    const was = review.sent?.[p.id];
    const how =
      p.kind === 'computer'
        ? ''
        : sendsStraight(p, connected)
          ? ` · straight to “${p.podcastTitle || 'your podcast'}”, ${p.publish ? 'published' : 'as a draft to check'}`
          : ' · you put it up there in 3 steps';
    const what = `${aroundIt(around.start, around.end, sounds)}${how}`;
    const when = was ? new Date(was.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '';
    return was ? `${what} · ${was.state === 'published' ? 'published' : was.state === 'draft' ? 'sent as a draft' : 'done'} ${when}` : what;
  };

  /** Our podcast in words: where it goes, how, and where people hear it */
  function ourWords(p: PodcastPlace, st?: Status): string {
    const title = ours?.title ? `“${ours.title}”` : 'your podcast';
    const listed = ours ? LISTEN_ORDER.filter((k) => ours.listed[k]).map((k) => LISTEN_PLACES[k].name) : [];
    const where = listed.length ? `on ${listed.join(', ').replace(/, ([^,]*)$/, ' and $1')}` : 'by its link';
    if (st?.state === 'sending') return `Sending to ${title}… ${Math.round((st.fraction ?? 0) * 100)}%`;
    if (st?.state === 'sent') return st.as === 'waiting' ? `In ${title}, waiting for an admin to approve it in Settings → Podcast · a copy kept on this computer` : `In ${title}, published: people hear it ${where} · a copy kept on this computer`;
    if (!booth) return 'This computer isn’t connected to Voice Verses Online. Connect it in Settings → Online.';
    if (ours === null) return 'The church’s podcast isn’t made yet. Make it in Settings → Podcast.';
    const around = aroundIt(bumpersFor(p, plain).start, bumpersFor(p, plain).end, sounds);
    const was = review.sent?.[p.id];
    const when = was ? ` · ${was.state === 'published' ? 'published' : 'sent to wait for approval'} ${new Date(was.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : '';
    return `${around} · kept for you by Voice Verses Online, ${p.publish !== false ? 'published at once' : 'waiting for an admin to approve it'}${when}`;
  }

  return (
    <Section
      title={
        <span className="flex items-center gap-2">
          <Send className="w-[18px] h-[18px] text-primary" aria-hidden="true" />
          Send the episode
        </span>
      }
      description="The sermon as you trimmed it, with its title, description and chapters. Nothing goes anywhere until you press Send."
      actions={
        <Button variant="secondary" onClick={() => navigate('/settings?pane=podcast')} data-podcast-settings>
          Change where sermons go
        </Button>
      }
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] items-start" data-send-episode>
        <div className="grid gap-3">
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,3fr)_minmax(0,1fr)] gap-1" aria-label="What the episode is made of" data-episode-parts>
            <Part title="Welcome" detail={firstAround.start ? clock(length(firstAround.start)) : 'None'} off={!firstAround.start} />
            <Part title="The sermon" detail={`Trimmed to the preaching · ${clock(trim.to - trim.from)}`} main />
            <Part title="Closing" detail={firstAround.end ? clock(length(firstAround.end)) : 'None'} off={!firstAround.end} />
          </div>
          {anyAround && (
            <label className="flex items-center gap-3 min-h-[36px] text-sm">
              <Switch checked={!plain} onCheckedChange={(on) => onReview({ plain: !on })} data-with-around />
              Add the church’s welcome and closing to this one
            </label>
          )}
          {!anyAround && (
            <p className="m-0 text-[13px] text-muted-foreground">
              A short welcome before every sermon and a closing after it can be added in{' '}
              <button type="button" className="underline underline-offset-2 font-semibold text-foreground min-h-[36px]" onClick={() => navigate('/settings?pane=podcast')}>
                Settings → Podcast
              </button>
              .
            </p>
          )}
          <p className="m-0 text-sm text-muted-foreground" data-episode-length>
            An MP3 of {howLong(total)}, as every podcast app plays it{chapters.length > 1 ? `, with ${chapters.length + (firstAround.start ? 1 : 0) + (firstAround.end ? 1 : 0)} chapters inside it` : ''}.
          </p>
        </div>

        <div className="grid gap-3">
          <div className="rounded-xl bg-muted/40 overflow-hidden" role="group" aria-label="Where it goes" data-places>
            {places.map((p, i) => {
              const st = status[p.id];
              return (
                <div key={p.id} className={`grid grid-cols-[auto_minmax(0,1fr)_auto] gap-3 items-center px-4 py-3 min-h-[64px] ${i ? 'border-t border-border' : ''}`} data-place={p.id}>
                  <Checkbox checked={isTicked(p)} onCheckedChange={(on) => setTicked((t) => ({ ...t, [p.id]: on === true }))} aria-label={`Send to ${placeName(p)}`} disabled={busy !== null} />
                  <span className="min-w-0">
                    <b className="block text-[15px] leading-snug">{placeName(p)}</b>
                    <span className={`block text-[13px] break-words ${st?.state === 'problem' ? 'text-foreground' : 'text-muted-foreground'}`}>{describe(p)}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    {st?.state === 'saved' && <Pill>✓ Saved</Pill>}
                    {st?.state === 'done' && <Pill>✓ Put up</Pill>}
                    {st?.state === 'sent' && <Pill>{st.as === 'published' ? '✓ Published' : st.as === 'waiting' ? '✓ Sent to be approved' : '✓ Sent as a draft'}</Pill>}
                    {st?.state === 'sending' && (
                      <span className="text-[13px] font-bold rounded-full px-2 py-0.5 bg-primary/15 whitespace-nowrap" data-sending={p.id}>
                        Sending · {Math.round((st.fraction ?? 0) * 100)}%
                      </span>
                    )}
                    {st?.state === 'problem' && <span className="text-[13px] font-bold rounded-full px-2 py-0.5 bg-[hsl(var(--warning)/0.16)]">Not done</span>}
                    {st?.state === 'sent' && st.url && (
                      <Button variant="ghost" size="icon" onClick={() => void podcast.openPage(st.url!)} aria-label={`Open it on ${placeName(p)}`} title={`Open it on ${placeName(p)}`}>
                        <ExternalLink className="w-4 h-4" />
                      </Button>
                    )}
                    {(st?.state === 'ready' || (st?.state === 'problem' && st.path && isHost(p.kind))) && (
                      <Button variant="secondary" onClick={() => setReadyFor(p)} data-get-ready={p.id}>
                        Get it ready
                      </Button>
                    )}
                    {(st?.state === 'saved' || st?.state === 'done' || st?.state === 'sent') && st.path && (
                      <Button variant="ghost" size="icon" onClick={() => void podcast.showFile(st.path!)} aria-label="Show the file" title="Show the file">
                        <FolderOpen className="w-4 h-4" />
                      </Button>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
          <Button className="h-12 text-[15px]" onClick={() => void send()} disabled={busy !== null || !chosen.length || trim.to - trim.from < 1} data-send>
            {busy !== null ? (
              <>
                <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" /> Making the episode… {Math.round(busy * 100)}%
              </>
            ) : (
              <>
                <ArrowRight className="w-4 h-4" aria-hidden="true" /> {chosen.length ? `Send to ${chosen.length} place${chosen.length === 1 ? '' : 's'}` : 'Tick a place to send it'}
              </>
            )}
          </Button>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="m-0 text-[13px] text-muted-foreground max-w-[52ch]">Ticked by what this computer usually does. If one place can’t be done, the rest still are.</p>
            <Button variant="ghost" onClick={() => void saveAs()} disabled={busy !== null} data-save-episode-as>
              Save it somewhere else…
            </Button>
          </div>
        </div>
      </div>

      <GetItReady place={readyFor} status={readyFor ? status[readyFor.id] : undefined} title={review.title} description={review.description} onClose={() => setReadyFor(null)} onDone={done} />
    </Section>
  );
}

const Pill = ({ children }: { children: string }) => <span className="text-[13px] font-bold rounded-full px-2 py-0.5 bg-[hsl(var(--success)/0.2)] text-foreground whitespace-nowrap">{children}</span>;

function Part({ title, detail, main, off }: { title: string; detail: string; main?: boolean; off?: boolean }) {
  return (
    <div className={`rounded-[10px] px-3 py-2 min-h-[56px] grid content-center gap-0.5 ${main ? 'bg-primary/15' : 'bg-muted'}`} data-part={title} data-off={off ? 'yes' : 'no'}>
      <b className="text-sm leading-tight">{title}</b>
      <span className="text-[13px] text-muted-foreground leading-tight">{detail}</span>
    </div>
  );
}

/** Screen 5: a host that takes no episodes from other apps, made ready in copy-and-paste steps */
function GetItReady({ place, status, title, description, onClose, onDone }: { place: PodcastPlace | null; status?: Status; title: string; description: string; onClose: () => void; onDone: (p: PodcastPlace) => void }) {
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => setCopied(null), [place]);
  if (!place) return null;
  const host = isHost(place.kind) ? READY_HOSTS[place.kind] : null;
  const url = place.url || host?.url || '';
  const text = withChapters(description, status?.made?.chapters ?? []);
  const copy = async (what: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
    } catch {
      toast.error('That couldn’t be copied. Select it and copy it yourself.');
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[640px]" data-get-ready-dialog>
        <DialogHeader>
          <DialogTitle>Get it ready for {placeName(place)}</DialogTitle>
          <DialogDescription>{status?.state === 'problem' ? 'It couldn’t be sent straight there, but the episode is saved, so you can put it up yourself.' : host?.why} Each step copies one thing; paste it into the same box there.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Step n={1} done title="The sound is saved" detail={status?.path ?? ''}>
            {status?.path && (
              <Button variant="secondary" onClick={() => void desktop?.podcast?.showFile(status.path!)}>
                <FolderOpen className="w-4 h-4" /> Show the file
              </Button>
            )}
          </Step>
          <Step n={2} done={copied === 'title'} title="The title" detail={title}>
            <Button variant="secondary" onClick={() => void copy('title', title)} data-copy-title>
              <Copy className="w-4 h-4" /> {copied === 'title' ? 'Copied' : 'Copy'}
            </Button>
          </Step>
          <Step n={3} done={copied === 'description'} title="The description, with chapters" detail={text.split('\n')[0] ?? ''}>
            <Button variant="secondary" onClick={() => void copy('description', text)} data-copy-description>
              <Copy className="w-4 h-4" /> {copied === 'description' ? 'Copied' : 'Copy'}
            </Button>
          </Step>
          {url && (
            <Step n={4} title={`Open ${placeName(place)}`} detail="Its upload page, in your browser">
              <Button variant="secondary" onClick={() => void desktop?.podcast?.openPage(url)} data-open-host>
                <ExternalLink className="w-4 h-4" /> Open
              </Button>
            </Step>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Later
          </Button>
          <Button onClick={() => onDone(place)} data-put-up>
            <Check className="w-4 h-4" /> I’ve put it up
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Step({ n, done, title, detail, children }: { n: number; done?: boolean; title: string; detail: string; children?: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-3 items-center rounded-xl bg-muted/50 px-3 py-2.5 min-h-[56px]" data-step={n}>
      <span className={`w-7 h-7 rounded-full grid place-items-center text-sm font-extrabold ${done ? 'bg-[hsl(var(--success)/0.2)]' : 'bg-primary/15'}`} aria-hidden="true">
        {done ? '✓' : n}
      </span>
      <span className="min-w-0">
        <b className="block text-[15px]">{title}</b>
        <span className="block text-[13px] text-muted-foreground truncate">{detail}</span>
      </span>
      {children}
    </div>
  );
}
