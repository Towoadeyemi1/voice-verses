import { useEffect, useMemo, useRef, useState } from 'react';
import { DevicesControl } from './live/DevicesControl';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ChevronDown, PanelLeft, Search, Settings } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { BibleVerse, DisplayedVerse } from '@/types/bible';
import { MediaItem, Service, ServiceSubsection, Slide } from '@/types/service';
import { syncService } from '@/lib/syncService';
import { BibleParser } from '@/lib/bibleParser';
import { LAST_SERVICE_KEY, ServiceStorage } from '@/lib/serviceStorage';
import { buildSongSlides, ccliLicence } from '@/lib/songs';
import { addLine, captureSlide, draftLyrics, draftTitle } from '@/lib/spontaneousSong';
import { Moment, partByName, partForMoment, SermonPoint } from '@/speech/momentCues';
import { startSpiritSync } from '@/lib/spiritSync';
import { Correction, cueModeIn, cuesForListening, flushHeard, hearSoon, loadSpirit, moveModeIn, moveTrust, observe, Outcome, recordMove, recordOutcome, recordReady, recordTiming, serviceSummary, SPIRIT_CHANGED, learn, type MoveKind, type SpiritContext } from '@/lib/spirit';
import { serviceType } from '@/lib/serviceTypes';
import { BUILTIN_MOMENT_PHRASES, type MomentKind } from '@/speech/momentCues';
import { SpiritStrip, type SpiritExpectation } from './live/SpiritStrip';
import { SpiritSummary } from './settings/SpiritSummary';
import { useSpirit as useSpiritState } from './settings/SpiritPage';
import './settings/settings.css';
import { SAMPLES_CHANGED } from '@/lib/samples/seed';
import { DEMO_STEPS } from '@/lib/demoScript';
import { WelcomePane } from './live/WelcomePane';
import { loadCrossReferences } from '@/lib/crossReferences';
import { predictNext } from '@/lib/predictNext';
import type { ScriptureHint } from '@/speech/scriptureHints';
import { plainVerseText, verseReference } from '@/lib/verseText';
import { publish } from '@/core/bus';
import { showMeTheFix } from '@/lib/fixGuide';
import { findSound } from '@/lib/boothSetup';
import { runBoothCheck } from '@/lib/boothCheck';
import { soundHeard } from '@/lib/checklists';
import { answer, CommandError } from '@/core/commands';
import { hasSecret } from '@/lib/secrets';
import { desktop } from '@/lib/desktop';
import { loadSendMode, saveSendMode, SendMode } from '@/lib/sendMode';
import { ClickMode, loadAutoAdvance, loadClickMode, saveAutoAdvance, saveClickMode } from '@/lib/clickMode';
import { detectionFeatures, FEATURES, FEATURES_CHANGED, loadFeatures } from '@/lib/features';
import { Countdown, countdownFromConfig, startCountdown, stopCountdown } from '@/lib/countdown';
import type { BibleVersionType } from '@/types/bibleVersion';
import { showLogo } from '@/lib/showLogo';
import { templateFor } from '@/lib/templates';
import { withTeamColors } from '@/lib/colorTeams';
import { useLibraryUpdated } from '@/hooks/use-library-updated';
import { useLive } from '@/hooks/use-live';
import { useCountdown } from '@/hooks/use-countdown';
import { useTemplates } from '@/hooks/use-templates';
import { useColorTeam } from '@/hooks/use-color-team';
import { verseAssistantOptions } from '@/ai/detectionOptions';
import {
  createSpeechProvider,
  getEngineDisplayName,
  ISpeechProvider,
  loadSpeechSettings,
  saveSpeechSettings,
  SPEECH_INPUT_CHANGED,
  VerseDetectionController,
} from '@/speech';
import type { Passage } from '@/speech/VerseDetectionController';
import { readingTokens } from '@/speech/readingTracker';
import type { Live } from './OutputContent';
import { SettingsPanel, type Pane } from './SettingsPanel';
import { BoothSetup } from './booth-setup/BoothSetup';
import { boothSetupAsked, opensByItself, SHOW_BOOTH_SETUP } from '@/lib/boothSetup';
import { PRACTICE_CHANGED, practising, setPractice } from '@/lib/practice';
import { askForVoice, narrate, setServiceOn, setTrainingVoice } from '@/lib/guide';
import { DEMO_FEATURES_OFF } from '@/lib/demoScript';
import { PLAY_DEMO } from './guide/GuideHost';
import { BoothCheckLight, Guardian, type BoothFix } from './live/BoothCheck';
import { ApiKeyDialog } from './ApiKeyDialog';
import { CountdownControl } from './CountdownControl';
import { AlertControl } from './AlertControl';
import { WhoChip } from './people/WhoChip';
import { LibraryPanel, type LoadState } from './live/LibraryPanel';
import { StatusCapsule } from './live/StatusCapsule';
import { ServiceTimeline, serviceEnd, timelineParts } from './live/ServiceTimeline';
import { SlideStrip, StripItem } from './live/SlideStrip';
import { QuickEdit } from './live/QuickEdit';
import { VersionSwitcher } from './live/VersionSwitcher';
import { ServicePicker, AutoAdvanceToggle, todaysServices, pickService } from './live/ServicePicker';
import { NowPane, Step } from './live/NowPane';
import { SuggestionBar, LiveSuggestion } from './live/SuggestionBar';
import { ScreensColumn } from './live/ScreensColumn';
import { loadLiveView, saveLiveView, type LiveView } from '@/lib/liveView';
import { markRecording, recordingService } from '@/speech/sermonRecording';
import { buildRunSheet, saveRunSheet } from '@/lib/runSheet';
import { loadToday as keptToday, servingLine, todayFor, TODAY_CHANGED } from '@/lib/online/todayWords';
import { CommandPalette, PaletteAction } from './live/CommandPalette';

/** What is loaded in the middle: a chapter of the Bible, or slides (a song, a service item). */
type Collection =
  | { kind: 'chapter'; book: string; chapter: number; verses: BibleVerse[] }
  | { kind: 'slides'; title: string; slides: Slide[] };

const verseKey = (v: { book: string; chapter: number; verse: number }) => `v:${v.book}:${v.chapter}:${v.verse}`;
const keyOf = (item: Live): string | undefined => (!item ? undefined : 'verse' in item ? verseKey(item.verse) : item.slide.id);
const sameVerse = (a: BibleVerse, b: BibleVerse) => a.book === b.book && a.chapter === b.chapter && a.verse === b.verse;

function slideText(slide: Slide): string {
  switch (slide.type) {
    case 'lyrics':
      return slide.content;
    case 'scripture':
      return `${slide.title}\n${plainVerseText(slide.verse.text)}`;
    case 'announcement':
      return `${slide.title}\n${slide.content}`;
    case 'image':
      return `🖼 ${slide.caption || slide.title}`;
    case 'video':
      return `🎬 ${slide.title}`;
    default:
      return slide.title || '(blank)';
  }
}

/** Translations read from the internet: the grid shows the KJV's words, and the verse is fetched when used. */
const isOnlineVersion = () => BibleParser.isOnline(BibleParser.getVersion());

/** A chapter's verses in the translation in use (an online one is fetched once for the whole chapter). */
async function chapterVerses(book: string, chapter: number): Promise<BibleVerse[]> {
  const count = await BibleParser.getChapterLength(book, chapter);
  const verses = await Promise.all(Array.from({ length: count }, (_, i) => BibleParser.getVerse(book, chapter, i + 1)));
  return verses.filter((v): v is BibleVerse => !!v);
}

/**
 * The live screen (design 4, docs/DESIGN_SYSTEM.md): one status at the top,
 * the order of service as a timeline, what is being said or sung large in the
 * middle with what comes next faded below it and one suggestion at a time,
 * and the screens on the right like a switcher (Live, Take, Next). On a wide
 * monitor the library opens as a column; otherwise it slides in.
 */
