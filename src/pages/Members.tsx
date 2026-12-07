import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Check, Pause, Play, Share2 } from 'lucide-react';
import { Loading, Problem } from '@/components/states';
import { onlineConfig } from '@/lib/online/client';
import { audioUrl, loadPage, loadSermon } from '@/lib/online/members';
import {
  chapterAt,
  CLIP_SECONDS,
  clockOf,
  dateWords,
  dayLabel,
  dayName,
  doneDays,
  LAST_PAGE_KEY,
  markDone,
  minutes,
  nextLine,
  quoteText,
  versesWords,
  type FullSermon,
  type MembersPage,
  type PageDay,
  type PageSermon,
} from '@/lib/online/memberWords';
import { DAY_ART } from '@/lib/online/dayArt';
import '@/components/settings/settings.css';
import '@/components/online/online.css';
import '@/components/members/members.css';

/**
 * The church's page for members (approved mock-up docs/design/members-app.html, D60): This week's
 * devotional, every sermon by its points, and Serving for those who serve. Opened from the church's
 * link or QR code, added to the home screen, with no app store and no account.
 */
const Members = () => {
  const { code = '' } = useParams();
  const [page, setPage] = useState<MembersPage | null | undefined>(undefined);
  const [problem, setProblem] = useState('');

  const load = useCallback(() => {
    setProblem('');
    loadPage(code)
      .then((p) => {
        setPage(p);
        if (p) {
          try {
            localStorage.setItem(LAST_PAGE_KEY, code);
          } catch {
            // a private window
          }
        }
      })
      .catch((e) => setProblem(e instanceof Error ? e.message : String(e)));
  }, [code]);
  useEffect(() => {
    if (onlineConfig()) load();
  }, [load]);
  useEffect(() => {
    if (page) document.title = page.church.name;
  }, [page]);
  useHomeScreenManifest(page?.church.name ?? null, code);

  if (!onlineConfig())
    return (
      <Shell>
        <Problem title="This page isn’t open yet" text="Ask your church for its link again, or try later." />
      </Shell>
    );
  if (problem)
    return (
      <Shell>
        <Problem title="The church’s page couldn’t be opened" text={problem} action={{ label: 'Try again', onClick: load }} />
      </Shell>
    );
  if (page === undefined)
    return (
      <Shell>
        <Loading label="Opening your church’s page" />
      </Shell>
    );
  if (page === null)
    return (
      <Shell>
        <Problem title="This link doesn’t open a church’s page" text="The page may be closed for now, or the link has changed. Ask your church for its link again." />
      </Shell>
    );

  return (
    <Shell church={page.church.name} code={code}>
      <Routes>
        <Route index element={<ThisWeek page={page} code={code} />} />
        <Route path="day/:n" element={<ThisWeek page={page} code={code} />} />
        <Route path="sermons" element={<SermonList page={page} code={code} />} />
        <Route path="s/:id" element={<SermonPage page={page} code={code} />} />
      </Routes>
    </Shell>
  );
};

export default Members;

function Shell({ church, code, children }: { church?: string; code?: string; children: React.ReactNode }) {
  const { pathname } = useLocation();
  const base = code ? `/c/${code}` : '';
  const on = (to: string) => (to === base ? pathname === base || pathname.startsWith(`${base}/day`) : pathname.startsWith(to) || (to.endsWith('/sermons') && pathname.startsWith(`${base}/s/`)));
  return (
    <div className="vvs mb-app" data-members-app>
      <main className="mb-main">{children}</main>
      {code && (
        <nav className="mb-nav" aria-label={church ?? 'Your church'}>
          <Link to={base} aria-current={on(base) ? 'page' : undefined} data-members-tab="week">
            This week
          </Link>
          <Link to={`${base}/sermons`} aria-current={on(`${base}/sermons`) ? 'page' : undefined} data-members-tab="sermons">
            Sermons
          </Link>
          <Link to="/online" data-members-tab="serving">
            Serving
          </Link>
        </nav>
      )}
    </div>
  );
}

// ---- Adding the page to the home screen

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let waitingPrompt: InstallPrompt | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    waitingPrompt = e as InstallPrompt;
  });
}
const standalone = () => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
const HOME_KEY = 'voice-verses-members-home-done';

