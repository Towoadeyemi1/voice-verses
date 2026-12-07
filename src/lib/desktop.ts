/**
 * Bridge exposed by the Electron preload script (electron/preload.cjs).
 * Undefined when running in a normal browser.
 */
export type SecretName = 'openai' | 'anthropic' | 'planningcenter';

export interface SerializedRequest {
  url: string;
  method: string;
  headers: [string, string][];
  body?: string;
}

export interface SerializedResponse {
  status: number;
  statusText: string;
  headers: [string, string][];
  body: string;
}

export type SpeechWorkerEvent =
  | { type: 'partial'; session: number; text: string }
  | { type: 'final'; session: number; text: string; start: number; end: number }
  | { type: 'progress'; session: number; seconds: number }
  | { type: 'done'; session: number }
  | { type: 'error'; session?: number; message: string };

export interface ProPresenterConnection {
  host: string;
  port: number;
}

export interface ProPresenterStatus {
  name: string;
  version: string;
  hasMessage: boolean;
  /** The message exists and has {Verse} and {Reference} tokens (or ProPresenter doesn't list its tokens) */
  messageReady: boolean;
  /** ProPresenter didn't say which tokens the message has: send a test verse to check */
  tokensUnconfirmed?: boolean;
  /** The token names ProPresenter reports for the message */
  tokens?: string[];
}

export interface ProPresenterThemeSlide {
  id: { uuid: string; name: string; index: number };
  label: string;
}

/**
 * Updates (1.19.9, electron/updates.js). `how`: "restart" installs by itself (Windows, a signed
 * Mac); "installer" means the operator opens the downloaded installer (an unsigned Mac).
 */
export interface UpdateState {
  status: 'unsupported' | 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'downloaded' | 'error';
  current: string;
  how?: 'restart' | 'installer';
  version?: string;
  percent?: number;
  error?: string;
  checkedAt?: number;
  /** The release page */
  page?: string;
  /** The downloaded installer (unsigned Mac) */
  file?: string;
}

/** What Settings → Other apps and devices shows (the local API, 1.19.5) */
export type ApiScope = 'read' | 'control' | 'write';
export interface ApiWebhook {
  id: string;
  url: string;
  types: string[];
  createdAt: string;
  failures: number;
  paused: boolean;
}
export interface ApiDevice {
  id: string;
  name: string;
  scopes: ApiScope[];
  createdAt: string;
  lastUsed: string | null;
  /** What it last did: Take, Next, Show… (1.19.29) */
  lastAction?: string | null;
  /** Why its key no longer works, in words (unused too long, or paired before the secure connection) */
  stopped?: string | null;
  webhooks: ApiWebhook[];
}
/** Something a device did, or the booth did about devices (1.19.29); kept 7 days */
export interface ApiActivity {
  at: string;
  device: string | null;
  deviceId: string | null;
  action: string;
  detail: string;
}
export interface ApiOverview {
  pairing: { code: string; scopes: ApiScope[]; expires: number } | null;
  devices: ApiDevice[];
  /** Event streams open now */
  listening: number;
  /** Control from devices paused by the booth (1.19.29) */
  paused?: boolean;
  /** The device whose sound the booth is receiving now (1.19.32) */
  listeningTo?: string | null;
  /** A key stops working after this many days unused; 0 = never */
  keyLifetimeDays?: number;
  activity?: ApiActivity[];
  secure?: { port: number; fingerprint: string; short: string } | null;
}
export interface ApiStatus extends ApiOverview {
  enabled: boolean;
  running: boolean;
  port: number;
  /** e.g. https://192.168.1.20:47101/api/v1 (the encrypted connection, 1.19.29) */
  urls: string[];
  /** The certificate's fingerprint, and its first 12 characters as people read it */
  fingerprint?: string | null;
  short?: string | null;
}
/** A booth found on the network (1.19.30) */
export interface FoundBooth {
  label: string;
  host: string;
  port: number;
  fingerprint: string;
  /** "4F2A 91C3 7B0E", to check against the booth's screen */
  short: string;
}
export interface BoothStatus {
  paired: boolean;
  connected: boolean;
  problem: string | null;
  name?: string;
  host?: string;
  port?: number;
  short?: string;
  /** This computer's name in the booth */
  device?: string;
  /** Why it isn't connected (1.19.32) */
  reason?: 'reconnecting' | 'not-found' | 'no-network' | 'unpaired' | null;
  /** When it connected (ISO), when the booth was last heard (ms), and a request's last round trip (ms) */
  since?: string | null;
  lastHeard?: number | null;
  rtt?: number | null;
  /** Listen with this computer: off, sending, reconnecting, or refused by the booth (1.19.32) */
  listen?: { state: 'off' | 'sending' | 'reconnecting' | 'refused'; problem: string | null };
}
export interface ApiCommand {
  id: string;
  command: string;
  body: Record<string, unknown>;
  /** The device that asked (1.19.29) */
  by?: { id: string; name: string } | null;
}
export type ApiAnswer = { ok: true; result?: unknown } | { ok: false; status: number; message: string };

