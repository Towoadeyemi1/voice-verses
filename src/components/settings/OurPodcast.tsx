import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Check, Copy, ExternalLink, ImagePlus, Loader2, Podcast } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { desktop } from '@/lib/desktop';
import { BOOTH_CHANGED, boothState } from '@/lib/online/boothSync';
import { approveEpisode, changeOurPodcast, feedLink, makeOurPodcast, ourEpisodes, ourPodcast, publicUrl, putCover, takeOffEpisode, type Episode, type OurPodcast } from '@/lib/online/podcast';
import { addLine, coverSquare, coverTooSmall, episodeLine, firstTitle, isEmail, keptLine, LANGUAGES, LISTEN_ORDER, LISTEN_PLACES, listedLine, type ListenPlace } from '@/lib/online/podcastWords';
import { Hint, List, Row, Section } from './kit';

const pill = { marginLeft: 0, fontSize: 13, padding: '4px 10px' } as const;
const plainError = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The picture made square, 1400 to 3000 pixels, as a JPEG */
async function squareCover(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  if (coverTooSmall(bitmap.width, bitmap.height)) throw new Error('That picture is too small to look sharp in podcast apps. Choose one at least 1400 pixels across.');
  const { sx, sy, side, size } = coverSquare(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('The picture couldn’t be read.');
  g.imageSmoothingQuality = 'high';
  g.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture couldn’t be made.'))), 'image/jpeg', 0.9));
}

/**
 * Our podcast (part C3a, 1.19.49; approved mock-up docs/design/where-sermons-go.html, screen 4;
 * D61): the church's own podcast, kept by Voice Verses Online. Its cover and words, where people
 * listen (each added once, step by step, by the podcast's link), the link for the church's app and
 * website, and the latest episodes, each published or waiting to be approved.
 */
export function OurPodcastSection({ author }: { author: string }) {
  const navigate = useNavigate();
  const [booth, setBooth] = useState(boothState);
  const [podcast, setPodcast] = useState<OurPodcast | null | undefined>(undefined);
  const [episodes, setEpisodes] = useState<Episode[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [guide, setGuide] = useState<ListenPlace | null>(null);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [copied, setCopied] = useState('');
  const [removing, setRemoving] = useState('');

  useEffect(() => {
    const changed = () => setBooth(boothState());
    window.addEventListener(BOOTH_CHANGED, changed);
    return () => window.removeEventListener(BOOTH_CHANGED, changed);
  }, []);
  const load = async () => {
    if (!booth) return;
    try {
      const p = await ourPodcast(booth.churchId);
      setPodcast(p);
      setProblem('');
      setEpisodes(p ? await ourEpisodes(p.id) : []);
    } catch (e) {
      setPodcast(null);
      setProblem(plainError(e));
    }
  };
  useEffect(() => void load(), [booth]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = <span className="flex items-center gap-2">Our podcast</span>;

  if (!booth) {
    return (
      <Section title={title} aside="Kept for you by Voice Verses Online" data-our-podcast>
        <List>
          <Row
            title="Connect this computer to Voice Verses Online"
            desc="Our podcast is kept there, with the link Apple Podcasts, Spotify, YouTube Music and Amazon Music read. An admin connects it once."
          >
            <button type="button" className="st-btn soft" onClick={() => navigate('/settings?pane=online')} data-our-connect>
              Connect in Settings → Online
            </button>
          </Row>
        </List>
      </Section>
    );
  }

  if (podcast === undefined) {
    return (
      <Section title={title} data-our-podcast>
        <List>
          <Row lead={<Loader2 className="w-5 h-5 motion-safe:animate-spin" aria-hidden="true" />} title="Opening the church’s podcast…" />
        </List>
      </Section>
    );
  }

  const make = async () => {
    setBusy('make');
    setProblem('');
    try {
      const made = await makeOurPodcast(booth.churchId, { title: firstTitle(booth.churchName), author: author.trim() || booth.churchName });
      setPodcast(made);
      setEpisodes([]);
      setEditing(true);
      toast.success(`“${made.title}” is made`, { description: 'Add its cover and the church office’s email, then send this Sunday’s sermon to it.' });
    } catch (e) {
      setProblem(plainError(e));
    } finally {
      setBusy('');
    }
  };

  if (!podcast) {
    return (
      <Section title={title} data-our-podcast>
        <div className="st-hero plain">
          <span className="st-glyph">
            <Podcast />
          </span>
          <div>
            <h4>No podcast yet? We keep it for you</h4>
            <p className="sub">
              Each sermon goes in after the service, with its welcome and closing. Listed on Apple Podcasts, Spotify, YouTube Music and Amazon Music, and in your church app and website by its link.
            </p>
          </div>
          <button type="button" className="st-btn primary" onClick={() => void make()} disabled={!!busy} data-make-podcast>
            {busy === 'make' ? 'Making it…' : 'Make our podcast'}
          </button>
        </div>
        {problem && (
          <p className="st-field-problem" role="alert">
            {problem}
          </p>
        )}
      </Section>
    );
  }

  const link = feedLink(podcast.code);
  // A branch's booth sends; the main church (or a booth at no branch) approves (D62)
  const approves = !booth.branchId || !!booth.branchIsMain;
  const published = (episodes ?? []).filter((e) => e.state === 'published').length;
  const cover = publicUrl(podcast.coverPath);
  const copy = async (what: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      toast.success('Copied', { description: value });
    } catch {
      toast.error('That couldn’t be copied. Select it and copy it yourself.');
    }
  };
  const markListed = async (k: ListenPlace, on: boolean) => {
    const listed = { ...podcast.listed };
    if (on) listed[k] = { at: new Date().toISOString().slice(0, 10) };
    else delete listed[k];
    try {
      await changeOurPodcast(podcast.id, { listed });
      setPodcast({ ...podcast, listed });
      setGuide(null);
    } catch (e) {
      toast.error('That couldn’t be saved', { description: plainError(e) });
    }
  };
  const approve = async (e: Episode) => {
    setBusy(e.id);
    try {
      await approveEpisode(e.id);
      toast.success(`“${e.title}” is published`, { description: 'Podcast apps fetch it within the hour.' });
      await load();
    } catch (err) {
      toast.error('It couldn’t be approved', { description: plainError(err) });
    } finally {
      setBusy('');
    }
  };
  const takeOff = async (e: Episode) => {
    setBusy(e.id);
    try {
      await takeOffEpisode(e);
      setRemoving('');
      toast.success(`“${e.title}” is taken off the podcast`, { description: 'Podcast apps drop it the next time they look. The copy on this computer stays.' });
      await load();
    } catch (err) {
      toast.error('It couldn’t be taken off', { description: plainError(err) });
    } finally {
      setBusy('');
    }
  };

  return (
    <Section title={title} aside="Kept for you by Voice Verses Online" data-our-podcast>
      <div className="flex flex-wrap items-center gap-4" data-our-head>
        {cover ? (
          <img src={cover} alt="The podcast’s cover" className="w-24 h-24 rounded-2xl object-cover flex-none" data-our-cover />
        ) : (
          <span className="w-24 h-24 rounded-2xl grid place-items-center text-4xl font-extrabold flex-none bg-[var(--s-accent-soft)] text-[var(--s-accent)]" aria-hidden="true">
            {podcast.title.trim().charAt(0).toUpperCase() || 'P'}
          </span>
        )}
        <span className="min-w-0 grid gap-1">
          <b className="text-[19px] leading-tight break-words" data-our-title>
            {podcast.title}
          </b>
          <span className="text-[13px] text-[var(--s-ink-2)]">{keptLine(published)}</span>
        </span>
        <button type="button" className="st-btn soft" style={{ marginLeft: 'auto' }} onClick={() => setEditing((on) => !on)} aria-expanded={editing} data-change-podcast>
          Change the cover and words
        </button>
      </div>

      {editing && (
        <PodcastWords
          podcast={podcast}
          churchId={booth.churchId}
          onSaved={(p) => (setPodcast(p), setEditing(false))}
          onCover={(coverPath) => setPodcast((p) => (p ? { ...p, coverPath } : p))}
          onCancel={() => setEditing(false)}
        />
      )}

      <div className="grid gap-5 items-start" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))' }}>
        <div className="grid gap-2.5 min-w-0">
          <b className="text-[15px]">Where people listen</b>
          <List label="Where people listen">
            {LISTEN_ORDER.map((k, i) => {
              const listed = podcast.listed[k];
              const open = guide === k;
              return (
                <div key={k} data-listen={k}>
                  <Row
                    lead={
                      <span
                        className={`st-st ${listed ? 'ok' : ''}`}
                        style={listed ? undefined : { background: 'var(--s-accent-soft)', color: 'var(--s-accent)', fontWeight: 800, fontSize: 13 }}
                        aria-hidden="true"
                      >
                        {listed ? <Check /> : i + 1}
                      </span>
                    }
                    title={LISTEN_PLACES[k].name}
                    desc={listed ? listedLine(listed.at) : addLine(k)}
                  >
                    {listed ? (
                      <span className="st-pill accent" style={pill}>
                        ✓ Listed
                      </span>
                    ) : (
                      <button type="button" className="st-btn soft" onClick={() => setGuide(open ? null : k)} aria-expanded={open} data-add-listen={k}>
                        Add it
                      </button>
                    )}
                  </Row>
                  {open && (
                    <ListenSteps
                      place={k}
                      link={link}
                      email={podcast.ownerEmail}
                      episodes={published}
                      copied={copied === 'link'}
                      onCopy={() => void copy('link', link)}
                      onListed={() => void markListed(k, true)}
                      onEmail={() => (setGuide(null), setEditing(true))}
                    />
                  )}
                </div>
              );
            })}
            <Row
              lead={
                <span className="st-st ok" aria-hidden="true">
                  <Check />
                </span>
              }
              title="Your church app and website"
              desc="Through the podcast’s link below"
            >
              <button type="button" className="st-btn ghost" onClick={() => void copy('link', link)} data-copy-feed>
                <Copy /> {copied === 'link' ? 'Copied' : 'Copy the link'}
              </button>
            </Row>
          </List>
          <div className="st-addr" data-feed-link>
            {link}
          </div>
          {LISTEN_ORDER.some((k) => podcast.listed[k]) && (
            <details className="text-[13px] text-[var(--s-ink-2)]">
              <summary className="cursor-pointer min-h-[36px] flex items-center font-semibold">Marked listed by mistake?</summary>
              <div className="flex flex-wrap gap-2 pt-1">
                {LISTEN_ORDER.filter((k) => podcast.listed[k]).map((k) => (
                  <button key={k} type="button" className="st-btn ghost" onClick={() => void markListed(k, false)} data-unlist={k}>
                    {LISTEN_PLACES[k].name} isn’t listed
                  </button>
                ))}
              </div>
            </details>
          )}
        </div>

        <div className="grid gap-2.5 min-w-0">
          <b className="text-[15px]">Latest</b>
          <List plain label="Latest episodes">
            {episodes === null && <Row title="Looking…" />}
            {episodes?.length === 0 && <Row title="No episodes yet" desc="After the service, press Send with Our podcast ticked. Each sermon goes in with its welcome and closing." />}
            {(episodes ?? []).slice(0, 12).map((e) => (
              <Row key={e.id} title={<span className="break-words">{e.title}</span>} desc={episodeLine(e)} data-episode={e.title}>
                <span className="flex flex-wrap items-center justify-end gap-1">
                  {e.state === 'published' ? (
                    <span className="st-pill accent" style={pill}>
                      ✓ Published
                    </span>
                  ) : approves ? (
                    <button type="button" className="st-btn soft" onClick={() => void approve(e)} disabled={busy === e.id} data-approve={e.title}>
                      Approve
                    </button>
                  ) : (
                    <span className="st-pill warn" style={pill} data-waiting={e.title}>
                      Waits for the main church
                    </span>
                  )}
                  {removing === e.id ? (
                    <>
                      <button type="button" className="st-btn soft" onClick={() => void takeOff(e)} disabled={busy === e.id} data-take-off-yes>
                        Take it off for good
                      </button>
                      <button type="button" className="st-btn ghost" onClick={() => setRemoving('')}>
                        Keep it
                      </button>
                    </>
                  ) : (
                    <button type="button" className="st-btn ghost" onClick={() => setRemoving(e.id)} data-take-off={e.title}>
                      Take it off
                    </button>
                  )}
                </span>
              </Row>
            ))}
          </List>
        </div>
      </div>
      {problem && (
        <p className="st-field-problem" role="alert">
          {problem}
        </p>
      )}
    </Section>
  );
}