export const LiveWorkspace = () => {
  const navigate = useNavigate();
  const { live, logo } = useLive();
    const { countdown, remaining } = useCountdown();

  const [sendMode, setSendModeState] = useState<SendMode>(loadSendMode);
  /** What picking a slide does: straight to Live, or into Next first (the switch above Live) */
  const [clickMode, setClickModeState] = useState<ClickMode>(loadClickMode);
  /** What Live shows: the projector only, or every screen that is on (kept for next time) */
  const [liveView, setLiveViewState] = useState<LiveView>(loadLiveView);
  const setLiveView = (view: LiveView) => {
    setLiveViewState(view);
    saveLiveView(view);
  };
  /** The order of service moves on by itself when each part's time is up */
  const [autoAdvance, setAutoAdvanceState] = useState(loadAutoAdvance);
  /** Every slide as a grid filling the middle, instead of the words large */
  const [stripExpanded, setStripExpanded] = useState(false);
  /** The slide open in Quick edit */
  const [editing, setEditing] = useState<Slide | null>(null);
  /** The service chosen when there are several (several services on a Sunday) */
  const [chosenService, setChosenService] = useState<{ id: string | null; explicit: boolean }>(() => {
    try {
      return { id: localStorage.getItem(LAST_SERVICE_KEY), explicit: false };
    } catch {
      return { id: null, explicit: false };
    }
  });
  /** The part of the service on the screens now, and since when (for moving on by time) */
  const [livePart, setLivePart] = useState<{ id: string; at: number } | null>(null);
  /** The countdown this screen started for a part with its own countdown (the Countdown before the service) */
  const partCountdown = useRef<{ itemId: string; id: string } | null>(null);
  const [preview, setPreview] = useState<Live>(null);
  // What waits in Next, for any module that follows it (event bus)
  useEffect(() => {
    publish(
      'next.changed',
      !preview ? { kind: 'none' } : 'verse' in preview
          ? { kind: 'verse', reference: verseReference(preview.verse) }
          : { kind: 'slide', title: preview.slide.title, ...(preview.slide.type === 'scripture' && 'verse' in preview.slide && preview.slide.verse ? { reference: verseReference(preview.slide.verse) } : {}) },
      'live',
    );
  }, [preview]);
  const [previewSuggestionId, setPreviewSuggestionId] = useState<string | undefined>();
  const [collection, setCollection] = useState<Collection | null>(null);
  const [recent, setRecent] = useState<BibleVerse[]>([]);
  const [songs, setSongs] = useState<MediaItem[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  /** Whether the songs and the services have arrived (loading, ready) or couldn't (problem) */
  const [libraryState, setLibraryState] = useState<{ songs: LoadState; services: LoadState }>({ songs: 'loading', services: 'loading' });
  const [suggestions, setSuggestions] = useState<(LiveSuggestion & { at: number })[]>([]);
  const [reading, setReading] = useState<{ verse: BibleVerse; word: number } | null>(null);
  const [passage, setPassage] = useState<Passage | null>(null);
  const [songMode, setSongMode] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [listening, setListening] = useState(false);
  // The guide is never heard while a service is on (owner, 26 Nov 2026)
  useEffect(() => setServiceOn(listening), [listening]);
  const listeningRef = useRef(false);
  listeningRef.current = listening;
  const [connecting, setConnecting] = useState(false);
  const [volume, setVolume] = useState(0);
  const [muted, setMuted] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [currentItemId, setCurrentItemId] = useState<string | undefined>();
  /** A new song being sung (spontaneous worship), its words going on screen as they are sung */
  const [capture, setCapture] = useState<{ id: string; lines: string[] } | null>(null);
  const captureRef = useRef(capture);
  captureRef.current = capture;
  /** A chapter named without a verse, until its verse is known ("Isaiah 53") */
  const [awaitingChapter, setAwaitingChapter] = useState<string | null>(null);
  /** Predictive Next: the likely verse waiting in Next, and why */
  const [prediction, setPrediction] = useState<{ key: string; reason: string; heard: string } | null>(null);

  const speech = useRef<ISpeechProvider | null>(null);
  const controller = useRef<VerseDetectionController | null>(null);

  // Library: songs and services
  const loadLibrary = () => {
    ServiceStorage.getMedia()
      .then((items) => {
        const all = items.filter((m) => m.type === 'song' && m.lyrics);
        // A sample hymn the church also has in its own library: keep the church's copy only
        const own = new Set(all.filter((m) => !m.tags?.includes('sample')).map((m) => m.name.toLowerCase()));
        const list = all.filter((m) => !m.tags?.includes('sample') || !own.has(m.name.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
        setSongs(list);
        setLibraryState((st) => ({ ...st, songs: 'ready' }));
        controller.current?.setSongLibrary(list.map((m) => ({ id: m.id, title: m.name, lyrics: m.lyrics ?? '' })));
      })
      .catch(() => setLibraryState((st) => ({ ...st, songs: 'problem' })));
    ServiceStorage.getServices()
      .then((all) => {
        setServices(all.filter((s) => !s.isTemplate));
        setLibraryState((st) => ({ ...st, services: 'ready' }));
      })
      .catch(() => setLibraryState((st) => ({ ...st, services: 'problem' })));
  };
  const retryLibrary = () => {
    setLibraryState({ songs: 'loading', services: 'loading' });
    loadLibrary();
  };
  useEffect(loadLibrary, []);
  useEffect(() => {
    window.addEventListener(SAMPLES_CHANGED, loadLibrary);
    return () => window.removeEventListener(SAMPLES_CHANGED, loadLibrary);
  }, []);
  useLibraryUpdated(loadLibrary);

  const setSendMode = (mode: SendMode) => {
    setSendModeState(mode);
    saveSendMode(mode);
    toast.info(mode === 'auto' ? 'Auto send: scripture goes straight to the screens' : 'Preview first: check, then press Send (Space)');
  };

  const setClickMode = (mode: ClickMode) => {
    setClickModeState(mode);
    saveClickMode(mode);
    toast.info(mode === 'live' ? 'Picking a slide now shows it straight away' : 'Picking a slide now puts it in Next: press Take (Space) to show it');
  };
  const setAutoAdvance = (on: boolean) => {
    setAutoAdvanceState(on);
    saveAutoAdvance(on);
    toast.info(on ? 'The service moves on by itself when each part’s time is up' : 'The service waits for you to move on');
  };

  // ---- Collections ----------------------------------------------------------

  const loadChapter = async (book: string, chapter: number) => {
    if (collection?.kind === 'chapter' && collection.book === book && collection.chapter === chapter) return collection;
    const verses = await chapterVerses(book, chapter);
    if (!verses.length) return null;
    const next: Collection = { kind: 'chapter', book: verses[0].book, chapter, verses };
    setCollection(next);
    return next;
  };

  const itemAt = (c: Collection | null, index: number): Live => {
    if (!c) return null;
    if (c.kind === 'chapter') return c.verses[index] ? { verse: c.verses[index] } : null;
    return c.slides[index] ? { slide: c.slides[index] } : null;
  };
  const indexOf = (c: Collection | null, item: Live): number => {
    const key = keyOf(item);
    if (!c || !key) return -1;
    return c.kind === 'chapter' ? c.verses.findIndex((v) => verseKey(v) === key) : c.slides.findIndex((s) => s.id === key);
  };

  // ---- Going live -----------------------------------------------------------

  /** Puts an item on the screens. After it, the next item waits in Preview. */
  const goLive = async (item: Live, opts: { fromDetector?: boolean; within?: Collection; capturing?: boolean } = {}) => {
    if (!item) return;
    // What spirit got ready went on screen: it was right
    const sp = spiritPending.current;
    if (sp && sp.mode !== 'learning' && 'slide' in item && item.slide.id === sp.slideId) {
      settleSpirit('right');
      setCue(null);
    }
    // Anything else going on screen ends a capture (and keeps what was sung)
    if (captureRef.current && !opts.capturing) void stopCapture();
    if ('verse' in item) {
      setAwaitingChapter(null);
      const verse = isOnlineVersion() ? (await BibleParser.getVerse(item.verse.book, item.verse.chapter, item.verse.verse)) ?? item.verse : item.verse;
      const shown: DisplayedVerse = { ...verse, timestamp: new Date() };
      // ProPresenter and every other module follow through the event bus (live.changed)
      syncService.broadcast({ type: 'VERSE_UPDATE', data: { verse: shown, timestamp: shown.timestamp } });
      setRecent((prev) => [verse, ...prev.filter((v) => !sameVerse(v, verse))].slice(0, 30));
      if (!opts.fromDetector) controller.current?.follow(verse);
      controller.current?.setLiveLyrics(null);
      setSuggestions((prev) => prev.filter((s) => s.kind !== 'verse' || !sameVerse(s.verse, verse)));
      const c = await loadChapter(verse.book, verse.chapter);
      const next = c?.kind === 'chapter' ? c.verses.find((v) => v.verse === verse.verse + 1) : undefined;
      setPreview(next ? { verse: next } : null);
    } else {
      let from = opts.within ?? collection;
      // A slide of another part (spirit put it in Next): that part comes into the middle with it
      if (!opts.capturing && !(from?.kind === 'slides' && from.slides.some((sl) => sl.id === item.slide.id))) {
        const owner = partOf(item.slide.id);
        if (owner) {
          from = { kind: 'slides', title: owner.item.name, slides: owner.item.slides };
          setCollection(from);
          setCurrentItemId(owner.item.id);
        }
      }
      const c = from?.kind === 'slides' ? from : null;
      const index = broadcastSlide(item.slide, c);
      if (!opts.capturing) startPart(item.slide.id);
      // A song being captured is not followed: its words are what is being sung
      if (item.slide.type === 'lyrics' && c && index >= 0 && !opts.capturing) {
        controller.current?.setLiveLyrics(
          c.slides.map((s) => (s.type === 'lyrics' ? s.content : '')),
          index,
          c.slides.map((s) => (s.type === 'lyrics' ? s.sectionLabel ?? '' : '')),
        );
      } else {
        controller.current?.setLiveLyrics(null);
      }
      setPreview(c && index >= 0 && c.slides[index + 1] ? { slide: c.slides[index + 1] } : null);
      // The last slide of a song is up: spirit gets the next song in the plan ready
      if (item.slide.type === 'lyrics' && c && index >= 0 && index === c.slides.length - 1 && !opts.capturing) handlers.current.songEnding(item.slide.id);
    }
    setPreviewSuggestionId(undefined);
    setPrediction(null);
  };

  /** Sends a slide to the screens, with the few after it for the stage monitor. */
  const broadcastSlide = (slide: Slide, c: Collection | null): number => {
    const index = c?.kind === 'slides' ? c.slides.findIndex((s) => s.id === slide.id) : -1;
    const owner = partOf(slide.id);
    // The preacher's notes go to the stage monitor only: this slide's, else its part's
    const notes = slide.slideNotes?.trim() || owner?.item.presenterNotes?.trim() || undefined;
    const upcoming = c?.kind === 'slides' && index >= 0 ? c.slides.slice(index + 1, index + 4) : [];
    // The last slide of a part: the stage sees the next part of the service coming (its first slides)
    let nextPart: { name: string; slides: Slide[] } | undefined;
    if (owner && !upcoming.length) {
      const parts = owner.service.sections.flatMap((sec) => sec.subsections);
      const after = parts.slice(parts.findIndex((p) => p.id === owner.item.id) + 1).find((p) => p.slides.length);
      if (after) nextPart = { name: after.name, slides: after.slides.slice(0, 3) };
    }
    syncService.broadcast({
      type: 'SLIDE_UPDATE',
      data: { slide, index, slideIndex: index, upcoming, notes, part: owner?.item.name, nextPart, timestamp: new Date() },
    });
    return index;
  };

  /** The part of a service a slide belongs to (any service in the library). */
  const partOf = (slideId: string): { service: Service; item: ServiceSubsection; section: string } | null => {
    for (const svc of services) {
      for (const sec of svc.sections) {
        const item = sec.subsections.find((it) => it.slides.some((sl) => sl.id === slideId));
        if (item) return { service: svc, item, section: sec.name };
      }
    }
    return null;
  };

  /**
   * A slide of another part went on screen: time the new part (for moving on
   * by time) and start its own countdown if it has one (the Countdown before
   * the service), stopping the one this screen started for the part before.
   */
  const startPart = (slideId: string) => {
    const owner = partOf(slideId);
    const part = owner?.item ?? null;
    if (part && livePart?.id !== part.id) {
      // How long the part before ran, for this type of service (spirit learns each type's timings)
      const before = livePart;
      if (before && service && loadSpirit().level !== 'off') {
        const name = service.sections.flatMap((sec) => sec.subsections).find((it) => it.id === before.id)?.name;
        if (name) learn((st) => recordTiming(st, serviceType(service), name, (Date.now() - before.at) / 60_000));
      }
      setLivePart({ id: part.id, at: Date.now() });
      markRecording({ kind: 'part', title: part.name, section: owner?.section, id: part.id });
      movedOn.current = null;
    }
    if (partCountdown.current && partCountdown.current.itemId !== part?.id) {
      stopCountdown(partCountdown.current.id);
      window.clearTimeout(countdownEnd.current);
      partCountdown.current = null;
    }
    if (part?.countdown?.enabled && part.autoStartCountdown !== false && loadFeatures().partCountdowns && partCountdown.current?.itemId !== part.id) {
      const started = startCountdown(countdownFromConfig(part.countdown, part.name));
      partCountdown.current = { itemId: part.id, id: started.id };
      // When it reaches zero, spirit gets the part after it ready (the countdown into the welcome)
      window.clearTimeout(countdownEnd.current);
      const svc = owner?.service;
      const watch = () => {
        countdownEnd.current = window.setTimeout(() => {
          if (partCountdown.current?.id !== started.id) return;
          const running = handlers.current.countdown;
          if (running?.id === started.id && running.endsAt > Date.now() + 500) return watch(); // made longer
          if (svc) handlers.current.countdownEnded(svc, part.id);
        }, Math.max(0, (handlers.current.countdown?.id === started.id ? handlers.current.countdown.endsAt : started.endsAt) - Date.now()) + 300);
      };
      watch();
    }
  };

  /** Picked by the operator: on screen now, or into Next, as the switch above Live says. */
  const choose = async (item: Live, within?: Collection) => {
    if (!item) return;
    if (clickMode === 'live') return goLive(item, { within });
    if ('verse' in item) await loadChapter(item.verse.book, item.verse.chapter);
    setPreview(item);
  };

  /** Detected or chosen: on screen straight away (Auto send), or into Preview to check first. */
  const present = async (item: Live, opts: { fromDetector?: boolean } = {}) => {
    if (!item) return;
    if (opts.fromDetector && 'verse' in item) publish('verse.found', { reference: verseReference(item.verse), went: sendMode === 'auto' ? 'screens' : 'next' }, 'detection');
    if (sendMode === 'auto') return goLive(item, opts);
    if ('verse' in item) await loadChapter(item.verse.book, item.verse.chapter);
    setPreview(item);
  };

  const sendPreview = () => preview && goLive(preview);

  const clearText = () => {
    syncService.broadcast({ type: 'SLIDE_UPDATE', data: { slide: null, index: -1, slideIndex: -1, upcoming: [], timestamp: new Date() } });
    controller.current?.setLiveLyrics(null);
  };

  /** Previous / next item after what is live (verse or slide). */
  const step = async (direction: 1 | -1) => {
    const index = indexOf(collection, live);
    if (index < 0) {
      // A verse outside what is loaded: step through its chapter
      if (live && 'verse' in live) {
        const verse = await BibleParser.getVerse(live.verse.book, live.verse.chapter, live.verse.verse + direction);
        if (verse) goLive({ verse });
      }
      return;
    }
    const next = itemAt(collection, index + direction);
    if (next) goLive(next);
  };

  // ---- Library actions --------------------------------------------------------

  const search = async (text: string): Promise<boolean> => {
    const verse = await BibleParser.parseReference(text);
    if (!verse) return false;
    await loadChapter(verse.book, verse.chapter);
    // A chapter ("Psalm 23") loads it with its first verse ready in Preview; a verse is presented
    if (/^\s*[1-3]?\s*[a-z ]+\s+\d+\s*$/i.test(text)) setPreview({ verse });
    else void choose({ verse });
    return true;
  };

  const songSlides = (song: MediaItem) =>
    buildSongSlides(
      { title: song.name, lyrics: song.lyrics ?? '', author: song.author, copyright: song.copyright, ccliNumber: song.ccliNumber, arrangement: song.arrangement },
      { linesPerSlide: 2, licence: ccliLicence() },
    );

  const loadSong = (song: MediaItem): Collection & { kind: 'slides' } => {
    const slides = songSlides(song);
    const loaded = { kind: 'slides' as const, title: song.name, slides };
    setCollection(loaded);
    setCurrentItemId(undefined);
    setPreview(slides[0] ? { slide: slides[0] } : null);
    return loaded;
  };

  /** A song from the library, picked by the operator: its first slide in Next, or on screen. */
  const pickSong = (song: MediaItem) => {
    const loaded = loadSong(song);
    if (clickMode === 'live' && loaded.slides[0]) void goLive({ slide: loaded.slides[0] }, { within: loaded });
  };

  /**
   * Loads a part of a service into the middle (every slide in the strip). Its
   * first slide waits in Next, or goes on screen when picking a slide goes live
   * (`show`; switching services never puts anything on screen).
   */
  const loadServiceItem = (svc: Service, item: ServiceSubsection, show = true) => {
    setCurrentItemId(item.id);
    if (svc.id !== service?.id) chooseService(svc.id);
    const loaded = { kind: 'slides' as const, title: item.name, slides: item.slides };
    setCollection(loaded);
    const first = item.slides[0];
    if (show && clickMode === 'live' && first) void goLive({ slide: first }, { within: loaded });
    else setPreview(first ? { slide: first } : null);
  };

  const chooseService = (id: string) => {
    setChosenService({ id, explicit: true });
    try {
      localStorage.setItem(LAST_SERVICE_KEY, id);
    } catch {
      // Not remembered; still applies now
    }
  };

  /** Another of today's services: its order on the timeline, its first part loaded (nothing goes on screen). */
  const switchService = (svc: Service) => {
    chooseService(svc.id);
    const first = svc.sections.flatMap((sec) => sec.subsections).find((it) => it.slides.length);
    if (first) loadServiceItem(svc, first, false);
    else setCurrentItemId(undefined);
  };

  // ---- Suggestions ----------------------------------------------------------

  /**
   * Keeps the suggestions of the last 3 minutes, newest first (at most 12).
   * A later search of the same sentence (more words heard) replaces that
   * sentence's earlier guesses, so faint early guesses don't pile up.
   */
  const addSuggestion = (s: LiveSuggestion) => {
    publish(
      'suggestion.offered',
      s.kind === 'verse' ? { kind: 'verse', reference: verseReference(s.verse), score: s.score } : s.kind === 'song' ? { kind: 'song', title: s.title } : { kind: 'new-song' },
      'detection',
    );
    return setSuggestions((prev) => {
      const now = Date.now();
      const same = (o: LiveSuggestion) =>
        o.kind === s.kind &&
        (o.kind === 'song' ? o.songId === (s as typeof o).songId : o.kind === 'verse' ? sameVerse(o.verse, (s as typeof o).verse) : true);
      const outdated = (o: LiveSuggestion) =>
        s.kind === 'verse' && o.kind === 'verse' && s.utterance !== undefined && o.utterance === s.utterance && (o.batch ?? 0) < (s.batch ?? 0) && o.score <= s.score;
      const kept = prev.filter((o) => !same(o) && !outdated(o) && now - o.at < 180_000);
      const score = (o: LiveSuggestion) => (o.kind === 'verse' ? o.score : 0.8);
      return [{ ...s, at: now }, ...kept].sort((a, b) => b.at - a.at || score(b) - score(a)).slice(0, 12);
    });
  };

  const songForSuggestion = (s: Extract<LiveSuggestion, { kind: 'song' }>) => {
    const song = songs.find((m) => m.id === s.songId);
    if (!song) return null;
    const loaded = loadSong(song);
    const index = Math.max(0, loaded.slides.findIndex((sl) => sl.type === 'lyrics' && s.heard && sl.content.includes(s.heard)));
    return loaded.slides[index] ? { item: { slide: loaded.slides[index] }, within: loaded } : null;
  };

  const previewSuggestion = async (s: LiveSuggestion) => {
    setPreviewSuggestionId(s.id);
    if (s.kind === 'verse') {
      await loadChapter(s.verse.book, s.verse.chapter);
      setPreview({ verse: s.verse });
    } else if (s.kind === 'song') {
      setPreview(songForSuggestion(s)?.item ?? null);
    } else {
      startCapture(s.lines);
    }
  };

  const sendSuggestion = (s: LiveSuggestion) => {
    setSuggestions((prev) => prev.filter((o) => o.id !== s.id));
    if (s.kind === 'verse') {
      goLive({ verse: s.verse });
    } else if (s.kind === 'new-song') {
      startCapture(s.lines);
    } else {
      const found = songForSuggestion(s);
      controller.current?.setSongMode(true);
      if (found) goLive(found.item, { within: found.within });
    }
  };

  // ---- Spontaneous worship: a new song, shown as it is sung and kept as a draft ----

  /** Shows the newest captured lines and the whole song so far in the middle. */
  const showCapture = (next: { id: string; lines: string[] }) => {
    const title = 'Sung live';
    const slides = next.lines
      .map((_, i) => (i % 2 === 1 || i === next.lines.length - 1 ? captureSlide(next.lines.slice(0, i + 1), title, next.id) : null))
      .filter((x): x is NonNullable<typeof x> => !!x);
    const latest = slides[slides.length - 1];
    if (!latest) return;
    const loaded = { kind: 'slides' as const, title: 'New song, sung live', slides };
    setCollection(loaded);
    goLive({ slide: latest }, { within: loaded, capturing: true });
  };

  const startCapture = (lines: string[]) => {
    setSuggestions((prev) => prev.filter((o) => o.kind !== 'new-song'));
    const next = { id: `sung-${Date.now()}`, lines: lines.reduce(addLine, [] as string[]) };
    setCapture(next);
    captureRef.current = next;
    controller.current?.setSongMode(true);
    controller.current?.setCapturing(true);
    showCapture(next);
  };

  const captureLine = (text: string) => {
    const current = captureRef.current;
    if (!current) return;
    const lines = addLine(current.lines, text);
    if (lines === current.lines) return;
    const next = { ...current, lines };
    setCapture(next);
    captureRef.current = next;
    showCapture(next);
  };

  /** Stops capturing and keeps what was sung as a draft song in the library. */
  const stopCapture = async () => {
    const current = captureRef.current;
    if (!current) return;
    setCapture(null);
    captureRef.current = null;
    controller.current?.setCapturing(false);
    if (current.lines.length < 2) return;
    const { lyrics, arrangement } = draftLyrics(current.lines);
    const day = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    const title = draftTitle(current.lines);
    const song: MediaItem = {
      id: `song-sung-${Date.now()}`,
      type: 'song',
      name: `${title} (sung live, ${day})`,
      category: 'Drafts',
      tags: ['draft', 'sung live'],
      lyrics,
      arrangement,
      author: 'Sung live; check the words and add the writer',
      createdAt: new Date(),
      updatedAt: new Date().toISOString(),
    };
    try {
      await ServiceStorage.saveMediaItem(song);
      loadLibrary();
      toast.success(`Saved “${title}” as a draft song`, { description: 'Find it in Media → Songs to check the words before next week.' });
    } catch {
      toast.error('Could not save the new song', { description: 'The words are still on screen; copy them from the middle before closing.' });
    }
  };

  /** The scripture planned in today's service */
  const plannedVerses = () =>
    (service?.sections ?? []).flatMap((sec) => sec.subsections.flatMap((item) => item.slides.flatMap((sl) => (sl.type === 'scripture' ? [sl.verse] : []))));

  // ---- Predictive Next -----------------------------------------------------------

  /**
   * The preacher hinted where they are going next ("Paul says the same thing in Romans"):
   * the likely verse waits in Next, from today's plan and cross-references. Never sent by itself.
   */
  const predict = async (hint: ScriptureHint) => {
    if (previewSuggestionId || captureRef.current) return; // the operator chose what is in Next, or a song is being captured
    await loadCrossReferences().catch(() => {});
    const outline = plannedVerses();
    const [best] = predictNext({ books: hint.books, live: liveVerse, recent: recent.filter((v) => !liveVerse || !sameVerse(v, liveVerse)), outline });
    if (!best) return;
    const verse = await BibleParser.getVerse(best.book, best.chapter, best.verse);
    if (!verse) return;
    await loadChapter(verse.book, verse.chapter);
    setPreview({ verse });
    setPrediction({ key: verseKey(verse), reason: best.reason, heard: hint.heard });
  };

  // ---- spirit: moments and sermon points, learning, the trust ladder (lib/spirit.ts) ----

  /** Why Next holds what it does, when spirit put it there ("spirit heard “let us pray”") */
  const [cue, setCue] = useState<{ id: string; note: string; part?: string } | null>(null);
  /** What spirit got ready (or, at Learning, would have), waiting to learn whether it was right */
  const spiritPending = useRef<{
    /** A spoken cue, or a move (1.18.0) */
    cueId?: string;
    move?: MoveKind;
    mode: 'learning' | 'next' | 'handsfree';
    slideId?: string;
    partId?: string;
    /** What it is, e.g. "Offering" */
    what: string;
    /** Why, in words: "spirit heard “let us pray”", "the countdown ended" */
    why: string;
    heard: string;
    singing: boolean;
    before?: { collection: Collection; preview: Live; currentItemId?: string };
    timer?: number;
  } | null>(null);
  const handsFreeTimer = useRef<number>();

  // ---- Moving on safely (1.19.22, approved mock-up docs/design/moving-on-safely.html) ----
  // When the app moves on by itself without being sure the next part has begun (its time is up, a
  // countdown ended), the screens go to the logo, the next part waits in Next, and the operator is
  // asked. spirit hearing the part begin asks again, or, at Hands-free, shows it (with Undo).
  type Waiting = { svcId: string; partId: string; name: string; first: Slide; restore: Live; move?: MoveKind };
  const [asking, setAsking] = useState<(Waiting & { why: string }) | null>(null);
  /** The part waited for, also after Not yet (spirit hearing it begin asks again) */
  const waitingFor = useRef<Waiting | null>(null);
  /** Pause (P): spirit hands everything back for now; its saved level is unchanged */
  const [spiritPaused, setSpiritPaused] = useState(false);
  const pausedRef = useRef(spiritPaused);
  pausedRef.current = spiritPaused;
  /** The countdown of the part on screen reaching zero */
  const countdownEnd = useRef<number>();
  /** The type of the service loaded now: the listening engine only hears cues kept for it */
  const typeRef = useRef<string>();
  /** How it went, when listening stops (1.18.0) */
  const [howItWent, setHowItWent] = useState<string | null>(null);

  /** Where spirit is: this service and its type, for learning each type separately */
  const spiritCtx = (what?: string): SpiritContext => ({ serviceId: service?.id, type: serviceType(service), what });

  /** How far a cue goes now: spirit's level, and the cue's own (Hands-free only when both allow it). */
  const spiritMode = (cueId?: string) => cueModeIn(loadSpirit(), cueId, pausedRef.current);
  /** How far a move goes now (1.18.0), the same way. */
  const moveMode = (move: MoveKind) => moveModeIn(loadSpirit(), move, pausedRef.current);

  const settleSpirit = (outcome: Outcome, why?: { correction?: Correction }) => {
    const p = spiritPending.current;
    if (!p) return;
    window.clearTimeout(p.timer);
    spiritPending.current = null;
    const ctx = spiritCtx(p.what);
    const note = why?.correction === 'never' ? 'never for this' : why?.correction === 'not-now' ? (p.singing ? 'not now, during a song' : 'not now') : why?.correction === 'wrong-part' ? 'wrong part' : undefined;
    if (p.move) learn((st) => {
      const next = recordMove(st, p.move!, outcome, ctx, note);
      return why?.correction === 'never' ? { ...next, moves: { ...next.moves, [p.move!]: { ...moveTrust(next, p.move!), level: 'learning' as const } } } : next;
    });
    else if (p.cueId) learn((st) => recordOutcome(st, p.cueId!, outcome, { ...why, singing: p.singing }, ctx));
  };

  /** spirit got something ready in Next: at Hands-free it goes live after 3 seconds unless stopped. */
  const spiritReady = (pending: NonNullable<typeof spiritPending.current>, item: Live) => {
    if (spiritPending.current) window.clearTimeout(spiritPending.current.timer);
    spiritPending.current = pending;
    learn((st) => recordReady(st, pending.cueId, { ...spiritCtx(pending.what), move: pending.move }));
    window.clearTimeout(handsFreeTimer.current);
    const because = pending.why.charAt(0).toUpperCase() + pending.why.slice(1);
    if (pending.mode === 'handsfree' && item) {
      let stopped = false;
      const id = toast(`${pending.what} goes live in 3 seconds`, {
        description: `${because}. Stop keeps it in Next.`,
        duration: 3200,
        action: {
          label: 'Stop',
          onClick: () => {
            stopped = true;
            window.clearTimeout(handsFreeTimer.current);
            settleSpirit('wrong', { correction: 'not-now' });
            toast('Kept in Next', { description: 'spirit counts that as a correction.' });
          },
        },
      });
      handsFreeTimer.current = window.setTimeout(() => {
        if (stopped || spiritPending.current !== pending) return;
        toast.dismiss(id);
        void goLive(item);
      }, 3000);
    } else {
      toast(`${pending.what} is ready in Next`, { description: `${because}. Take shows it; “Not this” teaches spirit.`, duration: 6000 });
    }
  };

  /**
   * spirit gets a part of the service ready by itself (a cue or a move): its
   * first slide waits in Next (the slides in the middle stay as they are until
   * it is taken). At Learning it only notes it: right if the operator goes
   * there within 90 seconds.
   */
  const spiritPart = (svc: Service, item: ServiceSubsection, how: { cueId?: string; move?: MoveKind; why: string; heard: string }) => {
    const mode = how.move ? moveMode(how.move) : spiritMode(how.cueId);
    const first = item.slides[0];
    if (mode === 'off' || !first) return;
    const key = how.move ?? how.cueId;
    if (mode === 'learning') {
      if (spiritPending.current) window.clearTimeout(spiritPending.current.timer);
      const pending = { cueId: how.cueId, move: how.move, mode, partId: item.id, what: item.name, why: how.why, heard: how.heard, singing: songMode };
      spiritPending.current = { ...pending, timer: window.setTimeout(() => (spiritPending.current?.move ?? spiritPending.current?.cueId) === key && settleSpirit('wrong'), 90_000) };
      return;
    }
    const before = { collection, preview, currentItemId };
    if (svc.id !== service?.id) chooseService(svc.id);
    setPreview({ slide: first });
    setCue({ id: first.id, note: how.why, part: item.name });
    spiritReady({ cueId: how.cueId, move: how.move, mode, slideId: first.id, partId: item.id, what: item.name, why: how.why, heard: how.heard, singing: songMode, before }, { slide: first });
  };

  /** "Let us pray": that part of the order of service goes into Next (or, at Learning, spirit only notes it). */
  const moment = (m: Moment) => {
    const svc = service;
    if (!svc || !m.cueId) return;
    const parts = svc.sections.flatMap((section) => section.subsections.map((item) => ({ item, name: item.name, section: section.name })));
    const current = parts.findIndex((p) => p.item.id === currentItemId);
    const at = m.part ? partByName(m.part, parts, current) : m.kind ? partForMoment(m.kind, parts, current) : null;
    const target = at === null ? null : parts[at];
    if (!target || !target.item.slides.length) return;
    const w = waitingFor.current;
    if (w && w.partId === target.item.id && spiritMode(m.cueId) !== 'off' && heardWaitedPart(m, w)) return;
    spiritPart(svc, target.item, { cueId: m.cueId, why: `spirit heard “${m.heard}”`, heard: m.heard });
  };

  /** The countdown of a part reached zero: the part after it (1.18.0, move "countdown-end"). */
  const countdownEnded = (svc: Service, itemId: string) => {
    const all = svc.sections.flatMap((sec) => sec.subsections);
    const next = all.slice(all.findIndex((it) => it.id === itemId) + 1).find((it) => it.slides.length);
    if (!next) return;
    // A clock is not proof the next part has begun: at Hands-free it no longer goes live by itself,
    // it shows the logo and asks (moving on safely, 1.19.22)
    if (moveMode('countdown-end') === 'handsfree') askToMoveOn(svc, next, 'The countdown ended', 'countdown-end');
    else spiritPart(svc, next, { move: 'countdown-end', why: 'the countdown ended', heard: 'the countdown ended' });
  };

  /** The app moved on by itself, not sure the part has begun: the logo, the part in Next, and a question. */
  const askToMoveOn = (svc: Service, item: ServiceSubsection, why: string, move?: MoveKind) => {
    const first = item.slides[0];
    if (!first) return;
    const restore = logo !== null ? null : live;
    loadServiceItem(svc, item, false);
    void showLogo(svc.id);
    const waiting = { svcId: svc.id, partId: item.id, name: item.name, first, restore, move };
    waitingFor.current = waiting;
    setAsking({ ...waiting, why });
  };

  // The part waited for went on the screens (Show it, Take), or the operator moved on another way: the question ends
  useEffect(() => {
    const w = waitingFor.current;
    if (!w || logo !== null || !live) return;
    const key = (x: Live) => (!x ? '' : 'slide' in x ? x.slide.id : `${x.verse.book} ${x.verse.chapter}:${x.verse.verse}`);
    if (w.restore && key(live) === key(w.restore)) return; // Not yet put it back
    // spirit's move got the right part ready: the operator showing it counts as right
    if (w.move && 'slide' in live && partOf(live.slide.id)?.item.id === w.partId) learn((st) => recordMove(st, w.move!, 'right', spiritCtx(w.name)));
    waitingFor.current = null;
    setAsking(null);
  }, [live, logo]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Not yet: what was on the screens goes back; the part still waits in Next. */
  const notYet = async () => {
    const a = asking;
    setAsking(null);
    if (!a) return;
    if (a.restore) await goLive(a.restore);
    setPreview({ slide: a.first });
    const back = a.restore ? `${describeLive(a.restore)} is back on the screens` : 'The logo stays on the screens';
    toast(`${back}. ${a.name} waits in Next until you press Take.`, { duration: 6000 });
  };

  /**
   * spirit heard the part waited for begin. Sure (the cue is at Hands-free): it goes on the screens,
   * with Undo. Otherwise it asks again, with what it heard.
   */
  const heardWaitedPart = (m: Moment, w: Waiting): boolean => {
    if (spiritMode(m.cueId) === 'handsfree') {
      setAsking(null);
      waitingFor.current = null;
      void goLive({ slide: w.first });
      toast(`Heard “${m.heard}”. ${w.name} is on the screens.`, {
        duration: 8000,
        action: {
          label: 'Undo',
          onClick: () => {
            void showLogo(w.svcId);
            setPreview({ slide: w.first });
            waitingFor.current = w;
            setAsking({ ...w, why: `Heard “${m.heard}”` });
          },
        },
      });
    } else {
      setPreview({ slide: w.first });
      setAsking({ ...w, why: `Heard “${m.heard}”` });
    }
    return true;
  };

  /** The last slide of a song is up: the next song in the plan waits in Next (1.18.0, move "next-song"). */
  const songEnding = (slideId: string) => {
    const owner = partOf(slideId);
    if (!owner) return;
    const all = owner.service.sections.flatMap((sec) => sec.subsections.map((it) => ({ it, section: sec.name })));
    const after = all[all.findIndex((x) => x.it.id === owner.item.id) + 1];
    const isSong = (x?: { it: ServiceSubsection; section: string }) => !!x && x.it.slides.length > 0 && x.it.slides.every((sl) => sl.type === 'lyrics');
    if (!isSong(after)) return;
    spiritPart(owner.service, after.it, { move: 'next-song', why: `${owner.item.name} is on its last slide`, heard: 'the last slide' });
  };

  /** "Point number two…": the sermon's own point slide if it has one, else a point slide made from the words, in Next. */
  const sermonPoint = (p: SermonPoint & { cueId?: string }) => {
    // Kept with the sermon for its notes, whatever spirit does with it
    markRecording({ kind: 'point', title: p.number !== null ? `Point ${p.number}` : 'Write this down', detail: p.text });
    const mode = spiritMode(p.cueId);
    if (mode === 'off' || mode === 'learning' || !p.cueId) return;
    const slides = (service?.sections ?? []).flatMap((section) => section.subsections.flatMap((item) => item.slides));
    const own =
      p.number !== null
        ? slides.find((sl) => sl.type === 'announcement' && (new RegExp(`\\bpoint\\s*${p.number}\\b`, 'i').test(sl.title) || new RegExp(`^\\s*${p.number}[.)]\\s`).test(sl.content)))
        : undefined;
    const title = p.number !== null ? `Point ${p.number}` : 'Write this down';
    const slide: Slide = own ?? { id: `point-${p.number ?? 'note'}-${Date.now()}`, type: 'announcement', title, content: p.text };
    const before = { collection, preview, currentItemId };
    const heard = p.number !== null ? `point ${p.number}` : p.text.split(' ').slice(0, 4).join(' ');
    setPreview({ slide });
    setCue({ id: slide.id, note: `spirit heard ${p.number !== null ? `point ${p.number}` : 'a point'}` });
    spiritReady({ cueId: p.cueId, mode, slideId: slide.id, what: title, why: `spirit heard “${heard}”`, heard, singing: songMode, before }, { slide });
  };

  /** "Not this": what spirit got ready is put back, and the reason teaches it. */
  const notThis = (correction: Correction) => {
    const p = spiritPending.current;
    if (!p || p.mode === 'learning') return;
    window.clearTimeout(handsFreeTimer.current);
    if (p.before) {
      setCollection(p.before.collection);
      setPreview(p.before.preview);
      setCurrentItemId(p.before.currentItemId);
    }
    setCue(null);
    settleSpirit('wrong', { correction });
    toast('spirit will remember', {
      description:
        correction === 'never'
          ? p.move
            ? 'It will only watch this kind of move until you trust it again (Settings → What spirit does).'
            : `It won’t use “${p.heard}” again.`
          : correction === 'not-now'
            ? p.singing && !p.move
              ? `“${p.heard}” won’t move anything while a song is on.`
              : 'It will be more careful.'
            : 'Choose the right part yourself: spirit learns from that too.',
      duration: 5000,
    });
  };

  /** The operator went to a part themselves: spirit learns from it (and from what was just said). */
  const pickPart = (svc: Service, item: ServiceSubsection) => {
    const p = spiritPending.current;
    if (p) {
      if (p.partId === item.id && p.mode === 'learning') settleSpirit('right');
      else if (p.partId && p.partId !== item.id) settleSpirit('wrong', { correction: 'wrong-part' });
    }
    if (loadSpirit().level !== 'off' && !pausedRef.current) {
      flushHeard();
      learn((st) => observe(st, item.name, Date.now(), { serviceId: svc.id, type: serviceType(svc) }));
    }
    loadServiceItem(svc, item);
  };

  // spirit's cues for the listening engine, kept current (and shared through the library folder)
  useEffect(() => {
    startSpiritSync();
    const apply = () => controller.current?.setCues(cuesForListening(loadSpirit(), typeRef.current));
    window.addEventListener(SPIRIT_CHANGED, apply);
    window.addEventListener('storage', apply);
    return () => {
      window.removeEventListener(SPIRIT_CHANGED, apply);
      window.removeEventListener('storage', apply);
    };
  }, []);

  // Settings → Features: the listening engine follows the switches at once
  const [features, setFeatures] = useState(loadFeatures);
  useEffect(() => {
    const apply = () => {
      controller.current?.setFeatures(detectionFeatures());
      setFeatures(loadFeatures());
    };
    window.addEventListener(FEATURES_CHANGED, apply);
    window.addEventListener('storage', apply);
    return () => {
      window.removeEventListener(FEATURES_CHANGED, apply);
      window.removeEventListener('storage', apply);
    };
  }, []);

  // Singing is over (song mode off): keep what was sung
  useEffect(() => {
    if (!songMode && captureRef.current) void stopCapture();
  }, [songMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Listening --------------------------------------------------------------

  // The detector's callbacks are made once per listening session; they call the latest versions of these
  /**
   * A chapter was named without a verse ("somewhere in Isaiah 53"): it fills
   * the middle and the strip, verse 1 waits in Next, and nothing goes up until
   * the verse is read, named or picked.
   */
  const chapterCalled = async (c: { book: string; chapter: number }) => {
    const loaded = await loadChapter(c.book, c.chapter);
    if (loaded?.kind !== 'chapter') return;
    setAwaitingChapter(`${c.book} ${c.chapter}`);
    if (!previewSuggestionId && !prediction) setPreview(loaded.verses[0] ? { verse: loaded.verses[0] } : null);
  };

  const handlers = useRef({ present, addSuggestion, collection, captureLine, predict, chapterCalled, moment, sermonPoint, songEnding, countdownEnded, countdown });
  handlers.current = { present, addSuggestion, collection, captureLine, predict, chapterCalled, moment, sermonPoint, songEnding, countdownEnded, countdown };

  // ---- The demo: a scripted sermon and worship set through the real detector ----------

  const [demo, setDemo] = useState<{ caption: string; mode: SendMode; practice?: boolean } | null>(null);
  const suggestionsRef = useRef(suggestions);
  suggestionsRef.current = suggestions;
  const demoRun = useRef(0);
  const demoRef = useRef(demo);
  demoRef.current = demo;

  const stopDemo = (finished = false) => {
    demoRun.current++;
    demoRef.current = null;
    setTrainingVoice(false);
    void narrate(null);
    setDemo((d) => {
      if (d) setSendMode(d.mode);
      return null;
    });
    controller.current?.reset();
    controller.current = null;
    setTranscript('');
    setSongMode(false);
    // A practice demo ends its practice: this screen goes back to what the room shows, and to what it was doing
    if (practising()) setPractice(false);
    if (finished) toast.success('That was the demo', { description: 'Press Start listening to do the same with your microphone.', duration: 8000 });
  };

  /** `practice`: nothing reaches the room (the demo at the end of Set up your booth) */
  const startDemo = async ({ practice = false }: { practice?: boolean } = {}) => {
    if (listening || demo) return;
    const run = ++demoRun.current;
    const wait = (ms: number) => new Promise<boolean>((done) => window.setTimeout(() => done(demoRun.current === run), ms));
    if (practice) setPractice(true, 'the demo');
    setDemo({ caption: 'Starting the demo', mode: sendMode, practice });
    // "Hear the guide?" first, every time: nothing is heard until someone says so
    const heard = await askForVoice();
    if (demoRun.current !== run) return;
    setTrainingVoice(heard);
    setSendMode('auto');
    const detector = createDetector();
    // The demo shows everything it narrates, for the demo only: features this church has
    // switched off (Settings → Features) are on in the demo, and named at the end
    const own = detectionFeatures();
    const shown = { readAlong: true, quotes: true, predictiveNext: true, songRecognition: true, worshipCues: true, newSongs: true } as const;
    detector.setFeatures({ ...own, ...shown });
    const off = FEATURES.filter((f) => f.id in shown && !own[f.id as keyof typeof own]).map((f) => f.title);
    for (const step of DEMO_STEPS) {
      if (demoRun.current !== run) return;
      if (step.kind === 'caption') {
        setDemo((d) => (d ? { ...d, caption: step.text } : d));
        // The guide points at where it happens and says it (1.19.1)
        await narrate({ target: step.target, say: step.text, click: step.click, label: practice ? 'Demo · practice' : 'Demo' });
        if (demoRun.current !== run) return;
      }
      if (step.kind === 'say') {
        await detector.onTranscript(step.text, false);
        if (!(await wait(350))) return;
        await detector.onTranscript(step.text, true);
      }
      if (step.kind === 'read') {
        // A few words at a time, as speech recognition gives them
        const words = step.text.split(' ');
        for (let i = 3; i < words.length; i += 3) {
          await detector.onTranscript(words.slice(0, i).join(' '), false);
          if (!(await wait(260))) return;
        }
        await detector.onTranscript(step.text, true);
      }
      if (step.kind === 'take') {
        const offered = suggestionsRef.current.find((x) => x.kind === 'verse');
        if (offered) sendSuggestion(offered);
      }
      if (step.kind === 'song') {
        const song = songs.find((m) => m.id === step.songId) ?? songs[0];
        if (song) {
          const loaded = loadSong(song);
          await goLive({ slide: loaded.slides[0] }, { within: loaded });
          detector.setSongMode(true);
        }
      }
      if (!(await wait(step.wait))) return;
    }
    if (demoRun.current === run && off.length) {
      const say = `${off.join(' and ')} ${off.length === 1 ? 'is' : 'are'} switched off for your church. Switch ${off.length === 1 ? 'it' : 'them'} on in Settings, Features, to use ${off.length === 1 ? 'it' : 'them'}.`;
      setDemo((d) => (d ? { ...d, caption: say } : d));
      // Said the same way whichever are off, so it has its recording
      await narrate({ target: '[data-guide="settings"]', say, spoken: DEMO_FEATURES_OFF, label: practice ? 'Demo · practice' : 'Demo' });
    }
    if (demoRun.current === run) stopDemo(true);
  };

  const startDemoRef = useRef(startDemo);
  startDemoRef.current = startDemo;
  const stopDemoRef = useRef(stopDemo);
  stopDemoRef.current = stopDemo;

  /** The detector, wired to this screen (used for listening, and for the demo). */
  const createDetector = () => {
    const detector = new VerseDetectionController({
      onVerseDetected: (verse) => handlers.current.present({ verse }, { fromDetector: true }),
      onTranscriptUpdate: setTranscript,
      onPassageChange: setPassage,
      onSongModeChange: setSongMode,
      onReadingProgress: (p) => setReading({ verse: p.verse, word: p.word }),
      onSongSuggested: (match) =>
        handlers.current.addSuggestion({ id: `song-${match.song.id}-${Date.now()}`, kind: 'song', songId: match.song.id, title: match.song.title, heard: match.heard }),
      onScriptureHint: (hint) => void handlers.current.predict(hint),
      onNewSinging: (lines) => handlers.current.addSuggestion({ id: `new-song-${Date.now()}`, kind: 'new-song', lines }),
      onChapterCalled: (c) => void handlers.current.chapterCalled(c),
      onFindRequested: (heard) => toast.info('Asked to find a scripture', { description: `Heard “${heard.split(/\s+/).slice(-8).join(' ')}”. What it sounds like appears below, best first.`, duration: 5000 }),
      onCapturedLine: (line) => handlers.current.captureLine(line),
      onMoment: (m) => handlers.current.moment(m),
      onSermonPoint: (p) => handlers.current.sermonPoint(p),
      onSentence: (text) => {
        publish('speech.heard', { text }, 'listening');
        hearSoon(text);
      },
      onLyricsMove: (index, cue) => {
        const c = handlers.current.collection;
        if (c?.kind !== 'slides' || !c.slides[index]) return;
        handlers.current.present({ slide: c.slides[index] }, { fromDetector: true });
        if (cue) {
          const slide = c.slides[index];
          const where = cue.kind === 'top' ? 'the start' : slide.type === 'lyrics' && slide.sectionLabel ? slide.sectionLabel : `slide ${index + 1}`;
          toast(`Heard “${cue.heard}”`, { description: `Went to ${where}`, duration: 2500 });
        }
      },
      ...verseAssistantOptions(
        (verse) => handlers.current.present({ verse }),
        (verse, info) =>
          handlers.current.addSuggestion({ id: `verse-${verseKey(verse)}-${Date.now()}`, kind: 'verse', verse, byAi: info.engine === 'ai', score: info.score ?? 0.5, heard: info.description, why: info.why, utterance: info.utterance, batch: info.batch }),
      ),
    });
    controller.current = detector;
    detector.setFeatures(detectionFeatures());
    detector.setCues(cuesForListening(loadSpirit(), typeRef.current));
    detector.setPlanned(plannedVerses());
    detector.setSongMode(songMode);
    detector.setSongLibrary(songs.map((m) => ({ id: m.id, title: m.name, lyrics: m.lyrics ?? '' })));
    return detector;
  };

  const startListening = async () => {
    if (demo) stopDemo();
    const settings = loadSpeechSettings();
    if (settings.speechEngine === 'openai' && !(await hasSecret('openai'))) {
      setShowApiKey(true);
      return;
    }
    try {
      setConnecting(true);
      const detector = createDetector();
      if (live && 'verse' in live) detector.follow(live.verse);

      settings.language = localStorage.getItem('transcription_language') || 'en';
      speech.current = createSpeechProvider(settings, {
        onTranscript: (text, isFinal) => controller.current?.onTranscript(text, isFinal),
        onVolumeUpdate: (v) => {
          // The meter needs about 15 updates a second, not one per sliver of sound (125): each redraws the live screen
          loudest.current = Math.max(loudest.current, v);
          if (v >= 2) {
            lastSound.current = Date.now();
            soundHeard();
          }
          meterPeak.current = Math.max(meterPeak.current, v);
          const t = performance.now();
          if (t - meterAt.current >= 66) {
            meterAt.current = t;
            setVolume(meterPeak.current);
            meterPeak.current = 0;
          }
        },
        onError: (error) => toast.error('Speech recognition error', { description: error.message }),
      });
      detector.setEngine(settings.speechEngine);
      await speech.current.init();
      setListening(true);
      desktop?.setListening(true);
      publish('listening.started', { engine: settings.speechEngine }, 'listening');
      toast.success('Listening', { description: `Using ${getEngineDisplayName(settings)}` });
    } catch (error) {
      const blocked = desktop?.microphone && ['denied', 'restricted'].includes(await desktop.microphone.status().catch(() => ''));
      toast.error(blocked ? 'The computer is not letting Voice Verses use the microphone' : 'Could not start listening', {
        description: blocked
          ? 'Switch Voice Verses on in the microphone privacy settings (if it is on, switch it off and on again), then press Start listening.'
          : error instanceof Error ? error.message : String(error),
        duration: 15000,
        action: blocked
          ? { label: 'Open microphone settings', onClick: () => void desktop?.microphone?.openSettings() }
          : { label: 'Listening settings', onClick: () => openListeningSettings() },
      });
      stopListening(true);
    } finally {
      setConnecting(false);
    }
  };

  const [settingsPane, setSettingsPane] = useState<Pane>('features');

  // ---- Set up your booth (1.19.0): by itself on a new computer, or when asked ----------
  const [showSetup, setShowSetup] = useState(() => opensByItself() || boothSetupAsked());
  useEffect(() => {
    const show = (e: Event) => {
      const open = (e as CustomEvent<{ open: boolean }>).detail?.open !== false;
      boothSetupAsked();
      if (open) setShowSettings(false);
      setShowSetup(open);
    };
    window.addEventListener(SHOW_BOOTH_SETUP, show);
    return () => window.removeEventListener(SHOW_BOOTH_SETUP, show);
  }, []);

  // ---- Practice: the band, and a way out ------------------------------------------------
  const [practice, setPracticeOn] = useState(practising);
  // Training's "Watch the demo", and ending practice from its band, reach the demo here
  useEffect(() => {
    const play = (e: Event) => void startDemoRef.current({ practice: !!(e as CustomEvent<{ practice?: boolean }>).detail?.practice });
    const ended = () => {
      if (!practising() && demoRef.current?.practice) stopDemoRef.current();
    };
    window.addEventListener(PLAY_DEMO, play);
    window.addEventListener(PRACTICE_CHANGED, ended);
    return () => {
      window.removeEventListener(PLAY_DEMO, play);
      window.removeEventListener(PRACTICE_CHANGED, ended);
    };
  }, []);
  /**
   * What this screen was working on when practice began (Next, the reading, the suggestions,
   * the part): put back when it ends, so nothing from practice is left in Next for a real Take.
   */
  const working = { preview, previewSuggestionId, collection, recent, suggestions, reading, passage, songMode, awaitingChapter, prediction, currentItemId, livePart };
  const workingRef = useRef(working);
  workingRef.current = working;
  const beforePractice = useRef<typeof working | null>(null);
  useEffect(() => {
    const sync = () => {
      const on = practising();
      setPracticeOn(on);
      if (on) {
        if (!beforePractice.current) beforePractice.current = workingRef.current;
        return;
      }
      const was = beforePractice.current;
      beforePractice.current = null;
      if (!was) return;
      setPreview(was.preview);
      setPreviewSuggestionId(was.previewSuggestionId);
      setCollection(was.collection);
      setRecent(was.recent);
      setSuggestions(was.suggestions);
      setReading(was.reading);
      setPassage(was.passage);
      setSongMode(was.songMode);
      setAwaitingChapter(was.awaitingChapter);
      setPrediction(was.prediction);
      setCurrentItemId(was.currentItemId);
      setLivePart(was.livePart);
    };
    window.addEventListener(PRACTICE_CHANGED, sync);
    return () => window.removeEventListener(PRACTICE_CHANGED, sync);
  }, []);
  const openListeningSettings = () => {
    setSettingsPane('listening');
    setShowSettings(true);
  };
  /** A Fix button in the booth check or a warning */
  // Show me the fix (1.19.11): the right Settings page, the one control lit up, and back here once fixed
  const showSettingsRef = useRef(showSettings);
  showSettingsRef.current = showSettings;
  const [settingsKey, setSettingsKey] = useState(0);
  const fixCleared = async (id?: string): Promise<boolean> => {
    if (!id) return false;
    // No sound for 20 seconds: fixed when the preacher is heard again
    if (id === 'silent') return listeningRef.current && Date.now() - lastSound.current < 3000;
    const found = (await runBoothCheck({ service, serviceIsToday: !!service && todays.some((s) => s.id === service.id) })).find((c) => c.id === id);
    return !found || found.state === 'ok';
  };
  /** "Do it for me": listen to every input and use the one with the preacher's sound */
  const useTheSound = async (): Promise<boolean> => {
    const found = await findSound(1500).catch(() => null);
    if (!found?.best) return false;
    saveSpeechSettings({ audioDevice: found.best.deviceId, audioDeviceName: found.best.label, audioChannel: found.best.channel });
    setSettingsKey((k) => k + 1);
    return true;
  };
  const fixBooth = (fix: BoothFix, item?: { id: string }) => {
    if (fix.action === 'microphone') void desktop?.microphone?.openSettings();
    else if (fix.action === 'plan') navigate('/service-planner');
    else if (fix.action === 'checklists') navigate('/checklists');
    else if (fix.pane) {
      void showMeTheFix(fix, {
        open: (pane) => {
          setSettingsPane(pane);
          setShowSettings(true);
        },
        isOpen: () => showSettingsRef.current,
        close: () => setShowSettings(false),
        check: () => fixCleared(item?.id),
        doIt: fix.doIt === 'findSound' ? useTheSound : undefined,
      });
    }
  };

  // No sound at all for 10 seconds after listening starts: say so, rather than seeming to work
  const loudest = useRef(0);
  const lastSound = useRef(0);
  useEffect(() => {
    if (!listening) return;
    loudest.current = 0;
    lastSound.current = Date.now();
    const timer = window.setTimeout(() => {
      if (loudest.current < 2 && !muted) {
        toast.warning('No sound is reaching Voice Verses', {
          description: 'Check the input and channel in Settings → Listening: the sound check there shows which channel moves.',
          duration: 15000,
          action: { label: 'Listening settings', onClick: () => openListeningSettings() },
        });
      }
    }, 10_000);
    return () => window.clearTimeout(timer);
  }, [listening]); // eslint-disable-line react-hooks/exhaustive-deps

  const meterAt = useRef(0);
  const meterPeak = useRef(0);
  // Sentences heard are saved together every 20 s while listening (not once per sentence)
  useEffect(() => {
    if (!listening) return;
    const timer = window.setInterval(flushHeard, 20_000);
    return () => {
      window.clearInterval(timer);
      flushHeard();
    };
  }, [listening]);

  const stopListening = (quiet = false) => {
    if (speech.current) publish('listening.stopped', {}, 'listening');
    speech.current?.disconnect();
    speech.current = null;
    controller.current?.reset();
    controller.current = null;
    setListening(false);
    setVolume(0);
    setMuted(false);
    setPassage(null);
    desktop?.setListening(false);
    if (!quiet) toast.info('Listening stopped');
    // How it went: when spirit took part in this service
    const sum = !quiet && service ? serviceSummary(loadSpirit(), service.id) : null;
    if (sum && sum.serviceId === service?.id && sum.right + sum.wrong + sum.manual > 0) setHowItWent(service.id);
  };

  useEffect(() => () => stopListening(true), []);
  // A different input or channel chosen while listening (Settings, or Show me the fix): switch to it
  const relisten = useRef<() => void>(() => {});
  relisten.current = () => {
    if (!listeningRef.current) return;
    stopListening(true);
    void startListening();
  };
  useEffect(() => {
    const onChange = () => relisten.current();
    window.addEventListener(SPEECH_INPUT_CHANGED, onChange);
    return () => window.removeEventListener(SPEECH_INPUT_CHANGED, onChange);
  }, []);

  const toggleSong = () => {
    if (controller.current) controller.current.setSongMode(!songMode);
    else setSongMode(!songMode);
  };

  // ---- Keyboard ---------------------------------------------------------------

  const togglePause = () =>
    setSpiritPaused((p) => {
      toast(p ? 'spirit carries on' : 'spirit is paused', { description: p ? 'It gets things ready again, as far as you trust it.' : 'Nothing moves by itself until you resume. Verses said outright still go up.' });
      if (!p) {
        window.clearTimeout(handsFreeTimer.current);
        const pending = spiritPending.current;
        if (pending) {
          window.clearTimeout(pending.timer);
          spiritPending.current = null;
        }
      }
      return !p;
    });
  const keys = useRef({ sendPreview, step, preview, clearText, togglePause });
  keys.current = { sendPreview, step, preview, clearText, togglePause };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowPalette(true);
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      // Tabs, lists and menus use the arrow keys themselves
      if (target?.closest('[role="tab"],[role="option"],[role="menuitem"],[role="listbox"],[role="radio"]')) return;
      if (document.querySelector('[role="dialog"]')) return;
      // A button clicked last keeps the focus: Space/Enter still mean Send/next here, not "press it again"
      if (target?.tagName === 'BUTTON') target.blur();
      if (e.key === 'Escape') {
        keys.current.clearText();
        e.preventDefault();
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        if (keys.current.preview) keys.current.sendPreview();
        else keys.current.step(1);
      } else if ((e.key === 'p' || e.key === 'P') && !e.metaKey && !e.ctrlKey && !e.altKey && loadSpirit().level !== 'off') keys.current.togglePause();
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') keys.current.step(1);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') keys.current.step(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---- Layout -----------------------------------------------------------------

  const liveVerse = live && 'verse' in live ? live.verse : null;
  const previewVerse = preview && 'verse' in preview ? preview.verse : null;
  const liveProgress = useMemo(() => {
    if (!reading || !liveVerse || !sameVerse(reading.verse, liveVerse)) return 0;
    const total = readingTokens(liveVerse.text).length;
    return total ? (reading.word + 1) / total : 0;
  }, [reading, liveVerse]);

  // The service on the timeline: the one chosen, or today's (the one under way when there are several)
  const service = useMemo(() => pickService(services, chosenService), [services, chosenService]);

  // Commands from other apps and devices (the local API, 1.19.5): the same actions as the buttons
  const remote = useRef({ goLive, loadChapter, setPreview, preview, sendPreview, clearText, step, serviceId: service?.id });
  remote.current = { goLive, loadChapter, setPreview, preview, sendPreview, clearText, step, serviceId: service?.id };
  useEffect(() => {
    const verseFor = async (body: Record<string, unknown>) => {
      const verse = await BibleParser.parseReference(String(body.reference ?? '').slice(0, 60));
      if (!verse) throw new CommandError(404, `Couldn’t find “${String(body.reference ?? '').slice(0, 60)}”. Write it like John 3:16.`);
      return verse;
    };
    // What the room shows now (the live screen's own state updates a moment later)
    const shown = () => {
      const now = syncService.current();
      if (now?.type === 'VERSE_UPDATE' && now.data.verse) return { kind: 'verse', reference: verseReference(now.data.verse) };
      if (now?.type === 'SLIDE_UPDATE' && now.data.slide) return { kind: 'slide', title: now.data.slide.title };
      if (now?.type === 'LOGO') return { kind: 'logo' };
      return { kind: 'none' };
    };
    // A slide from a sermon in today's services (by its id), or words sent as they are (1.19.30)
    const slideFor = async (body: Record<string, unknown>): Promise<Slide | null> => {
      if (typeof body.slideId === 'string') {
        for (const s of await ServiceStorage.getServices()) for (const sec of s.sections) for (const sub of sec.subsections) for (const sl of sub.slides) if (sl.id === body.slideId) return sl;
        throw new CommandError(404, 'That slide isn’t in the booth’s services. Send the sermon to its service again.');
      }
      if (typeof body.text === 'string' && body.text.trim()) {
        const text = body.text.trim().slice(0, 2000);
        const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 200) : text.split('\n')[0].slice(0, 80);
        return { id: `remote-${Date.now().toString(36)}`, type: 'announcement', title, content: text };
      }
      return null;
    };
    const offs = [
      answer('live.show', async (body) => {
        const slide = await slideFor(body);
        if (slide) {
          await remote.current.goLive({ slide });
          return { live: { kind: 'slide', title: slide.title } };
        }
        const verse = await verseFor(body);
        await remote.current.goLive({ verse });
        return { live: { kind: 'verse', reference: verseReference(verse) } };
      }),
      answer('live.next', async (body) => {
        const slide = await slideFor(body);
        if (slide) {
          remote.current.setPreview({ slide });
          return { next: { kind: 'slide', title: slide.title } };
        }
        const verse = await verseFor(body);
        await remote.current.loadChapter(verse.book, verse.chapter);
        remote.current.setPreview({ verse });
        return { next: { kind: 'verse', reference: verseReference(verse) } };
      }),
      answer('live.take', async () => {
        if (!remote.current.preview) throw new CommandError(409, 'Nothing is waiting in Next.');
        await remote.current.sendPreview();
        return { live: shown() };
      }),
      answer('live.clear', () => {
        remote.current.clearText();
        return { live: { kind: 'none' } };
      }),
      answer('live.advance', async () => {
        await remote.current.step(1);
        return { live: shown() };
      }),
      answer('live.back', async () => {
        await remote.current.step(-1);
        return { live: shown() };
      }),
      answer('live.logo', async () => {
        await showLogo(remote.current.serviceId);
        return { live: { kind: 'logo' } };
      }),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  typeRef.current = service ? serviceType(service) : undefined;
  // Another type of service: its own cues
  useEffect(() => {
    controller.current?.setCues(cuesForListening(loadSpirit(), typeRef.current));
  }, [typeRef.current]); // eslint-disable-line react-hooks/exhaustive-deps
  const todays = useMemo(() => todaysServices(services), [services]);

  // Today's plan makes its verses likelier suggestions
  useEffect(() => {
    controller.current?.setPlanned(plannedVerses());
  }, [service]); // eslint-disable-line react-hooks/exhaustive-deps
  // Opening the app: the service's first slide waits in Next, so the screens show the design straight away
  const primed = useRef(false);
  useEffect(() => {
    if (primed.current || !service || live || preview || collection) return;
    const first = service.sections.flatMap((sec) => sec.subsections).find((item) => item.slides.length);
    if (!first) return;
    primed.current = true;
    setCurrentItemId(first.id);
    setPreview({ slide: first.slides[0] });
  }, [service]); // eslint-disable-line react-hooks/exhaustive-deps

  const [nowMinutes, setNowMinutes] = useState(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; });
  useEffect(() => {
    const timer = setInterval(() => { const d = new Date(); setNowMinutes(d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60); }, 15000);
    return () => clearInterval(timer);
  }, []);
  // When it ends, and how far over it runs; only on the day, while it can still be running (not for samples)
  const planned = serviceEnd(service, nowMinutes);
  const onTheDay = service && !service.sample && new Date(service.date).toDateString() === new Date().toDateString();
  const end = planned && (planned.over === 0 || (onTheDay && planned.over <= 90)) ? planned : null;

  // What fills the middle: a passage being read, a song or other slides
  const now = useMemo(() => {
    const status = awaitingChapter && collection?.kind === 'chapter' && awaitingChapter === `${collection.book} ${collection.chapter}`
      ? 'which verse? It goes up when it is read or named, or pick it below'
      : !listening ? 'start listening to follow the reader' : reading && reading.word >= 0 ? 'following the reader' : 'waiting for the reading';
    if (collection?.kind === 'chapter') {
      const inChapter = (v: BibleVerse | null) => v && v.book === collection.book && v.chapter === collection.chapter;
      const focus = (inChapter(liveVerse) ? liveVerse : inChapter(previewVerse) ? previewVerse : collection.verses[0]) as BibleVerse;
      const inPassage = passage && passage.book === collection.book && passage.chapter === collection.chapter;
      const from = inPassage ? passage.from : Math.max(1, focus.verse - 3);
      const to = inPassage ? passage.to : Math.min(collection.verses.length, from + 8);
      const steps: Step[] = collection.verses
        .filter((v) => v.verse >= from && v.verse <= to)
        .map((v) => ({
          key: verseKey(v),
          label: String(v.verse),
          state: liveVerse && sameVerse(v, liveVerse) ? 'live' : previewVerse && sameVerse(v, previewVerse) ? 'next' : liveVerse && inChapter(liveVerse) && v.verse < liveVerse.verse ? 'done' : '',
        }));
      const word = reading && sameVerse(reading.verse, focus) ? reading.word : -1;
      const nextVerse = previewVerse && !sameVerse(previewVerse, focus) ? previewVerse : null;
      return {
        title: inPassage ? `${collection.book} ${collection.chapter}:${passage.from}–${passage.to}` : `${collection.book} ${collection.chapter}`,
        sub: status,
        steps,
        stepItems: steps.map((st) => ({ verse: collection.verses.find((v) => verseKey(v) === st.key)! }) as Live),
        verse: focus,
        word,
        text: null as string | null,
        next: nextVerse ? { label: nextVerse.chapter === focus.chapter ? `verse ${nextVerse.verse}` : `${nextVerse.book} ${nextVerse.chapter}:${nextVerse.verse}`, text: plainVerseText(nextVerse.text) } : null,
      };
    }
    if (collection?.kind === 'slides') {
      const liveIndex = live && 'slide' in live ? collection.slides.findIndex((sl) => sl.id === live.slide.id) : -1;
      const previewIndex = preview && 'slide' in preview ? collection.slides.findIndex((sl) => sl.id === preview.slide.id) : -1;
      const focusIndex = liveIndex >= 0 ? liveIndex : previewIndex >= 0 ? previewIndex : 0;
      const label = (sl: Slide, i: number) => {
        if (sl.type !== 'lyrics') return String(i + 1);
        const name = sl.sectionLabel ?? '';
        const m = name.match(/^(verse|chorus|bridge|pre-?chorus|tag|outro|intro|ending)\s*(\d*)/i);
        if (!m) return name ? name.slice(0, 3) : String(i + 1);
        const short = { verse: 'V', chorus: 'C', bridge: 'B', prechorus: 'PC', 'pre-chorus': 'PC', tag: 'T', outro: 'O', intro: 'I', ending: 'E' }[m[1].toLowerCase()] ?? m[1][0];
        return `${short}${m[2]}`;
      };
      // A section over several slides: V1.1, V1.2…
      const labels = collection.slides.map(label);
      const numbered = labels.map((l, i) => {
        let before = 0;
        while (i - before - 1 >= 0 && labels[i - before - 1] === l) before++;
        let after = 0;
        while (i + after + 1 < labels.length && labels[i + after + 1] === l) after++;
        return before + after > 0 && collection.slides[i].type === 'lyrics' ? `${l}.${before + 1}` : l;
      });
      const steps: Step[] = collection.slides.map((sl, i) => ({
        key: sl.id,
        label: numbered[i],
        state: i === liveIndex ? 'live' : i === previewIndex ? 'next' : liveIndex >= 0 && i < liveIndex ? 'done' : '',
      }));
      const focus = collection.slides[focusIndex];
      const nextSlide = previewIndex >= 0 && previewIndex !== focusIndex ? collection.slides[previewIndex] : null;
      return {
        title: collection.title,
        sub: songMode ? 'following the singers' : `${collection.slides.length} slide${collection.slides.length === 1 ? '' : 's'}`,
        steps,
        stepItems: collection.slides.map((sl) => ({ slide: sl }) as Live),
        verse: null as BibleVerse | null,
        word: -1,
        text: focus ? (focus.type === 'lyrics' ? focus.content : slideText(focus)) : null,
        next: nextSlide ? { label: nextSlide.type === 'lyrics' ? nextSlide.sectionLabel ?? `slide ${previewIndex + 1}` : `slide ${previewIndex + 1}`, text: slideText(nextSlide).split('\n')[0] } : null,
      };
    }
    return { title: null, sub: undefined, steps: [] as Step[], stepItems: [] as Live[], verse: liveVerse, word: -1, text: null as string | null, next: null };
  }, [collection, live, preview, liveVerse, previewVerse, passage, reading, listening, songMode, awaitingChapter]);

  const pickStep = (index: number) => void choose(now.stepItems[index]);

  // Every slide (or verse) of what is loaded, for the strip
  const slideCaption = (sl: Slide) =>
    sl.type === 'lyrics' ? sl.content.split('\n')[0] : sl.type === 'image' ? sl.caption || sl.title || 'Picture' : sl.type === 'announcement' ? sl.title || sl.content.split('\n')[0] : sl.title;
  const stripItems = useMemo((): StripItem[] => {
    if (collection?.kind === 'chapter') {
      const inChapter = liveVerse && liveVerse.book === collection.book && liveVerse.chapter === collection.chapter;
      return collection.verses.map((v) => ({
        key: verseKey(v),
        label: String(v.verse),
        item: { verse: v },
        text: plainVerseText(v.text),
        state: liveVerse && sameVerse(v, liveVerse) ? 'live' : previewVerse && sameVerse(v, previewVerse) ? 'next' : inChapter && v.verse < liveVerse.verse ? 'done' : '',
      }));
    }
    if (collection?.kind === 'slides') {
      return collection.slides.map((sl, i) => ({ key: sl.id, label: now.steps[i]?.label ?? String(i + 1), item: { slide: sl }, caption: slideCaption(sl), state: now.steps[i]?.state ?? '' }));
    }
    return [];
  }, [collection, now, liveVerse, previewVerse]);

  // ---- Quick edit -------------------------------------------------------------------

  const editWhere = (slide: Slide) => {
    const part = partOf(slide.id);
    if (part) return `Saved to ${part.service.name.replace(/^Sample: /, '')}, ${part.item.name}. Fix a word or change the look, then save.`;
    return slide.type === 'lyrics'
      ? 'For this time only. To keep a change to the song, edit it in Media → Songs.'
      : 'For this time only.';
  };

  /** Saves a quick edit: in the middle, in Next, on the screens if it is showing, and in its service. */
  const saveEdit = async (updated: Slide) => {
    setEditing(null);
    const swap = (list: Slide[]) => list.map((sl) => (sl.id === updated.id ? updated : sl));
    const nextCollection = collection?.kind === 'slides' ? { ...collection, slides: swap(collection.slides) } : collection;
    if (nextCollection !== collection) setCollection(nextCollection);
    if (preview && 'slide' in preview && preview.slide.id === updated.id) setPreview({ slide: updated });
    if (live && 'slide' in live && live.slide.id === updated.id) broadcastSlide(updated, nextCollection);
    const part = partOf(updated.id);
    if (!part) {
      toast.success('Changed for now');
      return;
    }
    const saved: Service = {
      ...part.service,
      sections: part.service.sections.map((sec) => ({ ...sec, subsections: sec.subsections.map((it) => (it.id === part.item.id ? { ...it, slides: swap(it.slides) } : it)) })),
    };
    try {
      await ServiceStorage.saveService(saved);
      setServices((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
      toast.success(`Saved to ${saved.name.replace(/^Sample: /, '')}`);
    } catch {
      toast.error('Could not save the change', { description: 'It is on the screens for now. Try again, or edit it on the Services page.' });
    }
  };

  // ---- Bible translation --------------------------------------------------------------

  /** The translation changed on the live screen: the chapter, Next and the verse on screen follow at once. */
  const changeVersion = async (version: BibleVersionType) => {
    toast.success(`Verses now show in ${BibleParser.getVersionLabel(version)}`);
    const refetch = (v: BibleVerse) => BibleParser.getVerse(v.book, v.chapter, v.verse);
    if (collection?.kind === 'chapter') {
      const verses = await chapterVerses(collection.book, collection.chapter);
      if (verses.length) setCollection({ ...collection, verses });
    }
    if (preview && 'verse' in preview) {
      const v = await refetch(preview.verse);
      if (v) setPreview({ verse: v });
    }
    if (live && 'verse' in live) {
      const v = await refetch(live.verse);
      if (v) {
        const shown: DisplayedVerse = { ...v, timestamp: new Date() };
        syncService.broadcast({ type: 'VERSE_UPDATE', data: { verse: shown, timestamp: shown.timestamp } });
      }
    }
  };
  const openBibleSettings = () => {
    setSettingsPane('bible');
    setShowSettings(true);
  };

  // ---- Moving on by time ------------------------------------------------------------

  const parts = useMemo(() => timelineParts(service), [service]);
  // The run sheet on any screen follows the part on air (never while practising: the room never sees practice)
  // Who serves today shows on it too, from the booth's kept copy of Voice Verses Online (D57)
  const [servingKept, setServingKept] = useState(0);
  useEffect(() => {
    const kept = () => setServingKept((n) => n + 1);
    window.addEventListener(TODAY_CHANGED, kept);
    return () => window.removeEventListener(TODAY_CHANGED, kept);
  }, []);
  useEffect(() => {
    if (practising()) return;
    const sheet = buildRunSheet(service, livePart);
    const serving = servingLine(todayFor(keptToday(), service?.id));
    saveRunSheet(sheet && serving.length ? { ...sheet, serving } : sheet);
  }, [service, livePart, servingKept]);
  useEffect(() => recordingService(service?.name ?? '', service?.id ?? ''), [service?.name, service?.id]);
  const timedPart = livePart ? parts.find((p) => p.item.id === livePart.id) : undefined;
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    if (!autoAdvance || !timedPart) return;
    setTick(Date.now());
    const timer = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [autoAdvance, timedPart?.item.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const partLeft = autoAdvance && timedPart && livePart ? livePart.at + timedPart.minutes * 60_000 - tick : null;
  // The sermon, and a verse on screen, never move on by themselves: the preacher decides
  const holdPart = !!timedPart && (/word|sermon|message|preach|teach/i.test(`${timedPart.section} ${timedPart.item.name}`) || !!liveVerse || !!capture);
  const partDue = partLeft !== null && partLeft <= 0;
  const movedOn = useRef<string | null>(null);
  useEffect(() => {
    if (!partDue || holdPart || !service || !timedPart || movedOn.current === timedPart.item.id) return;
    const next = parts[parts.indexOf(timedPart) + 1];
    if (!next) return;
    movedOn.current = timedPart.item.id;
    // A schedule is not proof the next part has begun: the logo, the part in Next, and a question
    const length = timedPart.minutes >= 1 ? `${Math.round(timedPart.minutes)} minute${Math.round(timedPart.minutes) === 1 ? '' : 's'}` : `${Math.round(timedPart.minutes * 60)} seconds`;
    askToMoveOn(service, next.item, `Moving on · ${timedPart.item.name} had ${length}`);
  }, [partDue, holdPart]); // eslint-disable-line react-hooks/exhaustive-deps
  const partLeftLabel =
    partLeft === null ? undefined : partLeft > 0 ? `${Math.floor(partLeft / 60000)}:${String(Math.floor((partLeft % 60000) / 1000)).padStart(2, '0')} left` : holdPart ? 'time up' : asking ? 'waiting for you' : 'moving on';

  // The countdown a part in Next will start, shown in the Next picture (what the room will see)
  const nextPart = preview && 'slide' in preview ? partOf(preview.slide.id)?.item : undefined;
  const nextCountdown: { countdown: Countdown; remaining: number } | null =
    nextPart?.countdown?.enabled && nextPart.autoStartCountdown !== false && partCountdown.current?.itemId !== nextPart.id
      ? (() => {
          const c = { ...countdownFromConfig(nextPart.countdown!, nextPart.name), id: `next-${nextPart.id}` };
          return { countdown: c, remaining: c.endsAt - Date.now() };
        })()
      : null;
  // The service part whose slides are in the middle (none for a song from the library or a chapter)
  const loadedPart = collection?.kind === 'slides' && collection.slides[0] ? partOf(collection.slides[0].id)?.item : undefined;

  // ---- What spirit will do next (1.18.0) ------------------------------------------------------------

  const spiritState = useSpiritState();
  const levelWord = (m: 'off' | 'learning' | 'next' | 'handsfree') => (m === 'handsfree' ? 'Hands-free' : m === 'learning' ? 'Learning' : 'Ready in Next');
  const countdownFor = partCountdown.current?.itemId;
  const spiritExpect: SpiritExpectation[] = useMemo(() => {
    if (!service || spiritState.level === 'off') return [];
    const out: SpiritExpectation[] = [];
    const flat = service.sections.flatMap((sec) => sec.subsections.map((item) => ({ item, name: item.name, section: sec.name })));
    const at = flat.findIndex((p) => p.item.id === (livePart?.id ?? currentItemId));
    const after = flat.slice(at + 1).find((p) => p.item.slides.length);
    const liveSlide = live && 'slide' in live ? live.slide : null;
    // A countdown running for the part on screen
    if (countdownFor && after && countdownFor === livePart?.id && moveModeIn(spiritState, 'countdown-end', spiritPaused) !== 'off')
      out.push({ what: after.name, when: 'when the countdown ends', level: levelWord(moveModeIn(spiritState, 'countdown-end', spiritPaused)) });
    // A song on screen with a song after it
    if (liveSlide?.type === 'lyrics' && after && after.item.slides.every((sl) => sl.type === 'lyrics') && moveModeIn(spiritState, 'next-song', spiritPaused) !== 'off')
      out.push({ what: after.name, when: 'when this song reaches its last slide', level: levelWord(moveModeIn(spiritState, 'next-song', spiritPaused)) });
    // Cues that would get the next part (or the one after) ready
    if (features.momentAutopilot) {
      for (const target of flat.slice(at + 1, at + 3)) {
        if (out.length >= 3) break;
        const cues = spiritState.cues.filter((c) => !c.off && (!c.types?.length || c.types.includes(serviceType(service))));
        const own = cues.filter((c) => c.part && c.part.toLowerCase() === target.name.toLowerCase());
        const kinds = (Object.keys(BUILTIN_MOMENT_PHRASES) as MomentKind[]).filter((k) => partForMoment(k, flat, at) === flat.indexOf(target));
        const said = [...own, ...cues.filter((c) => c.moment && kinds.includes(c.moment))].slice(0, 2);
        if (said.length) out.push({ what: target.name, when: `when the preacher says ${said.map((c) => `“${c.phrase}”`).join(' or ')}`, level: levelWord(cueModeIn(spiritState, said[0].id, spiritPaused)) });
      }
    }
    if (features.sermonPoints && at >= 0 && /word|sermon|message|preach|teach/i.test(`${flat[at].section} ${flat[at].name}`) && out.length < 3)
      out.push({ what: 'A point slide', when: 'when the preacher says “point number…”', level: levelWord(cueModeIn(spiritState, 'builtin:point:number', spiritPaused)) });
    return out.slice(0, 3);
  }, [service, spiritState, spiritPaused, livePart?.id, currentItemId, live, countdownFor, features.momentAutopilot, features.sermonPoints]);
  const todayScore = useMemo(() => {
    if (!service) return { right: 0, total: 0 };
    const sum = serviceSummary(spiritState, service.id);
    return sum.serviceId === service.id ? { right: sum.right, total: sum.right + sum.wrong + sum.manual } : { right: 0, total: 0 };
  }, [service, spiritState]);

  const describeLive = (item: Live): string => {
    if (!item) return 'Nothing on screen';
    if ('verse' in item) return `${item.verse.book} ${item.verse.chapter}:${item.verse.verse}`;
    const sl = item.slide;
    return sl.type === 'lyrics' ? `${sl.songTitle}${sl.sectionLabel ? ` · ${sl.sectionLabel}` : ''}` : sl.title || 'Slide';
  };
  const predicted = prediction && preview && 'verse' in preview && verseKey(preview.verse) === prediction.key;
  const nextLabel = !preview
    ? sendMode === 'auto' ? 'what comes next appears here' : 'waits here for Take'
    : cue && 'slide' in preview && preview.slide.id === cue.id
      ? `${cue.part && cue.part !== describeLive(preview) ? `${cue.part}: ` : ''}${describeLive(preview)} · ${cue.note} · Take to show it`
      : predicted
      ? `${describeLive(preview)} · likely next (${prediction.reason.charAt(0).toLowerCase()}${prediction.reason.slice(1)}) · Take to show it`
      : `${describeLive(preview)} · ${sendMode === 'auto' && 'verse' in preview && liveVerse ? 'goes up when this verse ends' : 'waiting for Take'}`;

  const doing = songMode
    ? 'following the singers'
    : passage
      ? `following ${passage.book} ${passage.chapter}`
      : liveVerse
        ? `following ${liveVerse.book} ${liveVerse.chapter}`
        : 'waiting for scripture';

  // The live look's colours light the window softly
  const { templates, assignments } = useTemplates();
  const team = useColorTeam();
  const look = withTeamColors(templateFor(templates, assignments, 'projection', live && 'slide' in live && live.slide.type === 'lyrics' ? 'lyrics' : 'scripture'), team);
  const glowA = look.background.color;
  const glowB = look.background.gradient?.to ?? team.colors.primary;

  const paletteActions: PaletteAction[] = [
    { id: 'clear', label: 'Clear the words off the screens', hint: 'Esc', icon: 'clear', run: clearText },
    { id: 'logo', label: 'Show the logo', icon: 'logo', run: () => showLogo(service?.id) },
    listening
      ? { id: 'stop', label: 'Stop listening', icon: 'mic', run: () => stopListening() }
      : { id: 'listen', label: 'Start listening', icon: 'mic', run: startListening },
    { id: 'song', label: songMode ? 'Back to scripture (song mode off)' : 'Song mode: follow the singing', icon: 'song', run: toggleSong },
    { id: 'mode', label: sendMode === 'auto' ? 'Ask before showing verses' : 'Show verses by themselves (Auto)', icon: 'timer', run: () => setSendMode(sendMode === 'auto' ? 'preview' : 'auto') },
    { id: 'click', label: clickMode === 'live' ? 'Picking a slide puts it in Next first' : 'Picking a slide shows it straight away', icon: 'timer', run: () => setClickMode(clickMode === 'live' ? 'next' : 'live') },
    { id: 'screens', label: 'Screens: where each output goes', icon: 'screens', run: () => navigate('/display-manager') },
    { id: 'settings', label: 'Settings', icon: 'settings', run: () => setShowSettings(true) },
  ];

  const library = (
    <LibraryPanel
      chapter={collection?.kind === 'chapter' ? { book: collection.book, chapter: collection.chapter } : liveVerse ? { book: liveVerse.book, chapter: liveVerse.chapter } : null}
      recent={recent}
      songs={songs}
      services={services}
      state={libraryState}
      onRetry={retryLibrary}
      onAddSong={(from) => navigate(from === 'songselect' ? '/media-library?from=songselect' : '/media-library')}
      onPlanService={() => navigate('/service-planner')}
      onSearch={search}
      onChapter={(book, chapter) => loadChapter(book, chapter)}
      onVerse={(verse) => void choose({ verse })}
      onSong={(song) => { pickSong(song); setShowLibrary(false); }}
      onServiceItem={(svc, item) => { loadServiceItem(svc, item); setShowLibrary(false); }}
      currentServiceId={service?.id}
      currentItemId={currentItemId}
      versionSwitcher={<VersionSwitcher onChange={changeVersion} onMore={openBibleSettings} />}
    />
  );

  return (
    <div
      className="relative h-screen min-h-[640px] grid grid-rows-[64px_auto_minmax(0,1fr)] grid-cols-[minmax(0,1fr)] bg-background text-foreground overflow-hidden max-[1000px]:h-auto max-[1000px]:overflow-visible"
      style={practice ? { paddingBottom: 52 } : undefined}
    >
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.22] transition-[background] duration-1000"
        style={{ background: `radial-gradient(45% 60% at 82% 40%, ${glowA}, transparent 70%), radial-gradient(35% 45% at 72% 95%, ${glowB}, transparent 70%)` }}
        aria-hidden="true"
      />

      {/* Top bar: the service, the one status, the clock */}
      <header className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-4 px-6">
        <div className="flex items-center gap-2 min-w-0">
          <button type="button" onClick={() => setShowLibrary(true)} className="min-[1900px]:hidden w-10 h-10 rounded-xl grid place-items-center text-muted-foreground hover:bg-muted hover:text-foreground" title="Library: Bible, songs and services" aria-label="Library" data-guide="library">
            <PanelLeft className="w-5 h-5" />
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="flex items-center gap-2.5 min-w-0 rounded-xl px-2 py-1 hover:bg-muted text-left" title="Go to another page">
                <img src={`${import.meta.env.BASE_URL}cornerstone-logo.png`} alt="" className="w-8 h-8 object-contain flex-shrink-0" />
                <span className="min-w-0 leading-tight">
                  <b className="block text-[15px] font-semibold tracking-[-0.01em] truncate">{service?.name ?? 'Voice Verses'}</b>
                  <span className="block text-[13px] text-muted-foreground truncate">{service ? new Date(service.date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) : 'Live'}</span>
                </span>
                <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuItem onSelect={() => navigate('/service-planner')}>Plan services</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate('/presenter')}>Presenter</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate('/media-library')}>Pictures, videos and songs</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate('/templates')}>Looks and colour teams</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate('/display-manager')}>Screens</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate('/training')}>Training</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setShowSettings(true)}>Settings</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <StatusCapsule
          listening={listening}
          connecting={connecting}
          volume={volume}
          muted={muted}
          songMode={songMode}
          doing={doing}
          sendMode={sendMode}
          onListen={startListening}
          onStop={() => stopListening()}
          onToggleMute={() => {
            const next = !muted;
            setMuted(next);
            speech.current?.setMicrophoneMuted(next);
          }}
          onToggleSong={toggleSong}
          onSendMode={setSendMode}
        />

        <div className="flex items-center justify-end gap-1.5">
          <WhoChip compact className="hidden lg:inline-flex mr-1" />
          <DevicesControl />
          {features.boothCheck && <BoothCheckLight service={service} serviceIsToday={!!service && todays.some((s) => s.id === service.id)} onFix={fixBooth} />}
          <button type="button" onClick={() => setShowPalette(true)} data-guide="search" className="w-10 h-10 rounded-xl grid place-items-center text-muted-foreground hover:bg-muted hover:text-foreground" title="Find a verse, song or action (⌘K)" aria-label="Search">
            <Search className="w-5 h-5" />
          </button>
          <AlertControl className="h-9 hidden xl:flex" />
          <CountdownControl className="h-9 hidden xl:flex" />
          <button type="button" onClick={() => setShowSettings(true)} data-guide="settings" className="w-10 h-10 rounded-xl grid place-items-center text-muted-foreground hover:bg-muted hover:text-foreground" title="Settings" aria-label="Settings">
            <Settings className="w-5 h-5" />
          </button>
          <div className="text-right leading-tight ml-2">
            <b className="block text-xl font-semibold tabular-nums tracking-[-0.01em] whitespace-nowrap">{new Date(0, 0, 0, Math.floor(nowMinutes / 60), Math.floor(nowMinutes % 60)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</b>
            {end && <span className={`text-[12.5px] ${end.over > 0 ? 'text-orange-500' : 'text-muted-foreground'}`}>{end.over > 0 ? `${end.over} min over` : `ends ${end.ends}`}</span>}
          </div>
        </div>
      </header>
      {features.guardian && <Guardian listening={listening} muted={muted} lastSound={() => lastSound.current} onFix={fixBooth} service={service && todays.some((s) => s.id === service.id) ? service : null} />}

      <div className="relative">
      <nav className={`relative px-6 pt-1 ${service && spiritState.level !== 'off' ? 'pb-2' : 'pb-4'} flex items-center gap-3`} aria-label="Order of service">
        {todays.length > 1 && <ServicePicker services={todays} currentId={service?.id} onPick={switchService} />}
        <div className="min-w-0 flex-1">
          <ServiceTimeline
            service={service}
            currentId={currentItemId}
            now={nowMinutes}
            timedId={partLeftLabel ? timedPart?.item.id : undefined}
            timeLeft={partLeftLabel}
            onPick={(item) => service && pickPart(service, item)}
            onPlan={() => navigate('/service-planner')}
          />
        </div>
        {service && parts.length > 1 && <AutoAdvanceToggle on={autoAdvance} onChange={setAutoAdvance} />}
      </nav>
      {service && spiritState.level !== 'off' && (
        <div className="px-6 pb-3">
          <SpiritStrip
            paused={spiritPaused}
            type={serviceType(service)}
            expect={spiritExpect}
            score={todayScore}
            onPause={togglePause}
            onOpen={() => {
              setSettingsPane('spirit');
              setShowSettings(true);
            }}
          />
        </div>
      )}
      </div>

      <div
        className={`relative min-h-0 grid grid-cols-[minmax(0,1fr)_clamp(380px,33vw,720px)] max-[1000px]:grid-cols-1 ${
          // Every screen takes more of a wide window: the extra width goes to the screens
          liveView === 'all' ? 'min-[1900px]:grid-cols-[300px_minmax(0,1fr)_clamp(640px,40vw,1240px)]' : 'min-[1900px]:grid-cols-[300px_minmax(0,1fr)_clamp(560px,34vw,900px)]'
        }`}
      >
        <aside className="hidden min-[1900px]:block min-h-0 pl-6 pb-5" aria-label="Library">{library}</aside>

        <NowPane
          title={now.title}
          sub={now.sub}
          steps={stripItems.length ? [] : now.steps}
          titleExtra={collection?.kind === 'chapter' || (!collection && liveVerse) ? <VersionSwitcher onChange={changeVersion} onMore={openBibleSettings} /> : undefined}
          expanded={stripExpanded && stripItems.length > 0}
          strip={
            stripItems.length ? (
              <SlideStrip
                items={stripItems}
                expanded={stripExpanded}
                onExpand={setStripExpanded}
                onPick={(i) => void choose(stripItems[i].item)}
                onTake={(i) => void goLive(stripItems[i].item)}
                onEdit={collection?.kind === 'slides' ? (i) => setEditing(collection.slides[i]) : undefined}
                extra={
                  loadedPart?.countdown?.enabled ? (
                    <span className="text-[13px] text-muted-foreground flex items-center gap-2" data-part-countdown>
                      <span className="h-7 px-2.5 rounded-lg bg-muted/70 text-foreground font-semibold grid place-items-center tabular-nums">
                        Countdown {loadedPart.countdown.mode === 'until' && loadedPart.countdown.untilTime ? `to ${loadedPart.countdown.untilTime}` : `${loadedPart.countdown.durationMinutes}:00`}
                      </span>
                      {partCountdown.current?.itemId === loadedPart.id ? 'running' : loadedPart.autoStartCountdown === false ? 'start it with Countdown' : 'starts with the first slide'}
                    </span>
                  ) : undefined
                }
              />
            ) : undefined
          }
          onStep={pickStep}
          verse={now.verse}
          word={now.word}
          text={now.text}
          next={now.next}
          heard={listening || demo ? `…${transcript.split(' ').slice(-16).join(' ')}` : undefined}
          onSearch={() => setShowPalette(true)}
          empty={
            !collection && !live ? (
              <WelcomePane
                service={service}
                listening={listening}
                demoPlaying={!!demo}
                onItem={loadServiceItem}
                onListen={startListening}
                onDemo={() => void startDemo()}
                onVerse={(r) => void search(r)}
                onSearch={() => setShowPalette(true)}
                onPlan={() => navigate('/service-planner')}
              />
            ) : undefined
          }
        >
          {demo && (
            <div className="flex flex-wrap items-center gap-3 p-3 pl-4 rounded-[18px] bg-card shadow-[0_1px_1px_rgba(0,0,0,.3),0_12px_36px_rgba(0,0,0,.35)]" data-demo>
              <span className="w-2.5 h-2.5 rounded-full bg-primary animate-pulse-soft flex-shrink-0" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="m-0 text-[15px] font-semibold">Demo: {demo.caption}</p>
                <p className="m-0 text-[13px] text-muted-foreground">
                  {demo.practice
                    ? 'Played through the real listening engine, as if it had been heard. Practice: only this screen shows it.'
                    : 'Played through the real listening engine, as if it had been heard. It uses the real screens.'}
                </p>
              </div>
              <button type="button" onClick={() => stopDemo()} className="h-9 px-3.5 rounded-xl bg-muted text-sm font-semibold hover:bg-muted/70">
                Stop the demo
              </button>
            </div>
          )}
          {capture && (
            <div className="flex flex-wrap items-center gap-3 p-3 pl-4 rounded-[18px] bg-card shadow-[0_1px_1px_rgba(0,0,0,.3),0_12px_36px_rgba(0,0,0,.35)]" data-capture>
              <span className="w-2.5 h-2.5 rounded-full bg-primary animate-pulse-soft flex-shrink-0" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="m-0 text-[15px] font-semibold">Showing a new song as it is sung</p>
                <p className="m-0 text-[13px] text-muted-foreground">
                  {capture.lines.length} {capture.lines.length === 1 ? 'line' : 'lines'} so far. It is kept as a draft song when you stop.
                </p>
              </div>
              <button type="button" onClick={() => void stopCapture()} className="h-9 px-3.5 rounded-xl bg-primary/20 text-sm font-semibold hover:bg-primary/30">
                Stop and save
              </button>
            </div>
          )}
          <SuggestionBar
            suggestions={suggestions}
            inNextId={previewSuggestionId}
            onUse={previewSuggestion}
            onShowNow={sendSuggestion}
            onDismiss={(s) => setSuggestions((prev) => prev.filter((o) => o.id !== s.id))}
            onDismissAll={() => setSuggestions([])}
          />
        </NowPane>

        <ScreensColumn
          practice={practice}
          live={live}
          logo={logo}
          next={preview}
          countdown={countdown}
          remaining={remaining}
          liveLabel={describeLive(live)}
          nextLabel={nextLabel}
          progress={liveProgress}
          onNotThis={cue && preview && 'slide' in preview && preview.slide.id === cue.id && spiritPending.current?.slideId === cue.id ? notThis : undefined}
          onTake={() => (preview ? sendPreview() : step(1))}
          onClear={clearText}
          onLogo={() => showLogo(service?.id)}
          clickMode={clickMode}
          onClickMode={setClickMode}
          onEditLive={live && 'slide' in live ? () => setEditing(live.slide) : undefined}
          onEditNext={preview && 'slide' in preview ? () => setEditing(preview.slide) : undefined}
          nextCountdown={nextCountdown}
          view={liveView}
          onView={setLiveView}
          ask={
            asking
              ? {
                  why: asking.why,
                  question: `Has ${asking.name} started?`,
                  detail: `The screens ${logo ? 'show the logo' : 'stay clear (no logo is set)'} until you say. Show it does what Take does. If spirit hears ${asking.name} begin, it asks again.`,
                  onNotYet: () => void notYet(),
                  onShow: sendPreview,
                }
              : null
          }
          onChooseScreens={() => {
            setSettingsPane('screens');
            setShowSettings(true);
          }}
        />
      </div>

      <Sheet open={showLibrary} onOpenChange={setShowLibrary}>
        <SheetContent side="left" className="w-[360px] sm:max-w-[360px] p-4 pt-12">
          <SheetTitle className="sr-only">Library</SheetTitle>
          {library}
        </SheetContent>
      </Sheet>

      <QuickEdit
        slide={editing}
        where={editing ? editWhere(editing) : ''}
        live={!!editing && !!live && 'slide' in live && live.slide.id === editing.id}
        onClose={() => setEditing(null)}
        onSave={(sl) => void saveEdit(sl)}
        onDesigner={partOf(editing?.id ?? '') ? () => { setEditing(null); navigate('/service-planner'); } : undefined}
      />

      <CommandPalette
        open={showPalette}
        onOpenChange={setShowPalette}
        songs={songs}
        service={service}
        actions={paletteActions}
        onReference={search}
        onSong={pickSong}
        onServiceItem={(item) => service && pickPart(service, item)}
      />

      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent className="max-w-[1360px] w-[calc(100vw-48px)] h-[calc(100dvh-56px)] max-h-[960px] p-0 overflow-hidden gap-0 border-0 sm:rounded-[18px] shadow-[0_24px_64px_rgba(0,0,0,.5),0_0_0_1px_rgba(255,245,255,.07)] [&>button.absolute]:hidden">
          <DialogTitle className="sr-only">Settings</DialogTitle>
          <SettingsPanel
            onClose={() => setShowSettings(false)}
            key={`${settingsPane}-${settingsKey}`}
            initial={settingsPane}
            service={service}
            serviceIsToday={!!service && todays.some((s) => s.id === service.id)}
          />
        </DialogContent>
      </Dialog>
      <Dialog open={!!howItWent} onOpenChange={(o) => !o && setHowItWent(null)}>
        <DialogContent className="vvs max-w-[760px] max-h-[calc(100dvh-56px)] overflow-y-auto p-7 gap-0 border-0 sm:rounded-[18px]" style={{ background: 'var(--s-win)' }} data-how-it-went>
          <DialogTitle className="text-[22px] font-bold tracking-[-0.02em] mb-4">How {service?.name.replace(/^Sample: /, '') ?? 'the service'} went</DialogTitle>
          {howItWent && <SpiritSummary summary={serviceSummary(spiritState, howItWent)} spirit={spiritState} title="spirit in this service" />}
          <div className="flex justify-end mt-5">
            <button type="button" className="st-btn primary" onClick={() => setHowItWent(null)}>
              Done
            </button>
          </div>
        </DialogContent>
      </Dialog>
      <BoothSetup
        open={showSetup}
        onClose={() => setShowSetup(false)}
        onSettings={(pane) => {
          setSettingsPane(pane);
          setShowSettings(true);
        }}
        onDemo={() => void startDemo({ practice: true })}
      />
      <ApiKeyDialog
        open={showApiKey}
        onClose={(saved) => {
          setShowApiKey(false);
          if (saved) startListening();
        }}
      />
    </div>
  );
};