export interface NetworkStatus {
  running: boolean;
  port: number;
  viewers: number;
  /** Addresses other devices can open, e.g. http://192.168.1.20:47100/ */
  urls: string[];
}

export interface DisplayInfo {
  id: number;
  label: string;
  width: number;
  height: number;
  /** The display with the menu bar / taskbar (the operator's screen) */
  primary: boolean;
}

/** The files Voice Verses writes for ProPresenter's linked text */
export type LinkedFile = 'verse.txt' | 'reference.txt' | 'verse-and-reference.txt';

export type ScreenOutput = 'projection' | 'confidence' | 'lowerThird' | 'runSheet';
/** Which display each output is shown on; null for off */
export type ScreenConfig = Record<ScreenOutput, number | null>;

/** A Blackmagic DeckLink port (each connector of a card is listed by the driver as a device) */
export interface DeckLinkDevice {
  name: string;
  canOutput: boolean;
}
export interface DeckLinkDevices {
  available: boolean;
  /** Why not: 'drivers' (Desktop Video not installed), 'not-built' or 'platform' (not on this system yet) */
  reason?: 'drivers' | 'not-built' | 'platform';
  devices: DeckLinkDevice[];
}
/** The DeckLink port and video format for each output sent out over SDI */
export type DeckLinkConfig = Record<ScreenOutput, { device: string; mode: string } | null>;
export type DeckLinkStatus = Record<
  ScreenOutput,
  { state: 'sending'; device: string; mode: string; framesPerSecond: number } | { state: 'error'; message: string } | { state: 'off' }
>;

/** Whether NDI® can be sent from here; reason 'runtime' when the free NDI Runtime isn't installed */
export interface NdiAvailability {
  available: boolean;
  reason?: 'runtime' | 'error';
  message?: string | null;
  version?: string;
  /** Each output's source name, e.g. "Voice Verses Projector"; receivers show "MACHINE (name)" */
  names: Record<ScreenOutput, string>;
  machine: string;
}
/** Which outputs are sent as NDI sources */
export type NdiConfig = Record<ScreenOutput, boolean>;
export type NdiStatus = Record<ScreenOutput, { state: 'sending'; name: string; receivers: number; framesPerSecond: number; seeThrough: boolean } | { state: 'off' }>;