/** Adding the podcast to one app, step by step, once */
function ListenSteps({
  place,
  link,
  email,
  episodes,
  copied,
  onCopy,
  onListed,
  onEmail,
}: {
  place: ListenPlace;
  link: string;
  email: string;
  episodes: number;
  copied: boolean;
  onCopy: () => void;
  onListed: () => void;
  onEmail: () => void;
}) {
  const g = LISTEN_PLACES[place];
  const open = () => (desktop?.podcast?.openPage ? void desktop.podcast.openPage(g.url) : void window.open(g.url, '_blank', 'noopener'));
  return (
    <div className="grid gap-3 rounded-xl p-3 mt-1 mb-2 bg-[var(--s-fill)]" data-listen-steps={place}>
      {!email && (
        <p className="m-0 text-[13px] text-[var(--s-ink)]" role="note">
          First give the podcast an email: {g.name} sends a code to it to check the podcast is yours.{' '}
          <button type="button" className="underline underline-offset-2 font-semibold min-h-[36px]" onClick={onEmail}>
            Add the email
          </button>
        </p>
      )}
      {episodes === 0 && <p className="m-0 text-[13px] text-[var(--s-ink)]">It needs one episode in it first: send this Sunday’s sermon, then add it.</p>}
      <ol className="m-0 pl-5 grid gap-1.5 text-[13px] text-[var(--s-ink-2)]">
        {g.steps.map((s) => (
          <li key={s}>{s.replace('the podcast’s address', email ? email : 'the podcast’s email')}</li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="st-btn soft" onClick={onCopy} data-listen-copy>
          <Copy /> {copied ? 'Copied the link' : 'Copy the podcast’s link'}
        </button>
        <button type="button" className="st-btn soft" onClick={open} data-listen-open>
          <ExternalLink /> Open {g.name}
        </button>
        <button type="button" className="st-btn primary" onClick={onListed} data-listen-done={place}>
          <Check /> It’s listed
        </button>
      </div>
    </div>
  );
}

/** The cover and words, as podcast apps show them */
function PodcastWords({
  podcast,
  churchId,
  onSaved,
  onCover,
  onCancel,
}: {
  podcast: OurPodcast;
  churchId: string;
  onSaved: (p: OurPodcast) => void;
  onCover: (path: string) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(podcast.title);
  const [author, setAuthor] = useState(podcast.author);
  const [description, setDescription] = useState(podcast.description);
  const [email, setEmail] = useState(podcast.ownerEmail);
  const [language, setLanguage] = useState(podcast.language);
  const [coverPath, setCoverPath] = useState(podcast.coverPath);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const emailWrong = !!email.trim() && !isEmail(email);
  const languages = LANGUAGES.some((l) => l.code === language) ? LANGUAGES : [{ code: language, name: language }, ...LANGUAGES];

  const chooseCover = async (f: File | undefined) => {
    if (!f) return;
    setBusy('cover');
    setProblem('');
    try {
      const jpeg = await squareCover(f);
      const path = await putCover(churchId, { ...podcast, coverPath }, jpeg);
      setCoverPath(path);
      onCover(path);
    } catch (e) {
      setProblem(plainError(e));
    } finally {
      setBusy('');
    }
  };
  const save = async () => {
    if (!title.trim() || !author.trim() || emailWrong) return;
    setBusy('save');
    setProblem('');
    try {
      await changeOurPodcast(podcast.id, { title, author, description, ownerEmail: email, language });
      onSaved({ ...podcast, title: title.trim(), author: author.trim(), description, ownerEmail: email.trim(), language, coverPath });
      toast.success('Saved', { description: 'Podcast apps show the change the next time they look, usually within a day.' });
    } catch (e) {
      setProblem(plainError(e));
    } finally {
      setBusy('');
    }
  };
  const cover = publicUrl(coverPath);

  return (
    <div className="grid gap-4 rounded-2xl p-4 bg-[var(--s-fill)]" data-podcast-words>
      <div className="flex flex-wrap items-center gap-4">
        {cover ? (
          <img src={cover} alt="The podcast’s cover" className="w-28 h-28 rounded-2xl object-cover flex-none" />
        ) : (
          <span className="w-28 h-28 rounded-2xl grid place-items-center text-[13px] text-center p-2 flex-none bg-[var(--s-fill-2)] text-[var(--s-ink-2)]">No cover yet</span>
        )}
        <span className="grid gap-2 min-w-0" style={{ flex: '1 1 240px' }}>
          <b className="text-[15px]">The cover</b>
          <span className="text-[13px] text-[var(--s-ink-2)]">
            A square picture podcast apps show beside every sermon. Any picture works: its middle square is used, made 1400 to 3000 pixels across as they ask.
          </span>
          <span>
            <button type="button" className="st-btn soft" onClick={() => file.current?.click()} disabled={!!busy} data-choose-cover>
              {busy === 'cover' ? <Loader2 className="motion-safe:animate-spin" /> : <ImagePlus />} {busy === 'cover' ? 'Putting it up…' : cover ? 'Choose another picture' : 'Choose a picture'}
            </button>
            <input
              ref={file}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void chooseCover(e.target.files?.[0]).finally(() => (e.target.value = ''))}
              data-cover-file
            />
          </span>
        </span>
      </div>
      <label className="grid gap-1.5 text-[13px] font-semibold">
        The podcast’s name
        <input className="st-input max-w-full" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} data-podcast-title />
      </label>
      <label className="grid gap-1.5 text-[13px] font-semibold">
        Who it is from
        <input className="st-input max-w-full" value={author} onChange={(e) => setAuthor(e.target.value)} maxLength={120} placeholder="Grace Chapel" data-podcast-from />
      </label>
      <label className="grid gap-1.5 text-[13px] font-semibold">
        What it is, for people finding it
        <textarea
          className="st-input max-w-full min-h-[96px] py-2"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={4000}
          placeholder="Sunday sermons from Grace Chapel: the Bible preached plainly, for every day of the week."
          data-podcast-description
        />
      </label>
      <label className="grid gap-1.5 text-[13px] font-semibold">
        The podcast’s email
        <input
          className="st-input max-w-full"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="office@gracechapel.org"
          aria-invalid={emailWrong}
          data-podcast-email
        />
        <span className="font-normal text-[var(--s-ink-2)]">
          Apple, Spotify, YouTube and Amazon send a code to it to check the podcast is yours. It is in the podcast’s link for anyone to read, so use the church office’s address, not a personal one.
        </span>
        {emailWrong && <span className="st-field-problem">That doesn’t look like an email address.</span>}
      </label>
      <label className="grid gap-1.5 text-[13px] font-semibold">
        The language it is preached in
        <Select value={language} onValueChange={setLanguage}>
          <SelectTrigger className="st-select-trigger w-[240px]" aria-label="The language it is preached in" data-podcast-language>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {languages.map((l) => (
              <SelectItem key={l.code} value={l.code}>
                {l.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <Hint>Listed under Religion & Spirituality, Christianity, as a clean podcast.</Hint>
      {problem && (
        <p className="st-field-problem" role="alert">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="st-btn primary" onClick={() => void save()} disabled={!!busy || !title.trim() || !author.trim() || emailWrong} data-save-podcast>
          {busy === 'save' ? 'Saving…' : 'Save'}
        </button>
        <button type="button" className="st-btn ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
