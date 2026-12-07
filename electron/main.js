import { hostname } from 'node:os';
import { app, BrowserWindow, dialog, ipcMain, powerMonitor, protocol, shell, systemPreferences } from 'electron';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, isAbsolute, join } from 'path';
import * as secrets from './secrets.js';
import * as podcastHosts from './podcastHosts.js';
import * as library from './library.js';
import * as proPresenter from './propresenter.js';
import * as linkedText from './linkedText.js';
import { keepAwake, outputWindowOptions, trackOutputWindow } from './outputs.js';
import * as network from './network.js';
import * as api from './api.js';
import { readFileSync } from 'fs';
import * as screens from './screens.js';
import * as decklink from './decklink.js';
import * as ndi from './ndi.js';
import * as freeBibles from './freeBibles.js';
import * as planningCenter from './planningCenter.js';
import * as booth from './booth.js';
import * as speech from './speech/index.js';
import * as recordings from './recordings.js';
import * as episode from './episode.js';
import { checkForUpdates, downloadInstaller, initUpdates, installUpdate, updateState } from './updates.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ELECTRON_LOAD_DIST=1 runs the built app unpackaged (npm run electron:preview)
const isDev = process.env.NODE_ENV === 'development' || (!app.isPackaged && process.env.ELECTRON_LOAD_DIST !== '1');
const DEV_URL = 'http://localhost:8080';
const appIndexUrl = pathToFileURL(join(__dirname, '../dist/index.html')).href;

let mainWindow;

const webPreferences = {
  preload: join(__dirname, 'preload.cjs'),
  nodeIntegration: false,
  contextIsolation: true,
  sandbox: true,
  webSecurity: true,
  // Keep listening, detecting and drawing at full speed while another app (Logic,
  // ProPresenter) is in front or covers this window; otherwise timers, audio
  // processing and redraws are slowed right down
  backgroundThrottling: false,
};

// The sermon's recordings play in the app's own audio player, which can jump to any time (1.19.34)
protocol.registerSchemesAsPrivileged([{ scheme: recordings.SCHEME, privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } }]);

// The same for windows the system considers hidden or covered
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

/** True for pages that belong to this app (dev server or bundled files). */
function isAppUrl(url) {
  return isDev ? url.startsWith(DEV_URL) : url.startsWith(appIndexUrl);
}

function hardenWindow(win) {
  // Projection/confidence/lower-third windows open in-app; external links open in the browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url)) {
      return { action: 'allow', overrideBrowserWindowOptions: { ...outputWindowOptions(url), webPreferences } };
    }
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('did-create-window', (child, details) => {
    hardenWindow(child);
    trackOutputWindow(child, details.url);
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url)) {
      event.preventDefault();
      if (url.startsWith('https://') || url.startsWith('http://')) {
        shell.openExternal(url);
      }
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    webPreferences,
    icon: join(__dirname, '../public/favicon.ico'),
    titleBarStyle: 'default',
    title: 'Voice Verses - Bible Projection',
  });

  hardenWindow(mainWindow);

  if (isDev) {
    mainWindow.loadURL(DEV_URL);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
    // The outputs go with the window that controls them (they come back when it reopens)
    screens.suspendScreens();
    decklink.suspendDeckLink();
    ndi.suspendNdi();
  });
}

/** Only our own pages may use the privileged IPC channels. */
const fromApp = (event) => isAppUrl(event.senderFrame?.url ?? '');

function handle(channel, fn) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!fromApp(event)) {
      throw new Error('Unauthorized');
    }
    return fn(...args, event);
  });
}

// High-frequency one-way messages (audio) use send/on rather than invoke
function listen(channel, fn) {
  ipcMain.on(channel, (event, ...args) => {
    if (fromApp(event)) fn(...args);
  });
}

handle('secrets:has', (name) => secrets.hasSecret(name));
handle('secrets:set', (name, value) => secrets.setSecret(name, value));
handle('secrets:clear', (name) => secrets.clearSecret(name));
handle('secrets:fetch', (name, request) => secrets.fetchWithSecret(name, request));
// Voice Verses Online (D53): the booth's sign-in, kept with safeStorage
handle('online:session-get', (key) => secrets.onlineSessionGet(String(key)));
handle('online:session-set', (key, value) => secrets.onlineSessionSet(String(key), value));
handle('online:session-remove', (key) => secrets.onlineSessionRemove(String(key)));

// Free translations from eBible.org, added in one click (1.19.24): only the listed ones, with progress
handle('bibles:download', (id, event) =>
  freeBibles.download(String(id), (pct) => {
    if (!event.sender.isDestroyed()) event.sender.send('bibles:progress', { id: String(id), pct });
  }),
);

