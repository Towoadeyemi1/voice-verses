import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Check, Copy, Globe, Loader2, Pencil, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Section } from '@/components/shell/AppShell';
import { desktop } from '@/lib/desktop';
import { DAY_NAMES, type DevotionalDay } from '@/ai/sermonWriter';
import { type Chapter, type Notes, type Review } from '@/lib/afterService';
import type { RecordingMark, TranscriptLine } from '@/speech/sermonRecording';
import { loadPodcast } from '@/lib/podcastPlaces';
import { BOOTH_CHANGED, boothState } from '@/lib/online/boothSync';
import { churchPage, pageLink, publishWeek, type ChurchPage } from '@/lib/online/members';
import { DAY_ART } from '@/lib/online/dayArt';
import { clipAt, clockOf, CLIP_SECONDS, daysToPublish, minutes, publishWords, versesPerChapter, weekChecked } from '@/lib/online/memberWords';

const field = 'w-full rounded-[10px] bg-background px-3 py-2 text-[15px] leading-relaxed shadow-[inset_0_0_0_1px_hsl(var(--border))]';

function Chip({ on }: { on: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-semibold ${on ? 'bg-[hsl(var(--success)/0.16)] text-[hsl(142_70%_62%)]' : 'bg-[hsl(var(--warning)/0.16)] text-[hsl(38_92%_62%)]'}`}
    >
      {on ? (
        <>
          <Check className="w-3.5 h-3.5" aria-hidden="true" /> Checked
        </>
      ) : (
        'To check'
      )}
    </span>
  );
}

/**
 * Publish the week (After the service, 1.19.48, approved mock-up docs/design/sunday-week.html; D60):
 * the sermon becomes the members' week. The sermon itself (its sound, chapters, notes and
 * transcript) and each day of the devotional Write with AI drafted, checked one by one, then sent to
 * the church's page in Voice Verses Online: the sermon now, each checked day on its morning.
 */
export function PublishWeek({
  recordingId,
  trim,
  review,
  onReview,
  chapters,
  notes,
  lines,
  marks,
  preachedAt,
  playFrom,
}: {
  recordingId: string;
  trim: { from: number; to: number };
  review: Review;
  onReview: (change: Partial<Review>) => void;
  chapters: Chapter[];
  notes: Notes;
  lines: TranscriptLine[];
  marks: RecordingMark[];
  preachedAt: string;
  playFrom: (at: number) => void;
}) {
  const navigate = useNavigate();
  const [booth, setBooth] = useState(boothState);
  const [page, setPage] = useState<ChurchPage | null>(null);
  const [chosen, setChosen] = useState<number>(0);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const changed = () => setBooth(boothState());
    window.addEventListener(BOOTH_CHANGED, changed);
    return () => window.removeEventListener(BOOTH_CHANGED, changed);
  }, []);
  useEffect(() => {
    if (!booth) return;
    let live = true;
    churchPage(booth.churchId)
      .then((p) => live && setPage(p))
      .catch(() => live && setPage(null));
    return () => {
      live = false;
    };
  }, [booth]);

  const days = useMemo(() => review.writing?.days ?? [], [review.writing?.days]);
  const seconds = Math.max(1, trim.to - trim.from);
  const checked = weekChecked(!!review.episodeChecked, days);
  const morning = page?.morning ?? '06:00';
  const time = morning.replace(/^0(\d)/, '$1');
  const day = chosen > 0 ? days[chosen - 1] : null;
  const dayClip = day ? clipAt(day.reference, marks, trim) : null;

  const setDay = (i: number, change: Partial<DevotionalDay>) =>
    review.writing && onReview({ writing: { ...review.writing, days: review.writing.days.map((d, j) => (j === i ? { ...d, ...change } : d)) } });

  if (!booth) {
    return (
      <Section
        title={
          <span className="flex items-center gap-2">
            <Globe className="w-[18px] h-[18px] text-primary" aria-hidden="true" />
            The week it becomes
          </span>
        }
        description="Put this sermon on your church’s page, with a devotional for each morning of the week. Members open it on their phone, with no app store and no account."
      >
        <div className="flex flex-wrap items-center gap-3">
          <p className="m-0 text-sm text-muted-foreground">This computer isn’t connected to Voice Verses Online.</p>
          <Button variant="secondary" onClick={() => navigate('/settings?pane=online')} data-publish-connect>
            Connect in Settings → Online
          </Button>
        </div>
      </Section>
    );
  }

  const publish = async () => {
    const podcast = desktop?.podcast;
    if (!podcast?.read) {
      toast.error('Update Voice Verses to publish sermons', { description: 'This version can’t put a sermon’s sound online.' });
      return;
    }
    try {
      setBusy('Making the sermon’s sound…');
      const made = await podcast.make({ id: recordingId, from: trim.from, to: trim.to, title: review.title, artist: loadPodcast().author, date: preachedAt.slice(0, 10), chapters });
      const mp3 = await podcast.read(made.file);
      const sermonId = await publishWeek(
        {
          churchId: booth.churchId,
          sourceId: recordingId,
          title: review.title,
          preacher: loadPodcast().author ?? '',
          preachedAt,
          seconds,
          description: review.description,
          chapters: versesPerChapter(chapters, marks, trim),
          notes,
          transcript: lines.map((l) => ({ at: Math.max(0, l.at - trim.from), text: l.text })),
          mp3: new Uint8Array(mp3),
          days: daysToPublish(days, new Date(preachedAt), marks, trim),
        },
        (step) => setBusy(step === 'sound' ? 'Putting up the sermon’s sound…' : step === 'sermon' ? 'Publishing the sermon…' : 'Publishing the week…'),
      );
      const sent = days.filter((d) => d.checked).length;
      onReview({ published: { at: new Date().toISOString(), sermonId, days: sent } });
      toast.success('Published to your church’s page', {
        description: sent ? `The sermon is there now; ${sent} ${sent === 1 ? 'day comes' : 'days come'} at ${time} on ${sent === 1 ? 'its' : 'their'} morning.` : 'The sermon is there now.',
      });
    } catch (e) {
      toast.error('The week couldn’t be published', { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  const link = page ? pageLink(page.code) : '';

  return (
    <Section
      title={
        <span className="flex items-center gap-2">
          <Globe className="w-[18px] h-[18px] text-primary" aria-hidden="true" />
          The week it becomes
        </span>
      }
      description={`What ${booth.churchName}’s members get on their phone: this sermon by its points, and a devotional each morning. Check each one, then publish.`}
      actions={
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 text-sm text-muted-foreground" data-week-checked>
            <span className="h-2 w-24 rounded-full bg-muted overflow-hidden" aria-hidden="true">
              <span className="block h-full bg-[hsl(var(--success))]" style={{ width: `${(checked.done / checked.total) * 100}%` }} />
            </span>
            {checked.words}
          </span>
          <Button onClick={() => void publish()} disabled={!!busy || !review.episodeChecked} title={review.episodeChecked ? undefined : 'Check the sermon first'} data-publish-week>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
            {review.published ? 'Publish again' : 'Publish the week'}
          </Button>
        </div>
      }
    >
      <div className="grid gap-4">
        {busy && (
          <p className="m-0 text-sm text-muted-foreground" role="status">
            {busy}
          </p>
        )}
        <p className="m-0 text-sm text-muted-foreground" data-publish-words>
          {review.published
            ? `Published ${new Date(review.published.at).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' })}. Publishing again replaces it.`
            : publishWords(days.filter((d) => d.checked).length, days.length, morning, !!page?.open)}
          {page && (
            <>
              {' '}
              <button
                type="button"
                className="underline underline-offset-2 font-semibold text-foreground min-h-[36px]"
                onClick={() => void navigator.clipboard?.writeText(link).then(() => toast.success('The link to your church’s page is copied'))}
                data-copy-page-link
              >
                <Copy className="inline w-3.5 h-3.5 mr-1" aria-hidden="true" />
                Copy the link to your church’s page
              </button>
            </>
          )}
        </p>

        <span className="text-[13px] font-bold uppercase tracking-[0.06em] text-muted-foreground">The week it becomes · choose a day</span>
        <div className="grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(150px,1fr))]" data-week-strip>
          <button
            type="button"
            onClick={() => (setChosen(0), setEditing(false))}
            aria-pressed={chosen === 0}
            className={`flex flex-col text-left rounded-xl overflow-hidden bg-muted/40 ${chosen === 0 ? 'ring-2 ring-primary' : ''}`}
            data-week-day="0"
          >
            <span className="block px-3 pt-3 pb-2.5 text-white" style={{ background: DAY_ART[0] }}>
              <b className="block text-[13px] tracking-[0.06em] uppercase">Now</b>
              <span className="block text-[13px]">The sermon</span>
            </span>
            <span className="grid gap-1 p-3">
              <b className="text-[15px] leading-snug">{review.title || 'The sermon'}</b>
              <span className="text-[13px] text-muted-foreground">
                {minutes(seconds)} · {chapters.length ? `${chapters.length} chapters` : 'one part'}
              </span>
              <Chip on={!!review.episodeChecked} />
            </span>
          </button>
          {days.map((d, i) => (
            <button
              key={d.day}
              type="button"
              onClick={() => (setChosen(i + 1), setEditing(false))}
              aria-pressed={chosen === i + 1}
              className={`flex flex-col text-left rounded-xl overflow-hidden bg-muted/40 ${chosen === i + 1 ? 'ring-2 ring-primary' : ''}`}
              data-week-day={d.day}
            >
              <span className="block px-3 pt-3 pb-2.5 text-white" style={{ background: DAY_ART[d.day] ?? DAY_ART[1] }}>
                <b className="block text-[13px] tracking-[0.06em] uppercase">{DAY_NAMES[d.day - 1] ?? `Day ${d.day}`}</b>
                <span className="block text-[13px]">{time} · devotional</span>
              </span>
              <span className="grid gap-1 p-3">
                <b className="text-[15px] leading-snug">{d.title}</b>
                {d.reference && <span className="text-[13px] text-muted-foreground">{d.reference}</span>}
                <Chip on={!!d.checked} />
              </span>
            </button>
          ))}
        </div>
        {!days.length && <p className="m-0 text-sm text-muted-foreground">Write the week’s devotional with AI (below) to add a day for each morning. Or publish the sermon by itself.</p>}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] items-start">
          {chosen === 0 || !day ? (
            <div className="rounded-xl bg-muted/40 p-4 grid gap-3" data-week-sermon>
              <span className="text-[13px] font-bold uppercase tracking-[0.06em] text-muted-foreground">The sermon · now</span>
              <h3 className="m-0 text-xl font-semibold">{review.title || 'The sermon'}</h3>
              <p className="m-0 text-sm text-muted-foreground">
                {minutes(seconds)}. Its sound between the handles above, {chapters.length ? `with ${chapters.length} chapters by its points` : 'in one part'}, its notes ({notes.points.length} points,{' '}
                {notes.scriptures.length} scriptures) and the transcript. The title and description are the episode’s, above.
              </p>
              {chapters.length > 0 && (
                <ul className="m-0 p-0 list-none grid gap-1">
                  {versesPerChapter(chapters, marks, trim).map((c) => (
                    <li key={`${c.at}${c.title}`} className="flex gap-3 text-[15px]">
                      <span className="tabular-nums text-muted-foreground w-14">{clockOf(c.at)}</span>
                      <span className="flex-1">{c.title}</span>
                      {c.verses ? (
                        <span className="text-[13px] text-muted-foreground">
                          {c.verses} {c.verses === 1 ? 'verse' : 'verses'}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant={review.episodeChecked ? 'secondary' : 'default'}
                  onClick={() => onReview({ episodeChecked: !review.episodeChecked })}
                  aria-pressed={!!review.episodeChecked}
                  data-week-looks-good="0"
                >
                  <Check className="w-4 h-4" aria-hidden="true" /> {review.episodeChecked ? 'Checked' : 'Looks good'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-muted/40 p-4 grid gap-3" data-week-edit={day.day}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
                  {DAY_NAMES[day.day - 1]} · Day {day.day} of {days.length}
                </span>
                {dayClip !== null && (
                  <button
                    type="button"
                    onClick={() => playFrom(trim.from + dayClip)}
                    className="inline-flex items-center gap-1 rounded-full bg-primary/15 text-primary px-2.5 min-h-[30px] text-[13px] font-semibold"
                  >
                    <Play className="w-3 h-3" aria-hidden="true" /> from {clockOf(dayClip)}
                  </button>
                )}
                {day.reference && <span className="rounded-full bg-muted px-2.5 py-1 text-[13px] font-semibold">{day.verse ? `${day.reference} as the booth showed it` : day.reference}</span>}
              </div>
              {editing ? (
                <>
                  <label className="grid gap-1 text-sm font-semibold">
                    Title
                    <input value={day.title} onChange={(e) => setDay(chosen - 1, { title: e.target.value, checked: false })} className={field} data-week-title />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">
                    The thought
                    <textarea value={day.thought} rows={5} onChange={(e) => setDay(chosen - 1, { thought: e.target.value, checked: false })} className={field} data-week-thought />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">
                    One thing today
                    <textarea value={day.today} rows={2} onChange={(e) => setDay(chosen - 1, { today: e.target.value, checked: false })} className={field} />
                  </label>
                </>
              ) : (
                <>
                  <h3 className="m-0 text-xl font-semibold">{day.title}</h3>
                  {day.verse && <p className="m-0 font-serif text-[19px] leading-relaxed">{day.verse.replace(/[{}]/g, '')}</p>}
                  <p className="m-0 text-[15px] leading-relaxed whitespace-pre-line">{day.thought}</p>
                  {day.today && (
                    <p className="m-0 text-[15px] leading-relaxed">
                      <b>One thing today:</b> {day.today}
                    </p>
                  )}
                </>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={day.checked ? 'secondary' : 'default'}
                  onClick={() => (setDay(chosen - 1, { checked: !day.checked }), setEditing(false))}
                  aria-pressed={!!day.checked}
                  data-week-looks-good={day.day}
                >
                  <Check className="w-4 h-4" aria-hidden="true" /> {day.checked ? 'Checked' : 'Looks good'}
                </Button>
                <Button variant="secondary" onClick={() => setEditing(!editing)} data-week-edit-button>
                  <Pencil className="w-4 h-4" aria-hidden="true" /> {editing ? 'Done editing' : 'Edit'}
                </Button>
                <span className="text-[13px] text-muted-foreground">
                  Written only from this sermon; {dayClip !== null ? '▶ plays the moment it came from.' : 'its scripture wasn’t on the screens, so there is no moment to hear.'}
                </span>
              </div>
            </div>
          )}

          <PhonePreview
            day={chosen === 0 ? null : day}
            total={days.length}
            title={review.title}
            seconds={seconds}
            chapters={chapters.length}
            clip={dayClip}
            time={time}
            onHear={(at) => playFrom(trim.from + at)}
          />
        </div>
      </div>
    </Section>
  );
}

/** What members see on their phone that morning */
function PhonePreview({
  day,
  total,
  title,
  seconds,
  chapters,
  clip,
  time,
  onHear,
}: {
  day: DevotionalDay | null;
  total: number;
  title: string;
  seconds: number;
  chapters: number;
  clip: number | null;
  time: string;
  onHear: (at: number) => void;
}) {
  return (
    <div className="rounded-[34px] p-2.5 bg-[#09080b] shadow-[0_0_0_1px_hsl(var(--border))] justify-self-center w-full max-w-[300px]" data-week-phone>
      <div className="rounded-[26px] overflow-hidden bg-[#161518] text-[#f4f1f6] min-h-[440px] grid grid-rows-[auto_1fr]">
        <div className="px-4 pt-14 pb-4 text-white" style={{ background: day ? (DAY_ART[day.day] ?? DAY_ART[1]) : DAY_ART[0] }}>
          <small className="block text-[13px] font-bold uppercase tracking-[0.06em]">{day ? `${DAY_NAMES[day.day - 1]} · Day ${day.day}` : 'Sermons'}</small>
          <b className="block text-[21px] leading-tight mt-1">{day ? day.title : title || 'The sermon'}</b>
        </div>
        <div className="p-4 grid gap-3 content-start">
          {day ? (
            <>
              <span className="flex gap-1.5" aria-hidden="true">
                {Array.from({ length: total }, (_, i) => (
                  <i key={i} className={`block w-2 h-2 rounded-full ${i + 1 < day.day ? 'bg-[#30d158]' : i + 1 === day.day ? 'bg-[#f0b44a]' : 'bg-white/20'}`} />
                ))}
              </span>
              {day.verse && (
                <span className="font-serif text-[17px] leading-snug">
                  {day.verse.replace(/[{}]/g, '').slice(0, 140)}
                  {day.verse.length > 140 ? '…' : ''}
                </span>
              )}
              {clip !== null && (
                <button type="button" onClick={() => onHear(clip)} className="flex items-center gap-3 rounded-2xl bg-white/10 p-2.5 text-left min-h-[44px]">
                  <span className="grid place-items-center w-9 h-9 rounded-full bg-[#f0b44a] text-[#2a1d04]">
                    <Play className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <b className="text-[13.5px]">Hear Pastor say it · 0:{CLIP_SECONDS}</b>
                </button>
              )}
              <span className="text-[13.5px] text-[#b2abb7]">
                What members see on {DAY_NAMES[day.day - 1]} at {time}, on your church’s page.
              </span>
            </>
          ) : (
            <>
              <span className="text-[13.5px] text-[#b2abb7]">
                {minutes(seconds)} · {chapters ? `${chapters} chapters` : 'one part'}
              </span>
              <span className="flex items-center gap-3 rounded-2xl bg-white/10 p-2.5">
                <span className="grid place-items-center w-9 h-9 rounded-full bg-[#f0b44a] text-[#2a1d04]">
                  <Play className="w-4 h-4" aria-hidden="true" />
                </span>
                <b className="text-[13.5px]">Listen from any point</b>
              </span>
              <span className="text-[13.5px] text-[#b2abb7]">What members see in Sermons from the moment you publish.</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