/** The home-screen app opens on this church's page, with its name */
function useHomeScreenManifest(name: string | null, code: string) {
  useEffect(() => {
    if (!name) return;
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]') ?? Object.assign(document.createElement('link'), { rel: 'manifest' });
    const before = link.getAttribute('href');
    const here = `${location.origin}${location.pathname}`;
    const manifest = {
      name,
      short_name: name.length > 12 ? name.split(/\s+/)[0].slice(0, 12) : name,
      start_url: `${here}#/c/${code}`,
      scope: here,
      display: 'standalone',
      background_color: '#161518',
      theme_color: '#161518',
      icons: [
        { src: `${here}pwa-192x192.png`, sizes: '192x192', type: 'image/png' },
        { src: `${here}pwa-512x512.png`, sizes: '512x512', type: 'image/png' },
      ],
    };
    link.setAttribute('href', `data:application/manifest+json,${encodeURIComponent(JSON.stringify(manifest))}`);
    if (!link.parentNode) document.head.append(link);
    return () => {
      if (before) link.setAttribute('href', before);
    };
  }, [name, code]);
}

function AddToHome({ church }: { church: string }) {
  const [shown, setShown] = useState(() => {
    try {
      return !standalone() && localStorage.getItem(HOME_KEY) !== '1';
    } catch {
      return !standalone();
    }
  });
  const [how, setHow] = useState(false);
  if (!shown) return null;
  const done = () => {
    setShown(false);
    try {
      localStorage.setItem(HOME_KEY, '1');
    } catch {
      // a private window
    }
  };
  const add = async () => {
    if (waitingPrompt) {
      await waitingPrompt.prompt();
      const { outcome } = await waitingPrompt.userChoice;
      waitingPrompt = null;
      if (outcome === 'accepted') done();
      return;
    }
    setHow(true);
  };
  const apple = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return (
    <section className="mb-home" data-members-home>
      <span className="mb-icon" aria-hidden="true">
        {church[0]?.toUpperCase()}
      </span>
      <b>{church}</b>
      <span className="d">This week’s devotional and every sermon. If you serve, your dates too.</span>
      {how ? (
        <span className="mb-how" role="status" data-members-home-how>
          {apple ? 'Tap the Share button, then Add to Home Screen.' : 'Open your browser’s menu (⋮), then Add to Home screen or Install app.'}
        </span>
      ) : (
        <button type="button" className="st-btn primary mb-wide" onClick={() => void add()} data-members-add-home>
          Add to my home screen
        </button>
      )}
      <span className="d">Opens like an app. No app store, no account to start.</span>
      <button type="button" className="st-btn ghost" onClick={done}>
        Not now
      </button>
    </section>
  );
}

// ---- This week

function ThisWeek({ page, code }: { page: MembersPage; code: string }) {
  const { n } = useParams();
  const navigate = useNavigate();
  const week = page.week;
  const days = week?.days ?? [];
  const day = (n ? days.find((d) => String(d.day) === n) : null) ?? days[days.length - 1] ?? null;
  const sermon = week ? (page.sermons.find((s) => s.id === week.sermonId) ?? null) : null;
  const [done, setDone] = useState(() => doneDays(code));
  const key = day && week ? `${week.sermonId}:${day.day}` : '';
  const next = nextLine(week?.nextOn ?? null, page.church.morning);

  return (
    <div className="mb-col">
      <AddToHome church={page.church.name} />
      {!day || !week ? (
        <section className="mb-card" data-members-week-empty>
          <b>{week ? 'This week’s devotional starts soon' : 'Nothing here yet'}</b>
          <span className="d">{week && next ? `${next}.` : `${page.church.name} puts each Sunday’s sermon here, and a devotional for each morning of the week.`}</span>
          {page.sermons.length > 0 && (
            <Link className="st-btn" to={`/c/${code}/sermons`}>
              Listen to the latest sermon
            </Link>
          )}
        </section>
      ) : (
        <article className="mb-day" data-members-day={day.day}>
          <header className="mb-hero" style={{ background: DAY_ART[day.day] ?? DAY_ART[1] }}>
            <small>
              {dayLabel(day, week.total)} · from {sermon ? dayName(sermon.preachedAt.slice(0, 10)) : 'Sunday'}
            </small>
            <h1>{day.title}</h1>
            <span className="mb-dots" aria-label={`${days.filter((d) => done.includes(`${week.sermonId}:${d.day}`)).length} of ${week.total} days done`}>
              {Array.from({ length: week.total }, (_, i) => {
                const d = days[i];
                const isDone = d && done.includes(`${week.sermonId}:${d.day}`);
                return <i key={i} className={isDone ? 'done' : d && d.day === day.day ? 'now' : d ? 'open' : ''} />;
              })}
            </span>
          </header>
          <div className="mb-body">
            {day.verse && <p className="mb-verse">{day.verse}</p>}
            {day.reference && <span className="mb-ref">{[day.reference, day.bible].filter(Boolean).join(' · ')}</span>}
            {day.clipAt !== null && sermon?.audioPath && <HearPastor path={sermon.audioPath} at={day.clipAt} who={sermon.preacher} from={dayName(sermon.preachedAt.slice(0, 10))} />}
            <p className="mb-thought">{day.thought}</p>
            {day.today && (
              <p className="mb-thought">
                <b>One thing today:</b> {day.today}
              </p>
            )}
            <button
              type="button"
              className={`st-btn ${done.includes(key) ? '' : 'primary'} mb-wide`}
              aria-pressed={done.includes(key)}
              onClick={() => setDone(markDone(code, key, !done.includes(key)))}
              data-members-done
            >
              {done.includes(key) ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" /> Done for today
                </>
              ) : (
                'Done for today'
              )}
            </button>
          </div>
        </article>
      )}
      {days.length > 1 && (
        <section className="mb-card" data-members-earlier>
          <b>This week</b>
          {days.map((d) => (
            <button key={d.day} type="button" className="mb-row" aria-current={day?.day === d.day ? 'true' : undefined} onClick={() => navigate(`/c/${code}/day/${d.day}`)}>
              <span className="t">{dayName(d.showsOn)}</span>
              <span className="d">{d.title}</span>
              {done.includes(`${week?.sermonId}:${d.day}`) && <Check className="w-4 h-4 mb-ok" aria-label="Done" />}
            </button>
          ))}
        </section>
      )}
      {day && next && <p className="mb-next">{next}.</p>}
    </div>
  );
}