// Planning Center's pictures and videos (1.19.27): downloaded here (their file host doesn't let the page), with progress
handle('pco:download', (address, key, event) =>
  planningCenter.downloadFile(String(address), (pct) => {
    if (!event.sender.isDestroyed()) event.sender.send('pco:progress', { key: String(key), pct });
  }),
);

// The pulpit's connection to the booth (1.19.30)
handle('booth:find', () => booth.find());
handle('booth:lookAt', (address) => booth.lookAt(String(address ?? '')));
handle('booth:pair', (options) => booth.pair(options ?? {}));
handle('booth:status', () => booth.status());
handle('booth:request', (path, options) => booth.request(String(path), options ?? {}));
handle('booth:forget', () => booth.forget());
handle('booth:wake', () => booth.wake());
// Listen with this computer: the preacher's microphone to the booth (1.19.32)
handle('booth:listen', (on) => booth.listen(Boolean(on)));
listen('booth:audio', (bytes) => booth.sendAudio(bytes));
// In the pulpit the screen stays on: a laptop that sleeps mid-sermon drops the booth (1.19.31)
handle('booth:keep-awake', (on, event) => {
  const reason = `pulpit-${event.sender.id}`;
  keepAwake(reason, Boolean(on));
  event.sender.once('destroyed', () => keepAwake(reason, false));
});

handle('library:get-folder', () => library.getFolder());
handle('library:choose-folder', () => library.chooseFolder());
handle('library:forget-folder', () => library.forgetFolder());
handle('library:list', (dir) => library.list(dir));
handle('library:read', (path) => library.read(path));
handle('library:write', (path, text) => library.write(path, text));

handle('propresenter:status', (connection) => proPresenter.status(connection));
handle('propresenter:themes', (connection) => proPresenter.themeSlides(connection));
handle('propresenter:create-message', (connection, theme) => proPresenter.createMessage(connection, theme));
handle('propresenter:show', (connection, verse) => proPresenter.showVerse(connection, verse));
handle('propresenter:clear', (connection, options) => proPresenter.clear(connection, options));
handle('propresenter:find', () => proPresenter.findLocal());
handle('propresenter:search', (options) => proPresenter.search({ ports: Array.isArray(options?.ports) ? options.ports.slice(0, 4) : [] }));
handle('propresenter:set-up', (connection) => proPresenter.setUp(connection));
handle('propresenter:diagnose', (connection) => proPresenter.diagnose(connection));
// A slide with linked text (1.19.3): the words written to files ProPresenter reads
handle('linked:get-folder', () => linkedText.getFolder());
handle('linked:choose-folder', () => linkedText.chooseFolder());
handle('linked:default-folder', () => linkedText.useDefaultFolder());
handle('linked:write', (files) => linkedText.write(files && typeof files === 'object' ? files : {}));
handle('linked:check', () => linkedText.check());
handle('linked:reveal', () => linkedText.reveal());

