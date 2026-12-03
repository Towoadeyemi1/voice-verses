import { BibleVerse } from '@/types/bible';
import { Slide } from '@/types/service';
import type { Countdown } from '@/lib/countdown';
import type { ScreenAlert } from '@/lib/alerts';
import { isNetworkViewer, NetworkSnapshot } from '@/lib/networkView';
import { saveRunSheet } from '@/lib/runSheet';
import { saveAssignments, saveTemplates } from '@/lib/templates';
import { BibleParser } from '@/lib/bibleParser';
import { loadTeams, saveTeams, setActiveTeam, setTeamsFollowMonths, teamsFollowMonths } from '@/lib/colorTeams';
import { loadShapes, saveShapes } from '@/lib/screenShapes';
import { PRACTICE_CHANGED, practising } from '@/lib/practice';
import { publish } from '@/core/bus';
import type { EventMap } from '@/core/events';

export type SyncMessage = {
  type: 'VERSE_UPDATE' | 'STATUS_UPDATE' | 'SLIDE_UPDATE' | 'LOGO' | 'COUNTDOWN' | 'ALERT';
  data: {
    verse?: BibleVerse | null;
    timestamp?: Date;
    isListening?: boolean;
    transcript?: string;
    slide?: Slide | null;
    index?: number;
    slideIndex?: number;
    allSlides?: Slide[];
    /** The next few slides of the service, for the confidence monitor */
    upcoming?: Slide[];
    /** Notes for the stage monitor only: the slide's own, else its part's (1.19.7) */
    notes?: string;
    /** The part of the service the slide belongs to ("The reading"), for the stage monitor (1.19.21) */
    part?: string;
    /** After the last slide of a part: the next part of the service and its first slides (1.19.21) */
    nextPart?: { name: string; slides: Slide[] };
    logoUrl?: string;
    /** The first running countdown, or null (for screens from older versions) */
    countdown?: Countdown | null;
    /** Every running countdown, each on its own screens */
    countdowns?: Countdown[];
    /** The first alert on screen, or null (for screens from older versions) */
    alert?: ScreenAlert | null;
    /** Every alert on screen (nursery, car, a note for the preacher), each on its own screens */
    alerts?: ScreenAlert[];
  };
};

/** Message types that change what is on screen; the latest one is kept so windows can catch up. */
const LIVE_TYPES = new Set<SyncMessage['type']>(['VERSE_UPDATE', 'SLIDE_UPDATE', 'LOGO']);
const LIVE_KEY = 'voice-verses-live';
// A countdown runs alongside what is on screen, so it is kept separately
const COUNTDOWN_KEY = 'voice-verses-countdown';
const ALERT_KEY = 'voice-verses-alert';

/**
 * Keeps the operator window and the output windows (projection, confidence,
 * lower third, monitors) in step. Each window that opens or reloads starts
 * from current(), so a screen reopened mid-service shows what is live instead
 * of going blank.
 */
/** What a screen message means for the rest of the app, as an event on the bus. */
function announce(message: SyncMessage) {
  const d = message.data;
  if (message.type === 'VERSE_UPDATE' && d.verse) {
    const v = d.verse;
    const translation = BibleParser.getVersionLabel();
    publish('live.changed', { kind: 'verse', reference: `${v.book} ${v.chapter}:${v.verse}`, translation, text: v.text, verse: { book: v.book, chapter: v.chapter, verse: v.verse, text: v.text } }, 'live');
  } else if (message.type === 'SLIDE_UPDATE') {
    const sl = d.slide as (Slide & { content?: string; songTitle?: string; sectionLabel?: string; title?: string; verse?: { book: string; chapter: number; verse: number; text: string } }) | null | undefined;
    // A scripture slide from a service says which verse it is, and its words (1.19.30)
    const v = sl?.type === 'scripture' && sl.verse ? sl.verse : null;
    const content = typeof sl?.content === 'string' ? sl.content : v?.text;
    const live: EventMap['live.changed'] = sl
      ? {
          kind: 'slide',
          text: content,
          ...(v ? { reference: `${v.book} ${v.chapter}:${v.verse}`, translation: BibleParser.getVersionLabel(), verse: { book: v.book, chapter: v.chapter, verse: v.verse, text: v.text } } : {}),
          slide: { id: sl.id, type: sl.type, title: sl.title, songTitle: sl.songTitle, sectionLabel: sl.sectionLabel, content },
        }
      : { kind: 'clear' };
    publish('live.changed', live, 'live');
  } else if (message.type === 'LOGO') publish('live.changed', { kind: 'logo' }, 'live');
  else if (message.type === 'COUNTDOWN') publish('countdown.changed', { running: (d.countdowns ?? (d.countdown ? [d.countdown] : [])).length }, 'outputs');
  else if (message.type === 'ALERT') {
    const alerts = d.alerts ?? (d.alert ? [d.alert] : []);
    publish('alert.changed', { count: alerts.length, text: alerts[0]?.text }, 'outputs');
  }
}