export interface DesktopBridge {
  platform: string;
  getVersion(): Promise<string>;
  /** This computer's name, e.g. for the booth online (D53) */
  computerName?(): Promise<string>;
  /** Keeps the computer and screens awake while listening */
  setListening(listening: boolean): Promise<void>;
  /** A newer version exists but this build can't install it itself (unsigned macOS build) */
  updates: {
    state(): Promise<UpdateState>;
    check(): Promise<UpdateState>;
    download(): Promise<UpdateState>;
    install(): Promise<boolean>;
    onState(callback: (state: UpdateState) => void): () => void;
  };
  /** Free translations from eBible.org (1.19.24): only the listed ones */
  bibles?: {
    download(id: string): Promise<Uint8Array>;
    onProgress(callback: (progress: { id: string; pct: number }) => void): () => void;
  };
  /** Planning Center's pictures and videos (1.19.27), downloaded by the desktop app (missing before 1.19.27) */
  planningCenter?: {
    download(address: string, key: string): Promise<{ type: string; bytes: Uint8Array }>;
    onProgress(callback: (progress: { key: string; pct: number }) => void): () => void;
  };
  /** The pulpit's connection to the booth (1.19.30; missing before) */
  /** The camera, for scanning the booth's QR code */
  camera?: { ask(): Promise<boolean> };
  booth?: {
    find(): Promise<FoundBooth[]>;
    /** A booth at an address typed in (where the Wi-Fi doesn't let computers find each other) */
    lookAt(address: string): Promise<FoundBooth>;
    pair(options: { host: string; port: number; fingerprint: string; code: string; device: string }): Promise<BoothStatus>;
    status(): Promise<BoothStatus>;
    request(path: string, options?: { method?: string; body?: unknown }): Promise<{ status: number; json: any }>; // eslint-disable-line @typescript-eslint/no-explicit-any
    forget(): Promise<BoothStatus>;
    /** Look for the booth now (the network came back) */
    wake(): Promise<void>;
    /** Listen with this computer: send the preacher's microphone to the booth (1.19.32) */
    listen(on: boolean): Promise<BoothStatus['listen']>;
    /** 100 ms of sound, 16 kHz mono 16-bit */
    audio(bytes: Uint8Array): void;
    /** Keep the screen on (In the pulpit) */
    keepAwake(on: boolean): Promise<void>;
    onState(callback: (s: BoothStatus) => void): () => void;
    onEvent(callback: (e: { name?: string; type?: string; data?: unknown }) => void): () => void;
  };
  secrets: {
    has(name: SecretName): Promise<boolean>;
    set(name: SecretName, value: string): Promise<void>;
    clear(name: SecretName): Promise<void>;
    /** Sends the request from the main process with the stored key added; the key never reaches the page. */
    fetch(name: SecretName, request: SerializedRequest): Promise<SerializedResponse>;
  };
  /** Microphone access from the computer (missing in desktop apps older than 1.7.0) */
  microphone?: {
    /** 'granted', 'denied', 'restricted', 'not-determined' or 'unknown' */
    status(): Promise<string>;
    /** Asks the person (macOS); true when allowed */
    ask(): Promise<boolean>;
    /** Opens the computer's microphone privacy settings */
    openSettings(): Promise<void>;
  };
  speech: {
    /** Whether the bundled on-device speech models are installed */
    isAvailable(): Promise<boolean>;
    /** 'live' streams microphone audio; 'file' transcribes a recording as fast as possible */
    start(mode: 'live' | 'file'): Promise<number>;
    /** 16 kHz mono samples */
    sendAudio(session: number, samples: Float32Array): void;
    /** No more audio: transcribe what is left, then send 'done' */
    finish(session: number): void;
    stop(session: number): void;
    onEvent(callback: (event: SpeechWorkerEvent) => void): () => void;
  };
  /** After the service (1.19.34): recordings kept on this computer */
  recordings: {
    start(options: { rate: number; service?: string; serviceId?: string; source?: string }): Promise<string>;
    /** 16-bit samples */
    append(id: string, samples: Int16Array): void;
    stop(id: string): Promise<RecordingMeta | null>;
    saveSession(id: string, session: unknown): Promise<void>;
    list(): Promise<RecordingMeta[]>;
    get(id: string): Promise<{ meta: RecordingMeta; session: unknown }>;
    /** How loud along its length, 0 to 1 */
    peaks(id: string, count: number): Promise<number[]>;
    keep(id: string, on: boolean): Promise<void>;
    remove(id: string): Promise<void>;
    /** The sound between two times (seconds) as WAV bytes (up to 64 MB) */
    clip(id: string, from: number, to: number): Promise<Uint8Array>;
    /** Asks where, then saves: the sound between two times, or the bytes given. The path, or null if cancelled */
    saveCopy(request: { name: string; id?: string; from?: number; to?: number; bytes?: Uint8Array }): Promise<string | null>;
  };
  /** Where sermons go (1.19.37): the finished episode made on this computer (older desktop versions don't have it) */
  /** Voice Verses Online (D53): the booth's sign-in, kept locked on this computer */
  online?: {
    session: {
      get(key: string): Promise<string | null>;
      set(key: string, value: string): Promise<void>;
      remove(key: string): Promise<void>;
    };
  };
  podcast?: {
    /** The church's welcome and closing recordings */
    sounds(): Promise<PodcastSound[]>;
    /** Keeps a recording given as a mono 16-bit WAV */
    addSound(sound: { name: string; wav: Uint8Array }): Promise<PodcastSound>;
    renameSound(id: string, name: string): Promise<void>;
    removeSound(id: string): Promise<void>;
    /** Makes the MP3: the sermon between `from` and `to`, with the welcome (`start`) and closing (`end`) recordings */
    make(request: { id: string; from: number; to: number; start?: string; end?: string; title: string; artist?: string; date?: string; chapters: { at: number; title: string }[] }): Promise<MadeEpisode>;
    onProgress(callback: (progress: { id: string; fraction: number }) => void): () => void;
    /** Music › Sermons */
    defaultFolder(): Promise<string>;
    chooseFolder(): Promise<string | null>;
    /** Copies the made episode into the folder (default: Music › Sermons) as `name`.mp3; the path */
    save(request: { file: string; folder?: string; name: string }): Promise<string>;
    /** Asks where; the path, or null if cancelled */
    saveAs(request: { file: string; name: string }): Promise<string | null>;
    showFile(path: string): Promise<void>;
    /** Opens an https page in the browser */
    openPage(url: string): Promise<void>;
    /** Sent straight to a podcast host (1.19.40; older desktop versions don't have these): which hosts have a key here */
    hostsConnected?(): Promise<Partial<Record<SendHost, boolean>>>;
    /** Checks the key with the host and keeps it if it works; the podcasts it can send to */
    connectHost?(kind: SendHost, key: string): Promise<HostPodcast[]>;
    hostPodcasts?(kind: SendHost): Promise<HostPodcast[]>;
    forgetHost?(kind: SendHost): Promise<void>;
    /** Sends a made episode to the host, as a draft or published */
    send?(request: { file: string; kind: SendHost; placeId: string; podcastId: string; title: string; description: string; author?: string; chapters: { at: number; title: string }[]; publish: boolean }): Promise<SentEpisode>;
    onSendProgress?(callback: (progress: { placeId: string; fraction: number }) => void): () => void;
    /** The made episode's bytes, to publish it to the church's page (1.19.48; older desktop versions don't have it) */
    read?(file: string): Promise<Uint8Array>;
  };
  proPresenter: {
    status(connection: ProPresenterConnection): Promise<ProPresenterStatus>;
    themes(connection: ProPresenterConnection): Promise<ProPresenterThemeSlide[]>;
    /** Creates the "Voice Verses" message using the given theme slide */
    createMessage(connection: ProPresenterConnection, theme: ProPresenterThemeSlide['id']): Promise<ProPresenterStatus>;
    /** Shows the verse; `messagesOn` false: ProPresenter took it but its Messages layer shows nothing (null: it can't say) */
    /** `hiddenInProPresenter`: someone pressed Hide there since the last verse, so it was not sent (`force` sends anyway) */
    show(connection: ProPresenterConnection, verse: { reference: string; text: string; stage: boolean; force?: boolean }): Promise<{ messagesOn: boolean | null; hiddenInProPresenter?: boolean } | void>;
    clear(connection: ProPresenterConnection, options: { stage: boolean }): Promise<void>;
    /** ProPresenter running on this computer, found without typing a port (older desktop versions don't have it) */
    find?(): Promise<{ host: string; port: number; version: string; name: string } | null>;
    /** Every ProPresenter on this computer and the local network (Bonjour, then each address on the usual ports and `ports`) */
    search?(options?: { ports?: number[] }): Promise<{ host: string; port: number; version: string; name: string; here: boolean }[]>;
    /** Makes sure the "Voice Verses" message exists (best-suited theme), and says what is ready */
    setUp?(connection: ProPresenterConnection): Promise<ProPresenterStatus & { theme: string | null }>;
    /** What ProPresenter says about the Voice Verses message, its layers, screens and Look (older desktop versions don't have it) */
    diagnose?(connection: ProPresenterConnection): Promise<{ checks: { state: 'ok' | 'warn' | 'problem'; title: string; detail: string }[] }>;
    /** A slide with linked text (1.19.3): the files ProPresenter reads (older desktop versions don't have it) */
    linked?: {
      folder(): Promise<string>;
      /** null when the volunteer cancels */
      chooseFolder(): Promise<string | null>;
      defaultFolder(): Promise<string>;
      write(files: Partial<Record<LinkedFile, string>>): Promise<{ folder: string; written: string[] }>;
      check(): Promise<{ ok: boolean; folder: string; error?: string }>;
      reveal(): Promise<void>;
    };
  };
  screens: {
    displays(): Promise<DisplayInfo[]>;
    get(): Promise<ScreenConfig>;
    set(config: ScreenConfig): Promise<ScreenConfig>;
    /** A big number and name on every display for a few seconds (older desktop versions don't have it) */
    identify?(): Promise<number>;
  };
  /** Outputs sent straight out of a DeckLink card's SDI ports (older desktop versions don't have it) */
  decklink?: {
    devices(): Promise<DeckLinkDevices>;
    get(): Promise<DeckLinkConfig>;
    set(config: DeckLinkConfig): Promise<DeckLinkConfig>;
    status(): Promise<DeckLinkStatus>;
    test(output: ScreenOutput): Promise<boolean>;
  };
  /** Outputs sent as NDI® sources, through the NDI Runtime if the computer has it (older desktop versions don't have it) */
  ndi?: {
    availability(): Promise<NdiAvailability>;
    get(): Promise<NdiConfig>;
    set(config: NdiConfig): Promise<NdiConfig>;
    status(): Promise<NdiStatus>;
  };
  network: {
    configure(options: { enabled: boolean; port?: number }): Promise<NetworkStatus>;
    status(): Promise<NetworkStatus>;
    hasMedia(id: string): Promise<boolean>;
    putMedia(id: string, mime: string, bytes: ArrayBuffer): Promise<void>;
    publish(state: unknown): void;
  };
  api: {
    configure(options: { enabled: boolean; port?: number }): Promise<{ enabled: boolean; running: boolean; port: number; urls: string[] }>;
    status(): Promise<ApiStatus>;
    startPairing(scopes: ApiScope[]): Promise<ApiOverview>;
    stopPairing(): Promise<ApiOverview>;
    removeDevice(id: string): Promise<ApiOverview>;
    removeWebhook(deviceId: string, hookId: string): Promise<ApiOverview>;
    /** Pause (or allow again) control of the screens from every device (missing before 1.19.29) */
    setPaused?(paused: boolean): Promise<ApiOverview>;
    /** How long a key may go unused: 30, 90, 180 days or 0 (never) */
    setKeyLifetime?(days: number): Promise<ApiOverview>;
    event(event: unknown): void;
    setModules(list: unknown): void;
    reply(id: string, answer: ApiAnswer): Promise<void>;
    onCommand(callback: (message: ApiCommand) => void): () => void;
    onChange(callback: (detail: { paired?: string; paused?: boolean }) => void): () => void;
    /** The preacher's voice from a paired device: 16 kHz mono 16-bit samples (1.19.32) */
    onAudio(callback: (message: { type: 'start' | 'pcm' | 'stop'; device: string; pcm?: Uint8Array }) => void): () => void;
  };
  library: {
    getFolder(): Promise<string | null>;
    chooseFolder(): Promise<string | null>;
    forgetFolder(): Promise<void>;
    list(dir: 'services' | 'media'): Promise<string[]>;
    read(path: string): Promise<string | null>;
    write(path: string, text: string): Promise<void>;
    /** Called when files in the library folder change on disk (e.g. synced from another computer). */
    onChange(callback: () => void): () => void;
  };
}

declare global {
  interface Window {
    voiceVerses?: DesktopBridge;
  }
}

export interface PodcastSound {
  id: string;
  name: string;
  seconds: number;
}

/** The hosts Voice Verses sends episodes straight to (1.19.40) */
export type SendHost = 'buzzsprout' | 'transistor' | 'podbean' | 'podigee' | 'captivate';

export interface HostPodcast {
  id: string;
  title: string;
}

export interface SentEpisode {
  id: string;
  /** Its page, when the host gives one */
  url?: string;
  state: 'draft' | 'published';
}

export interface MadeEpisode {
  file: string;
  seconds: number;
  /** Where the sermon starts in the episode (after the welcome) */
  offset: number;
  chapters: { at: number; end: number; title: string }[];
}

export interface RecordingMeta {
  id: string;
  startedAt: string;
  endedAt?: string;
  sampleRate: number;
  service: string;
  serviceId: string;
  source: string;
  seconds: number;
  open: boolean;
  keep: boolean;
  recording?: boolean;
  repaired?: boolean;
  size?: number;
  hasSession?: boolean;
}

export const desktop: DesktopBridge | null =
  typeof window !== 'undefined' ? window.voiceVerses ?? null : null;

export const isDesktop = desktop !== null;
