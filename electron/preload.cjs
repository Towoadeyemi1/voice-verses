// Preload script: exposes a minimal, typed bridge to the renderer.
// Must be CommonJS because sandboxed preloads cannot be ES modules.
const { contextBridge, ipcRenderer } = require('electron');

// ipcRenderer.invoke wraps errors as "Error invoking remote method 'x': Error: msg"; keep just "msg"
const invoke = (channel, ...args) =>
  ipcRenderer.invoke(channel, ...args).catch((error) => {
    throw new Error(String(error?.message ?? error).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
  });

contextBridge.exposeInMainWorld('voiceVerses', {
  platform: process.platform,
  getVersion: () => invoke('app:version'),
  computerName: () => invoke('app:computer-name'),
  setListening: (listening) => invoke('power:listening', listening),
  // Updates (1.19.9): ask for the state when a window opens, then follow it
  updates: {
    state: () => invoke('app:update-state'),
    check: () => invoke('app:update-check'),
    download: () => invoke('app:update-download'),
    install: () => invoke('app:update-install'),
    onState: (callback) => {
      const listener = (_event, state) => callback(state);
      ipcRenderer.on('app:update-state', listener);
      return () => ipcRenderer.removeListener('app:update-state', listener);
    },
  },
  // Free translations from eBible.org (1.19.24): the file's bytes, with progress while it downloads
  bibles: {
    download: (id) => invoke('bibles:download', id),
    onProgress: (callback) => {
      const listener = (_event, progress) => callback(progress);
      ipcRenderer.on('bibles:progress', listener);
      return () => ipcRenderer.removeListener('bibles:progress', listener);
    },
  },
  // Planning Center (1.19.27): a picture or video from the address Planning Center gave, with progress
  planningCenter: {
    download: (address, key) => invoke('pco:download', address, key),
    onProgress: (callback) => {
      const listener = (_event, progress) => callback(progress);
      ipcRenderer.on('pco:progress', listener);
      return () => ipcRenderer.removeListener('pco:progress', listener);
    },
  },
  // The pulpit's connection to the booth (1.19.30)
  // The camera, for scanning the booth's QR code (1.19.32)
  camera: { ask: () => invoke('camera:ask') },
  booth: {
    find: () => invoke('booth:find'),
    lookAt: (address) => invoke('booth:lookAt', address),
    pair: (options) => invoke('booth:pair', options),
    status: () => invoke('booth:status'),
    request: (path, options) => invoke('booth:request', path, options),
    forget: () => invoke('booth:forget'),
    wake: () => invoke('booth:wake'),
    listen: (on) => invoke('booth:listen', on),
    audio: (bytes) => ipcRenderer.send('booth:audio', bytes),
    keepAwake: (on) => invoke('booth:keep-awake', on),
    onState: (callback) => {
      const listener = (_event, s) => callback(s);
      ipcRenderer.on('booth:state', listener);
      return () => ipcRenderer.removeListener('booth:state', listener);
    },
    onEvent: (callback) => {
      const listener = (_event, e) => callback(e);
      ipcRenderer.on('booth:event', listener);
      return () => ipcRenderer.removeListener('booth:event', listener);
    },
  },
  online: {
    session: {
      get: (key) => invoke('online:session-get', key),
      set: (key, value) => invoke('online:session-set', key, value),
      remove: (key) => invoke('online:session-remove', key),
    },
  },
  secrets: {
    has: (name) => invoke('secrets:has', name),
    set: (name, value) => invoke('secrets:set', name, value),
    clear: (name) => invoke('secrets:clear', name),
    fetch: (name, request) => invoke('secrets:fetch', name, request),
  },
  microphone: {
    status: () => invoke('mic:status'),
    ask: () => invoke('mic:ask'),
    openSettings: () => invoke('mic:open-settings'),
  },
  speech: {
    isAvailable: () => invoke('speech:available'),
    start: (mode) => invoke('speech:start', mode),
    sendAudio: (session, samples) => ipcRenderer.send('speech:audio', session, samples),
    finish: (session) => ipcRenderer.send('speech:finish', session),
    stop: (session) => ipcRenderer.send('speech:stop', session),
    onEvent: (callback) => {
      const listener = (_event, message) => callback(message);
      ipcRenderer.on('speech:event', listener);
      return () => ipcRenderer.removeListener('speech:event', listener);
    },
  },
  // After the service (1.19.34): the sermon's sound, the words heard and what went up, kept on this computer
  recordings: {
    start: (options) => invoke('recordings:start', options ?? {}),
    append: (id, samples) => ipcRenderer.send('recordings:append', id, samples),
    stop: (id) => invoke('recordings:stop', id),
    saveSession: (id, session) => invoke('recordings:save-session', id, session),
    list: () => invoke('recordings:list'),
    get: (id) => invoke('recordings:get', id),
    peaks: (id, count) => invoke('recordings:peaks', id, count),
    keep: (id, on) => invoke('recordings:keep', id, on),
    remove: (id) => invoke('recordings:remove', id),
    clip: (id, from, to) => invoke('recordings:clip', id, from, to),
    saveCopy: (request) => invoke('recordings:save-copy', request),
  },
  // Where sermons go (1.19.37): the finished episode, the welcome and closing, saving it
  podcast: {
    sounds: () => invoke('podcast:sounds'),
    addSound: (sound) => invoke('podcast:add-sound', sound),
    renameSound: (id, name) => invoke('podcast:rename-sound', id, name),
    removeSound: (id) => invoke('podcast:remove-sound', id),
    make: (request) => invoke('podcast:make', request),
    read: (file) => invoke('podcast:read', file),
    onProgress: (callback) => {
      const listener = (_event, progress) => callback(progress);
      ipcRenderer.on('podcast:progress', listener);
      return () => ipcRenderer.removeListener('podcast:progress', listener);
    },
    defaultFolder: () => invoke('podcast:default-folder'),
    chooseFolder: () => invoke('podcast:choose-folder'),
    save: (request) => invoke('podcast:save', request),
    saveAs: (request) => invoke('podcast:save-as', request),
    showFile: (path) => invoke('podcast:show-file', path),
    openPage: (url) => invoke('podcast:open-page', url),
    hostsConnected: () => invoke('podcast:hosts-connected'),
    connectHost: (kind, key) => invoke('podcast:hosts-connect', kind, key),
    hostPodcasts: (kind) => invoke('podcast:hosts-podcasts', kind),
    forgetHost: (kind) => invoke('podcast:hosts-forget', kind),
    send: (request) => invoke('podcast:send', request),
    onSendProgress: (callback) => {
      const listener = (_event, progress) => callback(progress);
      ipcRenderer.on('podcast:send-progress', listener);
      return () => ipcRenderer.removeListener('podcast:send-progress', listener);
    },
  },
  proPresenter: {
    status: (connection) => invoke('propresenter:status', connection),
    themes: (connection) => invoke('propresenter:themes', connection),
    createMessage: (connection, theme) => invoke('propresenter:create-message', connection, theme),
    show: (connection, verse) => invoke('propresenter:show', connection, verse),
    clear: (connection, options) => invoke('propresenter:clear', connection, options),
    find: () => invoke('propresenter:find'),
    search: (options) => invoke('propresenter:search', options),
    setUp: (connection) => invoke('propresenter:set-up', connection),
    diagnose: (connection) => invoke('propresenter:diagnose', connection),
    linked: {
      folder: () => invoke('linked:get-folder'),
      chooseFolder: () => invoke('linked:choose-folder'),
      defaultFolder: () => invoke('linked:default-folder'),
      write: (files) => invoke('linked:write', files),
      check: () => invoke('linked:check'),
      reveal: () => invoke('linked:reveal'),
    },
  },
  screens: {
    displays: () => invoke('screens:displays'),
    get: () => invoke('screens:get'),
    set: (config) => invoke('screens:set', config),
    identify: () => invoke('screens:identify'),
  },
  decklink: {
    devices: () => invoke('decklink:devices'),
    get: () => invoke('decklink:get'),
    set: (config) => invoke('decklink:set', config),
    status: () => invoke('decklink:status'),
    test: (output) => invoke('decklink:test', output),
  },
  ndi: {
    availability: () => invoke('ndi:availability'),
    get: () => invoke('ndi:get'),
    set: (config) => invoke('ndi:set', config),
    status: () => invoke('ndi:status'),
  },
  network: {
    configure: (options) => invoke('network:configure', options),
    status: () => invoke('network:status'),
    hasMedia: (id) => invoke('network:has-media', id),
    putMedia: (id, mime, bytes) => invoke('network:put-media', id, mime, bytes),
    publish: (state) => ipcRenderer.send('network:publish', state),
  },
  // The local API (1.19.5): other apps and devices on the church network
  api: {
    configure: (options) => invoke('api:configure', options),
    status: () => invoke('api:status'),
    startPairing: (scopes) => invoke('api:pair-start', scopes),
    stopPairing: () => invoke('api:pair-stop'),
    removeDevice: (id) => invoke('api:remove-device', id),
    removeWebhook: (deviceId, hookId) => invoke('api:remove-webhook', deviceId, hookId),
    setPaused: (paused) => invoke('api:pause', paused),
    setKeyLifetime: (days) => invoke('api:key-lifetime', days),
    event: (event) => ipcRenderer.send('api:event', event),
    setModules: (list) => ipcRenderer.send('api:modules', list),
    reply: (id, answer) => invoke('api:reply', id, answer),
    onCommand: (callback) => {
      const listener = (_event, message) => callback(message);
      ipcRenderer.on('api:command', listener);
      return () => ipcRenderer.removeListener('api:command', listener);
    },
    onChange: (callback) => {
      const listener = (_event, detail) => callback(detail);
      ipcRenderer.on('api:changed', listener);
      return () => ipcRenderer.removeListener('api:changed', listener);
    },
    // The preacher's voice from a paired device (1.19.32)
    onAudio: (callback) => {
      const listener = (_event, message) => callback(message);
      ipcRenderer.on('api:audio', listener);
      return () => ipcRenderer.removeListener('api:audio', listener);
    },
  },
  library: {
    getFolder: () => invoke('library:get-folder'),
    chooseFolder: () => invoke('library:choose-folder'),
    forgetFolder: () => invoke('library:forget-folder'),
    list: (dir) => invoke('library:list', dir),
    read: (path) => invoke('library:read', path),
    write: (path, text) => invoke('library:write', path, text),
    onChange: (callback) => {
      const listener = () => callback();
      ipcRenderer.on('library:changed', listener);
      return () => ipcRenderer.removeListener('library:changed', listener);
    },
  },
});