class SyncService {
  private channel: BroadcastChannel | null = null;
  private listeners: Set<(message: SyncMessage) => void> = new Set();
  /** In practice (lib/practice.ts): what this window shows instead of the room; undefined until practice changes it */
  private practiceLive: SyncMessage | null | undefined = undefined;

  constructor() {
    if (isNetworkViewer) {
      this.followNetwork();
      return;
    }
    if (typeof window !== 'undefined') window.addEventListener(PRACTICE_CHANGED, () => this.practiceChanged());
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      this.channel = new BroadcastChannel('cornerstone-bible-sync');
      this.channel.onmessage = (event) => {
        this.listeners.forEach(listener => listener(event.data));
      };
    }
  }

  broadcast(message: SyncMessage) {
    // Every module hears what the screens show through the event bus (1.19.4, D33)
    announce(message);
    // Practice: this window alone sees it; no screen, no other window, no report
    if (practising()) {
      if (LIVE_TYPES.has(message.type)) this.practiceLive = message;
      this.listeners.forEach((listener) => listener(message));
      return;
    }
    if (LIVE_TYPES.has(message.type)) this.remember(message);
    // Licensed online text that goes on screen is reported to its publisher
    if (message.type === 'VERSE_UPDATE' && message.data.verse) void BibleParser.reportShown(message.data.verse);
    if (message.type === 'COUNTDOWN') this.rememberCountdowns(message.data.countdowns ?? (message.data.countdown ? [message.data.countdown] : []));
    if (message.type === 'ALERT') this.rememberAlerts(message.data.alerts ?? (message.data.alert ? [message.data.alert] : []));

    // Same-window listeners first, then other windows
    this.listeners.forEach(listener => listener(message));
    this.channel?.postMessage(message);
  }

  /** What is on screen now (in practice, in this window), or null if nothing has been shown yet. */
  current(): SyncMessage | null {
    if (practising() && this.practiceLive !== undefined) return this.practiceLive;
    return this.onScreens();
  }

  /** When practice ends, this window goes back to what the room has been showing all along. */
  private practiceChanged() {
    if (practising()) return;
    this.practiceLive = undefined;
    const room: SyncMessage = this.onScreens() ?? { type: 'SLIDE_UPDATE', data: { slide: null } };
    const countdowns = this.currentCountdowns();
    const alerts = this.currentAlerts();
    for (const message of [
      room,
      { type: 'COUNTDOWN', data: { countdowns, countdown: countdowns[0] ?? null } },
      { type: 'ALERT', data: { alerts, alert: alerts[0] ?? null } },
    ] as SyncMessage[])
      this.listeners.forEach((listener) => listener(message));
  }

  /** What the screens in the room show now, even while this window practises. */
  onScreens(): SyncMessage | null {
    try {
      const saved = localStorage.getItem(LIVE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  }

  /** Every running countdown. */
  currentCountdowns(): Countdown[] {
    try {
      const saved = JSON.parse(localStorage.getItem(COUNTDOWN_KEY) || 'null');
      return Array.isArray(saved) ? saved : saved ? [saved] : [];
    } catch {
      return [];
    }
  }

  /** The first running countdown, if any. */
  currentCountdown(): Countdown | null {
    return this.currentCountdowns()[0] ?? null;
  }

  showLogo(logoUrl: string) {
    this.broadcast({ type: 'LOGO', data: { logoUrl } });
  }

  subscribe(callback: (message: SyncMessage) => void) {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  /**
   * On another device (network outputs): follow the operator's computer. Its
   * templates, logo and translation are stored here so the screens draw the same.
   */
  private followNetwork() {
    let lastLive = '';
    let lastCountdown = '';
    let lastAlert = '';
    const source = new EventSource('/live');
    source.onmessage = (event) => {
      const state = JSON.parse(event.data) as NetworkSnapshot;
      try {
        saveTemplates(state.templates);
        saveAssignments(state.assignments);
        if (state.logo) localStorage.setItem('global-service-logo', state.logo);
        else localStorage.removeItem('global-service-logo');
        localStorage.setItem('cornerstone-bible-version', state.bibleVersion);
        const team = state.colorTeam;
        if (team && JSON.stringify(loadTeams()) !== JSON.stringify([team])) {
          saveTeams([team]);
          setActiveTeam(team.id);
        }
        if (team && teamsFollowMonths()) setTeamsFollowMonths(false);
        if (state.shapes && JSON.stringify(loadShapes()) !== JSON.stringify(state.shapes)) saveShapes(state.shapes);
        if (state.runSheet !== undefined) saveRunSheet(state.runSheet);
        window.dispatchEvent(new StorageEvent('storage'));
      } catch {
        // Storage full: keep showing with what is there
      }
      const live = JSON.stringify(state.live);
      if (state.live && live !== lastLive) {
        this.remember(state.live);
        this.listeners.forEach((listener) => listener(state.live!));
      }
      lastLive = live;
      const countdowns = state.countdowns ?? (state.countdown ? [state.countdown] : []);
      const countdown = JSON.stringify(countdowns);
      if (countdown !== lastCountdown) {
        const message: SyncMessage = { type: 'COUNTDOWN', data: { countdowns, countdown: countdowns[0] ?? null } };
        this.rememberCountdowns(countdowns);
        this.listeners.forEach((listener) => listener(message));
      }
      lastCountdown = countdown;
      const alerts = state.alerts ?? (state.alert ? [state.alert] : []);
      const alert = JSON.stringify(alerts);
      if (alert !== lastAlert) {
        const message: SyncMessage = { type: 'ALERT', data: { alerts, alert: alerts[0] ?? null } };
        this.rememberAlerts(alerts);
        this.listeners.forEach((listener) => listener(message));
      }
      lastAlert = alert;
    };
  }

  /** Every alert on screen. */
  currentAlerts(): ScreenAlert[] {
    try {
      const saved = JSON.parse(localStorage.getItem(ALERT_KEY) || 'null');
      return Array.isArray(saved) ? saved : saved ? [saved] : [];
    } catch {
      return [];
    }
  }

  private rememberAlerts(alerts: ScreenAlert[]) {
    try {
      if (alerts.length) localStorage.setItem(ALERT_KEY, JSON.stringify(alerts));
      else localStorage.removeItem(ALERT_KEY);
    } catch {
      // Storage full: reopened windows miss the alert until it changes
    }
  }

  private rememberCountdowns(countdowns: Countdown[]) {
    try {
      if (countdowns.length) localStorage.setItem(COUNTDOWN_KEY, JSON.stringify(countdowns));
      else localStorage.removeItem(COUNTDOWN_KEY);
    } catch {
      // Storage full: reopened windows miss the countdown until it changes
    }
  }

  private remember(message: SyncMessage) {
    // The whole service can be large (images); outputs only need the next few slides
    const { allSlides: _allSlides, ...data } = message.data;
    try {
      localStorage.setItem(LIVE_KEY, JSON.stringify({ type: message.type, data }));
    } catch {
      // Storage full: windows that reopen will wait for the next change
    }
  }

  close() {
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
  }
}

export const syncService = new SyncService();
