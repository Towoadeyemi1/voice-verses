import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { FolderOpen, Mic, Pause, Play, Podcast, Square, Upload } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { desktop, type PodcastSound, type SendHost } from '@/lib/desktop';
import { DOWNLOAD_PAGE_URL } from '@/lib/releases';
import { clock } from '@/lib/afterService';
import { HOST_KINDS, isSendHost, loadPodcast, newPlaceId, ourPlace, PODCAST_CHANGED_EVENT, placeName, READY_HOSTS, savePodcast, aroundIt, sendInWords, type HostKind, type PodcastPlace, type PodcastSettings } from '@/lib/podcastPlaces';
import { OurPodcastSection } from './OurPodcast';
import { BranchesSection } from './Branches';
import { boothState } from '@/lib/online/boothSync';
import { HostConnect } from './HostConnect';
import { recordHere, toMonoWav } from '@/lib/podcastSound';
import { Hint, List, Note, Row, Section, Toggle } from './kit';

const NONE = 'none';

/**
 * Settings → Podcast (1.19.37, approved mock-up docs/design/where-sermons-go.html, screens 3 and 6):
 * the church's name inside every episode, the welcome and closing recordings, and the places this
 * computer sends each sermon, each with its own welcome and closing (or none).
 */
export function PodcastPage() {
  const podcast = desktop?.podcast;
  const [settings, setSettings] = useState<PodcastSettings>(loadPodcast);
  const [sounds, setSounds] = useState<PodcastSound[] | null>(null);
  const [folder, setFolder] = useState('');
  const [playing, setPlaying] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [recording, setRecording] = useState<{ stop: () => Promise<ArrayBuffer>; cancel: () => void; level: () => number; started: number } | null>(null);
  const [level, setLevel] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [problem, setProblem] = useState('');
  const [connected, setConnected] = useState<Partial<Record<SendHost, boolean>>>({});
  const player = useRef<HTMLAudioElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const reload = () => setSettings(loadPodcast());
    window.addEventListener(PODCAST_CHANGED_EVENT, reload);
    return () => window.removeEventListener(PODCAST_CHANGED_EVENT, reload);
  }, []);
  const refresh = () => void podcast?.sounds().then(setSounds).catch(() => setSounds([]));
  useEffect(refresh, [podcast]);
  useEffect(() => void podcast?.defaultFolder().then(setFolder), [podcast]);
  useEffect(() => void podcast?.hostsConnected?.().then(setConnected).catch(() => setConnected({})), [podcast]);
  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => {
      setLevel(recording.level());
      setElapsed((Date.now() - recording.started) / 1000);
    }, 100);
    return () => clearInterval(t);
  }, [recording]);
  useEffect(() => () => recording?.cancel(), [recording]);

  if (!podcast) {
    return (
      <div className="st-page">
        <div className="st-hero plain">
          <span className="st-glyph off">
            <Podcast />
          </span>
          <div>
            <h4>The podcast is made in the desktop app</h4>
            <p className="sub">The desktop app for Mac and Windows keeps each sermon while it listens, and makes the episode on the computer.</p>
          </div>
          <a className="st-btn primary" href={DOWNLOAD_PAGE_URL} target="_blank" rel="noopener noreferrer">
            Download
          </a>
        </div>
      </div>
    );
  }

  const change = (next: PodcastSettings) => {
    setSettings(next);
    savePodcast(next);
  };
  const setPlace = (id: string, patch: Partial<PodcastPlace>) => change({ ...settings, places: settings.places.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  const addPlace = (kind: HostKind | 'computer') => {
    const place: PodcastPlace = { id: newPlaceId(), kind, name: kind === 'computer' ? 'Another folder' : kind === 'other' ? '' : READY_HOSTS[kind].name, url: kind === 'computer' ? '' : READY_HOSTS[kind].url, folder: '', start: '', end: '', on: true };
    change({ ...settings, places: [...settings.places, place] });
  };

  const keep = async (name: string, bytes: ArrayBuffer) => {
    setAdding(true);
    setProblem('');
    try {
      const { wav } = await toMonoWav(bytes);
      const sound = await podcast.addSound({ name, wav });
      refresh();
      toast.success(`“${sound.name}” is kept`, { description: `${clock(sound.seconds)}. Choose where it goes below.` });
      // The first two recordings go where they obviously belong
      const firstStart = !settings.places.some((p) => p.start);
      if (firstStart && /welcome|intro|start|begin/i.test(name)) change({ ...settings, places: settings.places.map((p) => ({ ...p, start: sound.id })) });
      else if (!settings.places.some((p) => p.end) && /clos|outro|end|thank|bye/i.test(name)) change({ ...settings, places: settings.places.map((p) => ({ ...p, end: sound.id })) });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setAdding(false);
    }
  };
  const chooseFile = async (file: File | undefined) => {
    if (!file) return;
    await keep(file.name.replace(/\.[a-z0-9]+$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim() || 'Recording', await file.arrayBuffer());
  };
  const startRecording = async () => {
    setProblem('');
    try {
      const r = await recordHere();
      setElapsed(0);
      setRecording({ ...r, started: Date.now() });
    } catch {
      setProblem('The microphone couldn’t be opened. Check that Voice Verses may use it (Settings → Listening).');
    }
  };
  const stopRecording = async () => {
    if (!recording) return;
    const r = recording;
    setRecording(null);
    const bytes = await r.stop();
    await keep(`Recording ${(sounds?.length ?? 0) + 1}`, bytes);
  };
  const play = (id: string) => {
    const a = player.current;
    if (!a) return;
    if (playing === id) {
      a.pause();
      setPlaying(null);
      return;
    }
    a.src = `vv-recording://sound/${id}`;
    void a.play().then(() => setPlaying(id)).catch(() => setPlaying(null));
  };
  const remove = async (id: string) => {
    await podcast.removeSound(id);
    change({ ...settings, places: settings.places.map((p) => ({ ...p, start: p.start === id ? '' : p.start, end: p.end === id ? '' : p.end })) });
    refresh();
  };

  const soundChoice = (place: PodcastPlace, which: 'start' | 'end') => (
    <Select value={place[which] || NONE} onValueChange={(v) => setPlace(place.id, { [which]: v === NONE ? '' : v })}>
      <SelectTrigger className="st-select-trigger w-[200px]" aria-label={`${placeName(place)}: ${which === 'start' ? 'at the start' : 'at the end'}`} data-place-sound={`${place.id}-${which}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>Nothing</SelectItem>
        {(sounds ?? []).map((s) => (
          <SelectItem key={s.id} value={s.id}>
            {s.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <div className="st-page" data-podcast-page>
      <Section title="Your church">
        <List>
          <Row title="Your church’s name" desc="Written inside every episode, so podcast apps show who it is from.">
            <input className="st-input w-[260px] max-w-full" value={settings.author} onChange={(e) => change({ ...settings, author: e.target.value })} placeholder="Grace Chapel" aria-label="Your church’s name" data-podcast-author />
          </Row>
        </List>
      </Section>

      {settings.places.some((p) => p.kind === 'ours') && <OurPodcastSection author={settings.author} />}
      <BranchesSection />

      <Section title="Before and after every sermon" aside="A short welcome at the start, and where to find you at the end.">
        <Hint>The podcast stays the sermon: Voice Verses trims each recording to the preaching alone. These are the only things added around it, in the places you choose below.</Hint>
        <List label="Welcome and closing recordings">
          {sounds?.length === 0 && <Row title="No recordings yet" desc="Choose a file (MP3, M4A or WAV), or record one here with this computer’s microphone." />}
          {(sounds ?? []).map((s) => (
            <Row
              key={s.id}
              lead={
                <button type="button" className="st-btn" style={{ width: 40, height: 40, padding: 0, borderRadius: 999 }} onClick={() => play(s.id)} aria-label={`${playing === s.id ? 'Stop' : 'Play'} ${s.name}`}>
                  {playing === s.id ? <Pause /> : <Play />}
                </button>
              }
              title={
                <input className="st-input w-[280px] max-w-full" value={s.name} onChange={(e) => setSounds((list) => (list ?? []).map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)))} onBlur={(e) => void podcast.renameSound(s.id, e.target.value)} aria-label="The recording’s name" />
              }
              desc={clock(s.seconds)}
              data-sound={s.name}
            >
              <button type="button" className="st-btn ghost" onClick={() => void remove(s.id)}>
                Take it off
              </button>
            </Row>
          ))}
          {recording && (
            <Row lead={<span className="st-st warn" aria-hidden="true"><Mic /></span>} title={`Recording… ${clock(elapsed)}`} desc="Speak the welcome or closing now. Stop when you’re done." attention>
              <span className="block w-[120px] h-2 rounded-full bg-[var(--s-fill-2)] overflow-hidden" aria-hidden="true">
                <span className="block h-full bg-[var(--s-accent)]" style={{ width: `${Math.min(100, level * 140)}%` }} />
              </span>
              <button type="button" className="st-btn soft" onClick={() => void stopRecording()} data-stop-recording>
                <Square /> Stop and keep it
              </button>
            </Row>
          )}
        </List>
        {problem && (
          <p className="st-field-problem" role="alert">
            {problem}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="st-btn soft" onClick={() => fileInput.current?.click()} disabled={adding || !!recording} data-add-sound>
            <Upload /> Choose a file
          </button>
          <button type="button" className="st-btn soft" onClick={() => void startRecording()} disabled={adding || !!recording} data-record-sound>
            <Mic /> Record one here
          </button>
          <input ref={fileInput} type="file" accept="audio/*,.mp3,.m4a,.wav,.aac" className="hidden" onChange={(e) => void chooseFile(e.target.files?.[0]).finally(() => (e.target.value = ''))} data-sound-file />
        </div>
        <audio ref={player} onEnded={() => setPlaying(null)} className="hidden" />
      </Section>

      <Section title="Where sermons go from this computer" aside="Ticked each time you send, unless you untick one for a sermon.">
        <List label="Places">
          {settings.places.map((p) => (
            <div key={p.id} className="st-row" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }} data-podcast-place={p.id}>
              <span className="text" style={{ minWidth: 220 }}>
                <input className="st-input w-[280px] max-w-full font-semibold" value={p.name} onChange={(e) => setPlace(p.id, { name: e.target.value })} placeholder={placeName(p)} aria-label="What you call this place" />
                <span className="d" style={{ marginTop: 6 }}>
                  {p.kind === 'computer'
                    ? `Saved in ${p.folder || folder || 'Music › Sermons'}`
                    : p.kind === 'ours'
                      ? `Kept for you by Voice Verses Online, ${p.publish !== false ? 'published at once' : 'waiting for an admin to approve it'}. A copy is saved on this computer too.`
                      : isSendHost(p.kind) && podcast.connectHost
                      ? sendInWords(p, connected)
                      : p.kind === 'spotify'
                        ? 'Spotify doesn’t take episodes from other apps: it is saved, and made ready for you to put up in 3 steps.'
                        : p.kind === 'spreaker'
                          ? 'Spreaker only takes episodes from apps it has registered: it is saved, and made ready for you to put up in 3 steps.'
                          : 'Saved, and made ready for you to put up in 3 steps.'}
                </span>
                <span className="d">{aroundIt(p.start, p.end, sounds ?? [])}</span>
                {p.church && <span className="d" data-place-church>Set for {boothState()?.branchName ?? 'this branch'} by the church’s admin.</span>}
                {p.kind === 'other' && (
                  <input className="st-input w-[320px] max-w-full" style={{ marginTop: 6 }} value={p.url ?? ''} onChange={(e) => setPlace(p.id, { url: e.target.value })} placeholder="Its upload page: https://…" aria-label="The host’s upload page" />
                )}
              </span>
              <span className="grid gap-2" style={{ justifyItems: 'start' }}>
                <label className="flex items-center gap-2 text-[13px] font-semibold">At the start {soundChoice(p, 'start')}</label>
                <label className="flex items-center gap-2 text-[13px] font-semibold">At the end {soundChoice(p, 'end')}</label>
              </span>
              <span className="grid gap-2" style={{ justifyItems: 'end', marginLeft: 'auto' }}>
                {p.kind === 'ours' && !p.church && (
                  <label className="flex items-center gap-2 text-[13px] font-semibold">
                    Published at once <Toggle checked={p.publish !== false} onChange={(publish) => setPlace(p.id, { publish })} label="Publish each sermon at once, without waiting for an admin to approve it" />
                  </label>
                )}
                <label className="flex items-center gap-2 text-[13px] font-semibold">
                  Ticked each time <Toggle checked={p.on} onChange={(on) => setPlace(p.id, { on })} label={`Send to ${placeName(p)} each time`} />
                </label>
                <span className="flex gap-1">
                  {p.kind === 'computer' && (
                    <button type="button" className="st-btn ghost" onClick={() => void podcast.chooseFolder().then((f) => f && setPlace(p.id, { folder: f }))}>
                      <FolderOpen /> Change folder
                    </button>
                  )}
                  {settings.places.length > 1 && !p.church && (
                    <button type="button" className="st-btn ghost" onClick={() => change({ ...settings, places: settings.places.filter((x) => x.id !== p.id) })}>
                      Remove
                    </button>
                  )}
                </span>
              </span>
              {isSendHost(p.kind) && (
                <HostConnect
                  place={p}
                  kind={p.kind}
                  connected={!!connected[p.kind]}
                  onPlace={(patch) => {
                    // A connection (or disconnection) is for the host: every place there follows
                    const all = 'podcastId' in patch && !patch.podcastId;
                    change({ ...loadPodcast(), places: loadPodcast().places.map((x) => (x.id === p.id || (all && x.kind === p.kind) ? { ...x, ...patch } : x)) });
                  }}
                  onConnected={(on) => setConnected((c) => ({ ...c, [p.kind]: on }))}
                />
              )}
            </div>
          ))}
        </List>
        <div className="grid gap-2" data-add-places>
          <b className="text-[13px]">Add where your podcast is</b>
          <div className="flex flex-wrap gap-2">
            {!settings.places.some((p) => p.kind === 'ours') && (
              <button type="button" className="st-btn soft" onClick={() => change({ ...settings, places: [...settings.places, ourPlace()] })} data-add-place="ours">
                Our podcast
              </button>
            )}
            {HOST_KINDS.map((kind) => (
              <button key={kind} type="button" className="st-btn soft" onClick={() => addPlace(kind)} data-add-place={kind}>
                {kind === 'other' ? 'Another host' : READY_HOSTS[kind].name}
              </button>
            ))}
            <button type="button" className="st-btn soft" onClick={() => addPlace('computer')} data-add-place="computer">
              Another folder
            </button>
          </div>
        </div>
        <Note>
          Apple Podcasts, Spotify, YouTube Music and Amazon Music list your podcast from your host’s feed, so sending it to your host is enough. Buzzsprout, Transistor, Podbean, Captivate and Podigee are sent straight to, as a draft or published, once connected here. No podcast yet? Our podcast is kept for you by Voice Verses Online, listed on all four by its link.
        </Note>
      </Section>
    </div>
  );
}