function HearPastor({ path, at, who, from }: { path: string; at: number; who: string | null; from: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const src = useMemo(() => audioUrl(path), [path]);
  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (!a.paused) return a.pause();
    if (a.currentTime < at || a.currentTime > at + CLIP_SECONDS) a.currentTime = at;
    void a.play().catch(() => toast.error('The sound couldn’t be played'));
  };
  return (
    <div className="mb-hear">
      <button type="button" onClick={toggle} aria-label={playing ? 'Pause' : `Hear ${who ?? 'Pastor'} say it`} data-members-hear>
        {playing ? <Pause className="w-5 h-5" aria-hidden="true" /> : <Play className="w-5 h-5" aria-hidden="true" />}
      </button>
      <span>
        <b>Hear {who ?? 'Pastor'} say it</b>
        <span className="d">
          {CLIP_SECONDS} seconds from {from}’s sermon
        </span>
      </span>
      <audio
        ref={audio}
        src={src ?? undefined}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => e.currentTarget.currentTime >= at + CLIP_SECONDS && e.currentTarget.pause()}
      />
    </div>
  );
}

// ---- Sermons

function SermonList({ page, code }: { page: MembersPage; code: string }) {
  return (
    <div className="mb-col">
      <h1 className="on-big">Sermons</h1>
      {!page.sermons.length ? (
        <section className="mb-card">
          <b>No sermons yet</b>
          <span className="d">Each Sunday’s sermon comes here after the service, by its points.</span>
        </section>
      ) : (
        <section className="mb-card mb-list" data-members-sermons>
          {page.sermons.map((s) => (
            <Link key={s.id} to={`/c/${code}/s/${s.id}`} className="mb-row" data-members-sermon={s.title}>
              <span className="t">{s.title}</span>
              <span className="d">
                {dateWords(s.preachedAt)} · {minutes(s.seconds)}
                {s.preacher ? ` · ${s.preacher}` : ''}
              </span>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}

function SermonPage({ page, code }: { page: MembersPage; code: string }) {
  const { id = '' } = useParams();
  const brief = page.sermons.find((s) => s.id === id) ?? null;
  const [full, setFull] = useState<FullSermon | null | undefined>(undefined);
  const [show, setShow] = useState<'notes' | 'transcript' | 'share' | null>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    let live = true;
    loadSermon(code, id)
      .then((s) => live && setFull(s))
      .catch(() => live && setFull(null));
    return () => {
      live = false;
    };
  }, [code, id]);

  const s: PageSermon | null = full ?? brief;
  const src = useMemo(() => audioUrl(s?.audioPath ?? null), [s?.audioPath]);
  if (full === undefined && !brief) return <Loading label="Opening the sermon" />;
  if (!s) return <Problem title="This sermon isn’t here any more" text="Your church may have taken it off its page." />;

  const seek = (at: number) => {
    const a = audio.current;
    if (!a) return;
    a.currentTime = at;
    void a.play().catch(() => toast.error('The sound couldn’t be played'));
  };
  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) void a.play().catch(() => toast.error('The sound couldn’t be played'));
    else a.pause();
  };
  const now = chapterAt(s.chapters, time);
  const share = async (quote: string) => {
    const text = quoteText(quote, s, page.church.name);
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        toast.success('The quote is copied');
      }
    } catch {
      // cancelled
    }
  };

  return (
    <article className="mb-col" data-members-sermon-page={s.title}>
      <header className="mb-hero mb-hero-word">
        <small>
          {dateWords(s.preachedAt)} · {minutes(s.seconds)}
        </small>
        <h1>{s.title}</h1>
        {s.preacher && <span>{s.preacher}</span>}
      </header>
      {src ? (
        <div className="mb-player">
          <button type="button" onClick={toggle} aria-label={playing ? 'Pause' : 'Play the sermon'} data-members-play>
            {playing ? <Pause className="w-5 h-5" aria-hidden="true" /> : <Play className="w-5 h-5" aria-hidden="true" />}
          </button>
          <input
            type="range"
            min={0}
            max={s.seconds}
            step={1}
            value={Math.min(time, s.seconds)}
            onChange={(e) => audio.current && (audio.current.currentTime = Number(e.target.value))}
            aria-label="Where in the sermon"
          />
          <span className="tabular-nums">{playing || time ? clockOf(time) : clockOf(s.seconds)}</span>
          <audio ref={audio} src={src} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} />
        </div>
      ) : (
        <p className="mb-next">This sermon’s sound isn’t here; its notes and words are.</p>
      )}
      {s.chapters.length > 0 && (
        <section className="mb-card mb-list" data-members-chapters>
          {s.chapters.map((c, i) => (
            <button
              key={`${c.at}${c.title}`}
              type="button"
              className="mb-row mb-chap"
              aria-current={i === now && (playing || time > 0) ? 'true' : undefined}
              onClick={() => seek(c.at)}
              disabled={!src}
              data-members-chapter={c.title}
            >
              <span className="n tabular-nums">{clockOf(c.at)}</span>
              <span className="t">{c.title}</span>
              {c.verses ? <span className="mb-chip">{versesWords(c.verses)}</span> : null}
            </button>
          ))}
        </section>
      )}
      <div className="mb-chips">
        <button type="button" className="mb-chip" aria-pressed={show === 'notes'} onClick={() => setShow(show === 'notes' ? null : 'notes')} data-members-show="notes">
          Notes
        </button>
        <button type="button" className="mb-chip" aria-pressed={show === 'transcript'} onClick={() => setShow(show === 'transcript' ? null : 'transcript')} data-members-show="transcript">
          Transcript
        </button>
        <button type="button" className="mb-chip" aria-pressed={show === 'share'} onClick={() => setShow(show === 'share' ? null : 'share')} data-members-show="share">
          <Share2 className="w-3.5 h-3.5" aria-hidden="true" /> Share a quote
        </button>
      </div>
      {show && !full && <Loading label="Opening the sermon’s words" />}
      {show === 'notes' && full && (
        <section className="mb-card" data-members-notes>
          {full.notes.points.length > 0 && <b>Points</b>}
          {full.notes.points.map((p, i) => (
            <span key={i} className="mb-note">
              <span className="t">{p.title}</span>
              {p.text && <span className="d">{p.text}</span>}
            </span>
          ))}
          {full.notes.scriptures.length > 0 && <b>Scriptures</b>}
          {full.notes.scriptures.map((x) => (
            <span key={x.reference} className="mb-note">
              <span className="t">{x.reference}</span>
              {x.text && <span className="mb-verse small">{x.text.replace(/[{}]/g, '')}</span>}
            </span>
          ))}
          {!full.notes.points.length && !full.notes.scriptures.length && <span className="d">No points or scriptures went up during this sermon.</span>}
        </section>
      )}
      {(show === 'transcript' || show === 'share') && full && (
        <section className="mb-card" data-members-transcript>
          {show === 'share' && <span className="d">Choose what was said to share it.</span>}
          {!full.transcript.length && <span className="d">No words were kept for this sermon.</span>}
          {full.transcript.map((l, i) => (
            <button key={i} type="button" className="mb-line" onClick={() => (show === 'share' ? void share(l.text) : seek(l.at))} disabled={show !== 'share' && !src}>
              <span className="n tabular-nums">{clockOf(l.at)}</span>
              <span>{l.text}</span>
            </button>
          ))}
        </section>
      )}
      {full && full.days.length > 0 && full.id === page.week?.sermonId && (
        <section className="mb-card" data-members-sermon-days>
          <b>The week from this sermon</b>
          {full.days.map((d: PageDay) => (
            <Link key={d.day} to={`/c/${code}/day/${d.day}`} className="mb-row">
              <span className="t">{dayName(d.showsOn)}</span>
              <span className="d">{d.title}</span>
            </Link>
          ))}
        </section>
      )}
    </article>
  );
}