// After the service (1.19.34): the sermon's sound as it is heard, the words and what went up, kept on this computer
handle('recordings:start', (options, event) => {
  const id = recordings.start(options ?? {});
  // The window closed or reloaded mid-recording: finish it, so it is kept whole
  const sender = event.sender;
  const finish = () => {
    sender.off('destroyed', finish);
    sender.off('did-navigate', finish);
    recordingWatchers.delete(id);
    recordings.stop(id);
  };
  sender.once('destroyed', finish);
  sender.once('did-navigate', finish);
  recordingWatchers.set(id, finish);
  return id;
});
/** id → how to finish it: stopped once, whichever comes first (Stop listening, the window closing) */
const recordingWatchers = new Map();
listen('recordings:append', (id, samples) => recordings.append(id, samples));
handle('recordings:stop', (id) => {
  const meta = recordings.stop(id);
  recordingWatchers.get(id)?.();
  return meta;
});
handle('recordings:save-session', (id, session) => recordings.saveSession(id, session));
handle('recordings:list', () => recordings.list());
handle('recordings:get', (id) => recordings.get(id));
handle('recordings:peaks', (id, count) => recordings.peaks(id, count));
handle('recordings:keep', (id, on) => recordings.keep(id, on));
handle('recordings:remove', (id) => recordings.remove(id));
handle('recordings:clip', (id, from, to) => {
  const bytes = recordings.clip(id, from, to);
  if (bytes.length > 64 * 1024 * 1024) throw new Error('That is too long to open here; save a copy instead');
  return bytes;
});
// Saves a copy where the operator chooses: the sound between two times, or bytes made in the window (an M4A, notes, a transcript)
handle('recordings:save-copy', async (request, event) => {
  const name = String(request?.name ?? 'Sermon').replace(/[\\/:*?"<>|]/g, '-').slice(0, 120);
  const owner = BrowserWindow.fromWebContents(event.sender) ?? undefined;
  const { canceled, filePath } = await dialog.showSaveDialog(owner, { defaultPath: join(app.getPath('documents'), name) });
  if (canceled || !filePath) return null;
  if (request?.bytes) {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(filePath, Buffer.from(request.bytes));
  } else recordings.saveClip(request.id, request.from, request.to, filePath);
  return filePath;
});

// Where sermons go (1.19.37, approved mock-up docs/design/where-sermons-go.html): the finished
// episode (the sermon, with the church's welcome and closing), made here as an MP3 and saved where
// the church keeps its sermons
handle('podcast:sounds', () => episode.listSounds());
handle('podcast:add-sound', (sound) => episode.addSound({ name: String(sound?.name ?? ''), wav: sound?.wav }));
handle('podcast:rename-sound', (id, name) => episode.renameSound(id, String(name ?? '')));
handle('podcast:remove-sound', (id) => episode.removeSound(id));
/** Episodes made in this run: only these can be saved or shown */
const madeEpisodes = new Set();
const savedEpisodes = new Set();
handle('podcast:make', async (request, event) => {
  const sender = event.sender;
  const made = await episode.make(
    {
      recording: recordings.audioOf(request?.id),
      from: Number(request?.from) || 0,
      to: Number(request?.to),
      start: String(request?.start ?? ''),
      end: String(request?.end ?? ''),
      title: String(request?.title ?? '').slice(0, 300),
      artist: String(request?.artist ?? '').slice(0, 200),
      date: String(request?.date ?? '').slice(0, 10),
      chapters: Array.isArray(request?.chapters) ? request.chapters.slice(0, 200) : [],
    },
    (fraction) => !sender.isDestroyed() && sender.send('podcast:progress', { id: request?.id, fraction }),
  );
  madeEpisodes.add(made.file);
  return made;
});
// The members' app (1.19.48, D60): the made episode's bytes, to put it on the church's page
handle('podcast:read', (file) => {
  if (!madeEpisodes.has(file)) throw new Error('Make the episode again, then publish it');
  const bytes = readFileSync(file);
  if (bytes.length > 300 * 1024 * 1024) throw new Error('The sermon is too long to publish (over 300 MB)');
  return bytes;
});
const sermonsFolder = () => join(app.getPath('music'), 'Sermons');
const safeName = (name) => String(name ?? 'Sermon').replace(/[\\/:*?"<>|]/g, '-').trim().slice(0, 150) || 'Sermon';
handle('podcast:default-folder', () => sermonsFolder());
handle('podcast:choose-folder', async (event) => {
  const owner = BrowserWindow.fromWebContents(event.sender) ?? undefined;
  const { canceled, filePaths } = await dialog.showOpenDialog(owner, { properties: ['openDirectory', 'createDirectory'], defaultPath: sermonsFolder() });
  return canceled || !filePaths[0] ? null : filePaths[0];
});
// Saved straight into the church's folder (no question each Sunday), or where the operator chooses
handle('podcast:save', (request) => {
  if (!madeEpisodes.has(request?.file)) throw new Error('Make the episode again, then save it');
  const folder = request?.folder ? String(request.folder) : sermonsFolder();
  if (!isAbsolute(folder)) throw new Error('Choose the folder again in Settings → Podcast');
  const dest = episode.copyTo(request.file, join(folder, `${safeName(request?.name)}.mp3`));
  savedEpisodes.add(dest);
  return dest;
});
handle('podcast:save-as', async (request, event) => {
  if (!madeEpisodes.has(request?.file)) throw new Error('Make the episode again, then save it');
  const owner = BrowserWindow.fromWebContents(event.sender) ?? undefined;
  const { canceled, filePath } = await dialog.showSaveDialog(owner, { defaultPath: join(sermonsFolder(), `${safeName(request?.name)}.mp3`), filters: [{ name: 'MP3 sound', extensions: ['mp3'] }] });
  if (canceled || !filePath) return null;
  const dest = episode.copyTo(request.file, filePath);
  savedEpisodes.add(dest);
  return dest;
});
handle('podcast:show-file', (path) => {
  if (savedEpisodes.has(path)) shell.showItemInFolder(path);
});
// Sent straight to the church's podcast host (part C2, 1.19.40; D52): its key checked, then kept here
// (secrets.js) and only ever sent to that host's API by podcastHosts.js
const hostKind = (kind) => {
  if (!podcastHosts.isHost(kind)) throw new Error('Voice Verses can’t send episodes to that host');
  return kind;
};
handle('podcast:hosts-connected', async () => Object.fromEntries(await Promise.all(Object.keys(podcastHosts.HOST_NAMES).map(async (k) => [k, await secrets.hasSecret(k)]))));
handle('podcast:hosts-connect', async (kind, key) => {
  const value = String(key ?? '').trim();
  const list = await podcastHosts.podcastsFor(hostKind(kind), value);
  await secrets.setSecret(kind, value);
  return list;
});
handle('podcast:hosts-podcasts', async (kind) => podcastHosts.podcastsFor(hostKind(kind), await secrets.hostKey(kind)));
handle('podcast:hosts-forget', (kind) => secrets.clearSecret(hostKind(kind)));
handle('podcast:send', async (request, event) => {
  if (!madeEpisodes.has(request?.file)) throw new Error('Make the episode again, then send it');
  const kind = hostKind(request?.kind);
  const sender = event.sender;
  const placeId = String(request?.placeId ?? '');
  return podcastHosts.send(
    kind,
    await secrets.hostKey(kind),
    {
      file: request.file,
      podcastId: String(request?.podcastId ?? ''),
      title: String(request?.title ?? '').slice(0, 300),
      description: String(request?.description ?? '').slice(0, 20000),
      author: String(request?.author ?? '').slice(0, 200),
      chapters: Array.isArray(request?.chapters) ? request.chapters.slice(0, 200).map((c) => ({ at: Number(c?.at), title: String(c?.title ?? '').slice(0, 200) })) : [],
      publish: request?.publish === true,
    },
    (fraction) => !sender.isDestroyed() && sender.send('podcast:send-progress', { placeId, fraction }),
  );
});
// A host's own upload page, in the browser (https only)
handle('podcast:open-page', (url) => {
  const u = new URL(String(url));
  if (u.protocol !== 'https:') throw new Error('Only https pages open from here');
  return shell.openExternal(u.toString());
});

handle('network:configure', (options) => network.configure(options ?? {}));
handle('network:status', () => network.status());
handle('network:has-media', (id) => network.hasMedia(id));
handle('network:put-media', (id, mime, bytes) => network.putMedia(id, mime, bytes));
listen('network:publish', (state) => network.publish(state));

// The local API (1.19.5, D33): other apps and devices on the church network, paired with a code
handle('api:configure', (options) => network.configureApi(options ?? {}));
handle('api:status', async () => ({ ...network.apiStatus(), ...(await api.overview()) }));
handle('api:pair-start', (scopes) => api.startPairing(scopes));
handle('api:pair-stop', () => api.stopPairing());
handle('api:remove-device', (id) => api.removeDevice(String(id)));
handle('api:remove-webhook', (deviceId, hookId) => api.removeWebhook(String(deviceId), String(hookId)));
handle('api:pause', (paused) => api.setPaused(Boolean(paused)));
handle('api:key-lifetime', (days) => api.setKeyLifetime(Number(days)));
handle('api:reply', (id, answer) => api.reply(String(id), answer));
listen('api:event', (event) => api.onEvent(event));
listen('api:modules', (list) => api.setModules(list));

handle('screens:displays', () => screens.listDisplays());
handle('screens:get', () => screens.getConfig());
handle('screens:set', (config) => screens.setConfig(config));
handle('screens:identify', () => screens.identifyDisplays());
handle('decklink:devices', () => decklink.listDevices());
handle('decklink:get', () => decklink.getConfig());
handle('decklink:set', (config) => decklink.setConfig(config));
handle('decklink:status', () => decklink.getStatus());
handle('decklink:test', (output) => decklink.showTestPattern(output));
handle('ndi:availability', () => ndi.getAvailability());
handle('ndi:get', () => ndi.getConfig());
handle('ndi:set', (config) => ndi.setConfig(config));
handle('ndi:status', () => ndi.getStatus());

handle('app:version', () => app.getVersion());
handle('app:computer-name', () => hostname().replace(/\.local$/i, ''));
// Updates (1.19.9): the state, Check now, download this Mac's installer, Restart to update / Open the installer
handle('app:update-state', () => updateState());
handle('app:update-check', () => checkForUpdates());
handle('app:update-download', () => downloadInstaller());
handle('app:update-install', () => installUpdate());
// While listening, the computer must not sleep (it would stop hearing the preacher)
handle('power:listening', (listening, event) => {
  const reason = `listening-${event.sender.id}`;
  keepAwake(reason, Boolean(listening));
  event.sender.once('destroyed', () => keepAwake(reason, false));
});
handle('speech:available', () => speech.isAvailable());

// Microphone access. macOS remembers it per app signature, so an unsigned update can look like a
// new app and be refused silently; the page shows this and opens the right System Settings pane.
handle('mic:status', () =>
  process.platform === 'darwin' || process.platform === 'win32' ? systemPreferences.getMediaAccessStatus('microphone') : 'granted',
);
handle('mic:ask', async () => (process.platform === 'darwin' ? systemPreferences.askForMediaAccess('microphone').catch(() => false) : true));
handle('camera:ask', async () => (process.platform === 'darwin' ? systemPreferences.askForMediaAccess('camera').catch(() => false) : true));
handle('mic:open-settings', () => {
  if (process.platform === 'darwin') return shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone');
  if (process.platform === 'win32') return shell.openExternal('ms-settings:privacy-microphone');
  return undefined;
});
handle('speech:start', (mode, event) => speech.start(event.sender, mode));
listen('speech:audio', (session, samples) => speech.sendAudio(session, samples));
listen('speech:finish', (session) => speech.finish(session));
listen('speech:stop', (session) => speech.stop(session));

/** An app window showing one route (used for the outputs chosen in Settings → Screens). */
function createAppWindow(route, options) {
  // An output sent to a DeckLink port is drawn offscreen (options.webPreferences.offscreen)
  const win = new BrowserWindow({ ...options, webPreferences: { ...webPreferences, ...(options?.webPreferences ?? {}) } });
  hardenWindow(win);
  if (isDev) win.loadURL(`${DEV_URL}/#${route}`);
  else win.loadFile(join(__dirname, '../dist/index.html'), { hash: route });
  return win;
}

/** The API's description documents, served at /api/v1/openapi.json and asyncapi.json. */
function apiSpec(name) {
  try {
    return JSON.parse(readFileSync(join(__dirname, 'api-spec', name), 'utf8'));
  } catch {
    return null;
  }
}

app.whenReady().then(async () => {
  recordings.init(join(app.getPath('userData'), 'recordings'));
  episode.init(join(app.getPath('userData'), 'podcast'));
  podcastHosts.configure({ userAgent: `Voice Verses/${app.getVersion()} (church presentation app)` });
  // vv-recording://audio/<id> is a sermon; vv-recording://sound/<id> a welcome or closing recording
  protocol.handle(recordings.SCHEME, (request) => {
    const url = new URL(request.url);
    if (url.hostname !== 'sound') return recordings.respond(request);
    try {
      return new Response(episode.soundBytes(url.pathname.replace(/^\//, '')), { headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' } });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
  await library.initLibrary();
  await api.init({
    storePath: join(app.getPath('userData'), 'api-devices.json'),
    version: app.getVersion(),
    computerName: hostname().replace(/\.local$/i, ''),
    spec: { openapi: apiSpec('openapi.json'), asyncapi: apiSpec('asyncapi.json') },
    // Commands go to the operator's window, which answers through api:reply
    sendCommand: (message) => {
      if (!mainWindow || mainWindow.isDestroyed()) return false;
      mainWindow.webContents.send('api:command', message);
      return true;
    },
    onChange: (detail) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('api:changed', detail ?? {});
    },
    // The preacher's voice from a paired device, to the operator's listening (1.19.32)
    onAudio: (message) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('api:audio', message);
    },
  });
  // The pulpit's connection to the booth (1.19.30): only does anything once this computer is paired
  // Woken from sleep: look for the booth at once
  powerMonitor.on('resume', () => booth.wake());
  await booth.init({
    onState: (s) => mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents.send('booth:state', s),
    onEvent: (e) => mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents.send('booth:event', e),
  });
  if (process.platform === 'darwin') {
    // Prompt for microphone access up front so the first "Start listening" works
    await systemPreferences.askForMediaAccess('microphone').catch(() => false);
  }
  createWindow();
  screens.initScreens(createAppWindow);
  decklink.initDeckLink(createAppWindow);
  ndi.initNdi(createAppWindow);
  initUpdates();
});

app.on('before-quit', () => recordings.stopAll());

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (!mainWindow) {
    createWindow();
    screens.resumeScreens();
    decklink.resumeDeckLink();
    ndi.resumeNdi();
  }
});
