# Decisions

Each entry records what was decided and why. Add new ones at the end. Reverse a decision only with a new reason, written here.

### D1. On-device speech first, cloud speech optional
- **Context:** The first version called OpenAI through an Azure token server. That server was decommissioned, so the app broke with "405 Not Allowed". Church internet is unreliable, and the owner asked why everything depended on OpenAI.
- **Decision:** A built-in offline engine is the default on desktop: Parakeet TDT 0.6B v2 int8 with Silero VAD via sherpa-onnx, in an Electron utilityProcess. Web Speech is the default on the web. OpenAI Realtime is optional.
- **Why:**
  - It works with no internet and no account.
  - It was the best accuracy for Bible references among the engines tested (`docs/speech-engine-evaluation.md`).
  - It runs on a 2020 Intel iMac.
  - The utilityProcess keeps the UI smooth.

### D2. No servers of our own; Azure removed
- **Context:** Azure (functions, storage, sync) was decommissioned.
- **Decision:** No backend.
  - Desktop keeps keys in `safeStorage` and adds them in the main process.
  - Shared storage is a plain folder of JSON files that any cloud drive syncs.
- **Why:** Nothing to host or pay for and nothing to break. Churches already have a cloud drive.

### D3. Any AI model, all optional
- **Context:** The owner wants people to choose: Ollama for local models, Claude, OpenAI.
- **Decision:** One provider layer (`src/ai/providers.ts`) covering Claude, OpenAI, Ollama and OpenAI-compatible servers. AI only *suggests*, and every answer is checked against the Bible.
- **Why:** No lock-in, offline possible with Ollama, and no hallucinated verse can reach the screen.

### D4. Desktop app is the product; the web version is a demo and a light tool
- **Context:** Dependencies had to be installed separately in the past. Churches use older Macs and Windows.
- **Decision:** An Electron app with everything bundled, including the models. Installers are built by CI on a tag. Updates arrive through `electron-updater`.
- **Why:** One download, nothing else to install, works offline, can place screens and keep keys safe.

### D5. Voice Verses is the main app; ProPresenter is optional
- **Context:** One version made Voice Verses a ProPresenter add-on. The owner said: "So my app will be just a propresenter sidekick? That wasn't the plan!"
- **Decision:** The full app is the default. ProPresenter messaging and the companion screen are optional extras.
- **Why:** This is the product vision: replace ProPresenter, scripture first.

### D6. One renderer for every screen and preview
- **Context:** Text didn't fit the screen, and previews didn't match the outputs.
- **Decision:** Everything draws through `TemplateRenderer` on a stage of fixed height, scaled by `ScaledStage`. `FitText` shrinks text to fit.
- **Why:** What the operator sees is exactly what the room sees, at any size.

### D7. Outputs placed by the app, never dragged
- **Context:** The owner asked: "Must I have the screen open on the app… Can't it be selected in the app?"
- **Decision:** Settings → Screens assigns a display to each output. The app opens each output there full screen, without taking focus, and restores it after a display reconnects.
- **Why:** Volunteers shouldn't have to manage windows. It works with HDMI, an HDMI-to-SDI converter, or any display.

### D8. SDI via a converter now, DeckLink later
- **Context:** The owner has a DeckLink Duo with 2 free SDI outputs.
- **Decision:** Ship with HDMI-to-SDI converters, which appear as displays. Native DeckLink output needs the Blackmagic SDK and testing on the owner's hardware.
- **Why:** Works today with no native code risk. DeckLink can't be tested without the hardware.

### D9. Recommended booth architecture
- **Decision:**
  - Run Voice Verses on the computer that drives the screens.
  - Bring the preacher's mic in by cable: a pre-fader aux or bus from the desk, or one channel out of the DAW (for example Logic → Focusrite output 3/4) into a small USB interface or that computer's input.
  - Video: eGPU HDMI → HDMI-to-SDI converter → a free switcher input → aux → projector.
  - Stage TVs use network outputs.
- **Why:** The fewest parts, with no audio over the network, which adds latency and fragility.

### D10. Auto-show only when certain
- **Context:** The owner wants suggestions with a confidence level, sent automatically only at 99–100%.
- **Decision:**
  - `AUTO_SHOW_CONFIDENCE = 0.99`; anything below is a suggestion with a % and a preview.
  - Clear spoken references always go up in Auto mode.
  - A Preview-first mode holds everything.
- **Why:** A wrong verse on the big screen is the worst failure.

### D11. Follow the reader word by word
- **Decision:**
  - Passages (ranges or chapters) are followed verse by verse.
  - The word tracker searches the whole rest of the verse, with neighbour agreement, and estimates pace between recognitions.
  - The next verse goes live at the end of the verse being read.
- **Why:** The owner reported it was "too slow for fast readers" and that it didn't follow through John 5:8-13.

### D12. Song mode and song following
- **Decision:**
  - A Song toggle pauses scripture detection, except references said outright.
  - Library songs are recognised from what is sung, and the app asks before switching.
  - A live song follows the section being sung.
- **Why:** The owner's request. Worship between sermon parts must not trigger verses.

### D13. Licensed Bibles at run time only
- **Context:** The owner has paid for many translations in ProPresenter, but those licences are tied to ProPresenter.
- **Decision:** API.Bible covers NKJV, NIV and others with the church's own licence, alongside ESV and NLT. Text is fetched a chapter at a time and kept in memory only. FUMS is reported.
- **Why:** This is legal under the publishers' terms. Nothing copyrighted ships in the app.

### D14. Colour teams and themes
- **Decision:** A colour team is 5 named colours. Looks may use `team:<key>`, and so does the app's accent. Teams can follow the month. A theme is a saved set of assignments plus a team.
- **Why:** The church changes colours monthly and seasonally. One change should recolour everything.

### D15. Screen shapes
- **Decision:** Each output has a shape, defaulting to match the screen. The stage is 1080 tall and as wide as the shape. Wide screens either spread the design or keep it in the middle 16:9.
- **Why:** The owner asked: "if the screen used is a wide 45 stretch width, will it display clean?"

### D16. Live screen design direction: design 3
- **Context:** The owner rejected the first two redesigns: not Apple-quality, too monochrome, stark white, not easier than ProPresenter.
- **Decision:** Design 3, based on research into ProPresenter, FreeShow, Linear's 2026 refresh, Apple's pro apps and Liquid Glass, and ATEM/vMix tally conventions. See `DESIGN_SYSTEM.md`.
  - One screen with no modes.
  - The order of service as a timeline.
  - On Air (red frame) and Next (green frame) with one Take button.
  - Colour taken from the content.
  - Warm graphite dark and warm paper light.
- **Why:** Volunteers under pressure need one obvious action. Colour should carry meaning, and the screens should be the hero.

### D18. Backgrounds made by the app, and layered transitions
- **Context:** The owner chose "Background and transitions" first. Built-in looks were plain black and slides cut hard.
- **Decision:**
  - Moving backgrounds are drawn by the app from gradients, not shipped as videos. They take the colour team's colours, need no files or downloads, and have no copyright to check.
  - Only `transform` and `opacity` animate (the graphics card does it), so they stay smooth on the owner's 2020 Intel iMac. No JavaScript timers drive them (rule 7).
  - They are timed from the wall clock (a negative `animation-delay`), so the projector, lower third and previews match exactly.
  - Transitions belong to a look, with a per-slide choice; the incoming slide's transition is used, as in ProPresenter.
  - The background, the look's shapes and the words change as separate layers, so a verse change never flickers the background.
- **Why:** Rich from the first launch, offline, and the operator's previews still show exactly what the room sees.
- **1.5.1, the speed guard:** each computer measures itself the first time it shows a moving background and keeps them still if it draws under 40 frames a second (Settings can override). The owner asked "is the app going to be slow and freezing?"; the honest answer is that a computer without a working graphics chip can't move full-screen gradients smoothly, so the app must notice and stop rather than stutter. Listening is unaffected either way: it runs in its own process.

### D19. The worship features never guess on the big screen
- **Context:** The owner asked for worship leader voice cues, spontaneous worship captured, and Predictive Next (1.6.0).
- **Decision:**
  - Cues act at once, because a late jump is useless, but only on short utterances and only between sections the song really has. Without section labels nothing is guessed but "from the top".
  - New singing is only *offered*. Its words go on screen after the operator chooses "Show the words live", because speech recognition of singing is rough. It is always saved as a **draft** for a person to check.
  - Predictive Next only fills Next. Scripture still goes up by itself only when said outright or 99% sure (rule 1).
  - Cross-references come from OpenBible.info (CC BY, bundled and credited) rather than a download at run time, so they work offline.
- **Why:** Fast where speed matters, and never a wrong verse or wrong words on the big screen without a person choosing them.

### D20. The app opens full, never blank
- **Context:** The owner opened 1.6.0 and saw an empty live screen: "It looks like nothing is happening. It should come with full sample services."
- **Decision:** Sample services and public-domain songs are added at first opening. The live screen opens on today's service with a picture of each part and its first slide in Next. A demo plays real detection from a script. Samples are clearly marked, never chosen over the church's own work, and removed in one click.
- **Why:** A new church judges the app in its first minute. Showing it working with real content explains it better than any help text.

### D21. Picking a slide and hearing a verse are separate choices
- **Context:** The owner asked for a switch above Live so picked items "go straight instead of staying at preview first". The top bar already had Auto / Ask first for verses found by listening.
- **Decision:** A second, separate setting above Live, "When I pick a slide: Goes live | Waits in Next", for everything the operator picks (strip, verses, songs, parts, moving on by time). Auto / Ask first stays for detection only.
- **Why:** They are different risks. A click is a person's choice, so showing it at once is safe for a confident operator. Detection is the app's guess, which rule 1 governs. One switch for both would force a church to loosen detection to get fast clicking, or slow clicking to keep detection careful.

### D22. Moving on by time never leaves the preacher
- **Context:** The owner asked for the order of service to move on by itself when each part's time is up.
- **Decision:** It is a switch, off by default. Timing starts when a part's first slide goes live. The sermon (by name), a verse on screen and a song being captured are never left by the clock: the tile says "time up" instead.
- **Why:** Announcements and countdowns run to time, but preachers don't. Taking the preacher's verse away because a plan said 35 minutes would be the worst possible surprise.

### D23. Stories are found offline, early, and only ever offered
- **Context:** The owner: when the preacher paraphrases a passage or tells a story with its names ("Zacchaeus climbed a tree"), and even says "help me find it", the app was too slow or never found it. Offline search only matched word-for-word runs, and only once a sentence ended; the AI helper (optional) was asked about one sentence at a time, and "help me find it" alone was too short to ask about.
- **Decision:** A second offline index of single words, weighted by rarity, finds the story from its names and telling words, searched while the sentence is still being spoken. "Help me find it" searches everything said since the screen changed, at once. A story is never shown by itself (at most 90%).
- **Why:** Offline and fast (about 3 ms a search) on the owner's iMac, and works without an AI key. A paraphrase can't be checked word for word, so a person must choose it: rule 1 still holds, and the right verse is in front of the operator seconds earlier.

### D24. A chapter alone is not a verse
- **Context:** The owner: "somewhere in Isaiah 53… the app is always pushing verse 1 to live, which is wrong."
- **Decision:** A chapter named without a verse puts nothing on screen. It is loaded for the operator (verse 1 waiting in Next) and the verse goes up when it is read, quoted or named; a paraphrase is offered.
- **Why:** Rule 1: a verse goes up by itself only when said outright or certain. "Isaiah 53" names twelve verses; guessing the first is usually wrong, and a wrong verse on the big screen is the worst failure. Reading the verse is following, which was already trusted.

### D25. DeckLink output through an offscreen window and a tiny native addon
- **Context:** The owner's switcher is fed by ProPresenter through a DeckLink Duo. "Why can't I send one of Voice Verses' screens through that?" A DeckLink is not a display, so Settings → Screens could not offer it.
- **Decision:** A Node-API addon (`native/decklink`, using the DeckLink SDK headers, which may be redistributed) opens a port and shows frames with `DisplayVideoFrameSync`. Each output is drawn in an offscreen Electron window by the same renderer as every other screen, and its frames are converted to YUV in the addon. Mac first; built in CI for both architectures; a pretend card (`VOICE_VERSES_DECKLINK_MOCK`) tests the whole path without hardware.
- **Why:** Rule 5 (one renderer for every output) still holds, nothing new to install beyond the driver that comes with the card, and Node-API means one build works across Electron versions. Synchronous display is simpler than scheduled playback and right for slides, where the picture changes only now and then.

### D26. Every smart feature is optional, and bold ones start off
- **Context:** The owner: "most features should be configurable and optional… not locked down by default to all of these." Churches differ: some want only verses said outright, some want everything.
- **Decision:** Settings → Features has a switch for each smart feature and three presets (Essentials, Recommended, Everything). A new install is Recommended; features that act on their own in new ways (moment autopilot, sermon points) start off. A reference said outright always works. The detection engine receives plain flags and never reads settings itself.
- **Why:** A volunteer should never be surprised by the app. Presets keep it to one click for most churches; single switches serve the rest. Flags passed in keep detection testable on its own (the detector checks run each feature off).

### D27. Decoupled modules and a local API, not microservices
- **Context:** The owner asked whether the app is built API first, from decoupled modules, with microservices if needed.
- **Decision:** One app, separate modules with narrow edges: detection (`src/speech/`, plain inputs and callbacks), outputs (one renderer, rule 5), screens, DeckLink and ProPresenter each in their own main-process module behind IPC, features as flags. Remote control comes as a **local HTTP API** on the existing network server (1.15.0), not as separate services.
- **Why:** Rule 2 (offline) and the one-download install: microservices would mean more processes to install, start, update and fail on a Sunday morning, on older Macs. A local API gives the benefits that matter here (Stream Deck, phones, other apps) without the cost.

### D28. NDI through the computer's NDI Runtime, not bundled
- **Context:** The owner chose NDI output next. NDI's library may only be redistributed under its SDK licence, which would require Voice Verses' own licence to carry NDI's terms (no reverse engineering, warranty disclaimers, NDI's copyright notice) and to track NDI's latest SDK. The SDK is also confidential.
- **Decision:** Use the free NDI Runtime when the computer has it (NDI Tools, vMix and OBS's NDI plugin install it), loaded with `koffi` (a foreign-function library, prebuilt, nothing to compile) from NDI's public documentation. Nothing from the SDK is in the repository; the SDK was used only in the build environment to test, with the owner's agreement. Show NDI's trademark note and a link to ndi.video wherever NDI appears.
- **Why:** The owner's choice: no change to Voice Verses' licence, the same approach OBS's NDI plugin takes, and churches using NDI already have the runtime. The rest of "one download" is kept: without the runtime, everything else works and Settings says where to get it.

### D29. spirit: a trust ladder per cue, learning by watching
- **Context:** The owner wants the app to learn from how the church uses it and mostly run the service on an autopilot, spirit; cues must first wait in Next for approval, learn from corrections, and go live directly only once the church is confident. Picking cue phrases out of a transcript was asked about.
- **Decision:** Every cue climbs its own ladder: Learning → Ready in Next → Hands-free. Hands-free unlocks after 10 right in a row (owner's choice) and still has to be chosen, then shows a 3-second countdown with Stop; any correction sends the cue back to Ready in Next. Corrections ask one-tap reasons (wrong part, not now, never) that change the cue. spirit learns mainly by **watching**: words said just before the operator went to the same part, at least twice and never before another part, become a suggestion. Picking from the transcript stays as a fallback. Learning goes through the library folder (owner's choice). Scripture keeps rule 1, outside the ladder.
- **Why:** The operator's own actions are better labels than a transcript a volunteer would have to read; a streak plus an explicit choice means nothing goes live by itself that hasn't proved itself in this church, and one correction is enough to take it back. Pure functions over one saved state keep it testable without a browser, and offline.

### D30. spirit learns each type of service separately, and every move has its own ladder
- **Context:** The owner pointed out that services differ (Sunday services, Midweek, Friday Night Prayers, Prayer and Fasting, Youth Day, Christmas, New Year, Easter, weddings, funerals…) and each has its own order. They also want spirit to run the whole service, not only respond to phrases.
- **Decision:** Every service has a type, guessed from its name and day when not chosen. spirit records events, observations and timings per service and type; cues can be kept to a type. Each kind of move (countdown into the next part, next song, moving on by time, the end…) has its own trust ladder like a cue, and only moves spirit can make reliably can earn Hands-free (the next song waits until spirit can tell the singing has finished). What spirit gets ready waits in Next without replacing the slides in the middle, so a mistake costs nothing. Pause hands everything back without changing what was learned. "Just this once" undoes a correction exactly.
- **Why:** A Friday Night Prayers is not run like a Sunday service, and averaging them would teach spirit the wrong habits. Trust has to be earned per move: being right about countdowns says nothing about songs. A volunteer must be able to stop it all at once, and a one-off correction must not undo weeks of learning.

### D31. Practice lives in the operator's window, and only there
- **Context:** Training and the demo after Set up your booth need the real live screen to work, without anything reaching the room (projector, stream, stage, DeckLink, NDI, network screens, ProPresenter), and without teaching spirit.
- **Decision:** `lib/practice.ts` is a flag in the operator's window only, never saved. While it is on, `syncService.broadcast` gives the message to this window's own listeners and nothing else: no other window, no saved live state, no usage report. `onScreens()` is what the room shows (the network publisher uses it); `current()` is what this window shows. ProPresenter sends and clears do nothing, and spirit learns nothing (`learn`, `hearSoon`). When practice ends, this window goes back to what the room shows, and the live screen puts back what it was working on (Next, the reading, suggestions), so nothing from practice waits in Next for a real Take.
- **Why:** Holding the outputs still from the receiving side would need every output, the DeckLink and NDI windows and the network screens to know about practice; stopping it at the one place messages leave is smaller and can't be missed. A flag that isn't saved can't be left on by a crash.

### D32. Three ways into ProPresenter, chosen by the church
- **Context:** The owner's ProPresenter sends each slide to the projector, lower third and stage at once, so a message shows over everything; they found it disruptive and asked for the ways other apps use (a slide whose text follows another app; a slide showing an NDI picture). They judged linked text the most flexible.
- **Decision:** Settings → ProPresenter offers a slide with linked text (Voice Verses writes small text files a text box links to), a slide with Voice Verses' picture (the projector over NDI), and the message (kept as the default for churches already using it). Linked text writes only three named files, atomically, to a folder the church can share; a test write works with sending off so the text box can be linked.
- **Why:** The team keeps control in ProPresenter (they put the slide up and take it down) and each screen keeps its own look; nothing needs ProPresenter's network API for linked text, so it works with any ProPresenter that has Linked Text, even on another computer through a shared folder.

### D33. Modules advertise and subscribe on one event bus, inside the one app
- **Context:** The owner asked for "the most modern and elegant architecture": when something changes or a package is added, it advertises and whatever needs it subscribes. They also want every part reachable by other software (API first), the CCCG Dashboard connected, and the app useful to churches without it.
- **Decision:** An in-app event bus (`src/core/bus.ts`) with CloudEvents 1.0 envelopes and versioned names (`org.voiceverses.<name>.v1`), and a module registry where each module's manifest says what it answers, sends and listens for (`src/core/registry.ts`, `src/core/modules.ts`). Modules publish where the thing happens, once (what the screens show is announced by `syncService.broadcast`); modules that act on the outside world (ProPresenter first, in `src/modules/`) only subscribe, from the window that published. Practice events stay in the window and reach no room subscriber (D31). The local API (step 2.2) will expose the same bus and envelopes to other software; connectors, importers and sermon preparation come after it as modules and API clients. Design: `docs/architecture/README.md`.
- **Why:** Still one app (D27): one download, offline, nothing more to start on an older Mac. A bus removes direct calls between parts, so a new module or connector is one registration and no edits elsewhere; CloudEvents and versioned names let outside software use the events without Voice Verses-specific tooling and without breaking when the app grows. Announcing at the single place messages leave meant ProPresenter now follows every page that puts something on the screens, not only the live screen.

### D34. The local API: paired devices with scoped keys, on the network screens' server
- **Context:** Step 2.2 of the approved architecture (D33): other apps and devices (Stream Deck, phones, the CCCG Dashboard, Planning Center, sermon preparation) must reach every module, on a church network anyone can join, without the internet, and without anything more to install.
- **Decision:** The API is part of the desktop app's main process (`electron/api.js`) on the server the network screens already use, under `/api/v1`, with its own switch (off by default). A device pairs once with a six-digit code shown in Settings (one use, five minutes, five tries) and gets its own random key; only a hash is kept, and the operator chooses at pairing whether it may control the screens (scopes `read`, `control`, `write`). Commands go to the operator's window, where the module that owns them answers (`src/core/commands.ts`); events are the bus's CloudEvents unchanged, over SSE or a WebSocket, and to signed webhooks. Bonjour is answered by a small built-in responder (`electron/mdns.js`), and the WebSocket is written in the app too: no new packages. Described in OpenAPI 3.1 and AsyncAPI 3.0, checked against the code in CI.
- **Why:** A code read off the booth screen proves the person pairing is in the booth, without accounts or passwords; per-device keys can be removed one by one. Answering commands in the operator's window means a remote Take does exactly what the button does, and is refused while practising (D31). Plain HTTP on the church network matches the network screens; keys never travel in the web build (rule 4). No extra dependencies keeps one download and older Macs (D27).

### D35. The service package: one document per service; expected scriptures become slides
- **Context:** Step 2.3 of the approved architecture. The owner wants services prepared elsewhere (the CCCG Dashboard: choir lyrics, announcements, order of service, sermon materials; other churches' tools; sermon preparation) to arrive in Voice Verses ready, and the app to "already know the scriptures that will likely be called".
- **Decision:** One JSON document per service (`src/lib/servicePackage.ts`, `docs/api/service-package.md`), version `1.x`, checked with zod, received over the local API (`POST /api/v1/packages`, scope `write`) or as a file (Services → Import). It becomes an ordinary service of its day: parts, songs as credited lyric slides (and in the song library), announcements, pictures, notes, and part lengths shared by their items. A sender's `id` updates the service it made before. **Expected scriptures become scripture slides in their part** (the sermon if none is named), so they feed the existing "today's plan" context in detection (+0.12 a verse, +0.06 its chapter, capped at 0.98) and loading the part puts the first in Next; detection itself is unchanged. Anything unusable is reported back in plain words, and the rest is used.
- **Why:** A service is the one thing every part of the app already understands (the live screen, the timeline, spirit, Predictive Next, the stage), so a package that becomes a service needs no second path. Putting expected scriptures in as slides makes them visible and editable by the operator, and reuses a context boost that already respects rule 1, rather than a new, hidden way for a verse to go up. Updating by the sender's id lets a dashboard re-send as plans change without filling the calendar with copies.

### D36. Add from a file: read in the app, reviewed before adding; PDF for an exact copy
- **Context:** Step 2.3b. Preachers prepare in PowerPoint, Keynote, Google Slides and Word; the owner wants those to come into a service, with the scriptures expected, without anything else to install. The mock-up (`Add from a file`, four screens) was approved ("Build it").
- **Decision:** The service editor's Add panel has **From a file** (and each section takes a dropped file). The file is read on the computer:
  - PDF pages are drawn by pdf.js (loaded only when a PDF is added) as pictures, exactly as made, or kept as words.
  - PowerPoint (.pptx) and Word (.docx) are unzipped (fflate) and read for their words, pictures, speaker notes, headings and numbering.
  - Text and Markdown are read as they are.
  - A review screen shows what was found, and the operator unticks what isn't for the screens. Written references become scripture slides (a chapter alone starts unticked), points become slides, and the notes go to the stage monitor.
  - Older .ppt/.doc and Keynote files get a message on how to save them as PDF or .pptx/.docx.
  - Speaker and part notes now reach the stage monitor (`SLIDE_UPDATE.data.notes`).
- **Why:** Drawing a PowerPoint exactly as made needs PowerPoint (or LibreOffice) on the computer, against one download and older Macs (D27). Every presentation app saves a PDF that pdf.js draws faithfully offline, so PDF is the exact way and .pptx the editable way, and the screen says so. A review step keeps a wrong guess (a chapter mentioned in passing, a heading that isn't a point) off the screens. That serves rule 1, and the operator stays in charge.

### D37. The guide's voice is recorded ahead, heard only in training, after asking
- **Context:** The owner found the computer's own voice "crazy robotic" and picked a natural voice (voice C: Kyutai's Pocket TTS copying the CC0 voice "developer-1"). Making speech on the computer would add about 100 MB to the installer and use about 600 MB of memory and the processor each time it spoke. The owner then asked that the voice be heard only during training, never during a service, and only after a request to play it.
- **Decision:**
  - Every sentence of the lessons and the demo is recorded ahead (`tools/voice/record.cjs`) and shipped as small MP3 files (`public/voice/`, about 0.6 MB). Each take is kept only when Voice Verses' own speech recognition hears it word for word and its length is natural; a throwaway "Okay." starts each take and is cut off, because the voice mumbles as it starts. CI fails if a line has no recording.
  - The guide is heard only in a lesson or the demo, after "Hear the guide?" is answered Play the voice, each time. While listening to a real microphone it is silent, and Show me the fix is words only.
- **Why:** Nothing is made during a service, so listening never competes with the voice, and the installer barely grows. The web version gets the same voice. A take the voice fumbled is caught before it ships, not in front of a volunteer. A booth computer's sound may go to the room, so it asks every time.

### D38. Voice Verses keeps its own look; the foundation is a synced copy
- **Context:** On 26 Nov 2026 the owner's foundation (first drawn from this app) was merged with Provilion's into one master copy, the owner's `Foundation` repository, with one design kit for new apps (a bright light theme and warm graphite). Voice Verses had its own, older copy and edited it directly, which is how two copies drift apart.
- **Decision:**
  - `docs/FOUNDATION.md`, `docs/foundation/design/` and `.claude/skills/foundation/` are copied from the master by its `sync-into-project.sh` and never edited here; a rule to change goes to the owner as a proposal for the master.
  - Voice Verses keeps its own approved look (warm graphite in the dark, warm paper in the light), not the kit's light theme. The readability rules (FOUNDATION §5: every piece of text measured on its real pixels) apply in full.
- **Why:** One copy can't drift. The look is approved and used in dark booths; the kit is for new apps and redesigns.

### D17. Releases are published by the owner
- **Context:** Tag pushes from Claude sessions are blocked.
- **Decision:** Claude merges to `main` after CI passes. The owner creates a GitHub release with a lowercase `vX.Y.Z` tag on `main`.
- **Why:** This is the only path that works, and it keeps a human approving every public release.

### D39. The stage monitor is read from the platform
- **Context:** The owner asked for "the best for the stage monitor. Anyone on stage should see clearly … the current displayed item, and what is next". The old monitor named the item three times, put Next in 20–24 px on a bright yellow column (readable from about 1–1.5 m on a 55-inch TV; people stand 3–5 m away), named Next by the song instead of its part, and showed nothing next on the last slide of a part.
- **Decision (approved mock-up `docs/design/stage-monitor.html`, 27 Nov 2026):** the item named once (NOW · what · its part); the words as large as they fit; Next along the bottom on a dark band, named by its part, in 46–56 px; Next carries on into the next part of the service; red NOW and green NEXT with their words, as on the live screen; the design drawn at 1920 × 1080 and scaled to any TV.
- **Why:** Sizes follow the sign-makers' rule (about 1 cm of letter height per 1.5 m), so the words read from about 6 m and Next from about 3.5 m. A bright panel glares in a dark room and pulls the eye from the words. Scaling one 1080 design means a 720p or 4K stage TV shows the same thing.

### D40. Automation that isn't sure goes to the logo and asks
- **Context:** The owner (26 Nov 2026): "it is safe to clear to logo first when spirit or any automation is running the service until they are sure the next segment has actually kicked off, as sometimes it might not follow the time schedule accurately. If unsure, actual user/pilot engagement should be requested." Move on by time put the next part on the screens when its time was up, and spirit's Hands-free countdown move did the same after 3 seconds: both went by the clock, not by knowing the part had begun.
- **Decision (approved mock-up `docs/design/moving-on-safely.html`, "Yes to all three", 29 Nov 2026):** when the app moves on by the clock, the screens go to the logo, the next part waits in Next, and a card asks "Has … started?" (Not yet / Show it). Hearing the part begin is the only thing sure enough to show it by itself, and only for a cue spirit has earned Hands-free on; otherwise hearing it asks again.
- **Why:** The logo is never wrong; a part shown before it starts is. One question at the moment it matters keeps the volunteer in charge without making them watch the clock.

### D41. Free translations come from one source, through the desktop app, checked before they are kept
- **Context:** The owner approved the Bible page (29 Nov 2026): several Bibles at once, and free translations added in one click. eBible.org shares public-domain translations as USFM, but sends no headers that let a web page download them.
- **Decision:** The desktop app downloads only a fixed list of six public-domain translations, only from eBible.org, at most 20 MB, through Electron's own network; the page reads the file and keeps it only when all 66 books are there. Every added Bible is kept whole on the computer (it then works offline) under its own `added:<id>`. Licensed translations still come through API.Bible, ESV or NLT at run time and are never stored (hard rule 8).
- **Why:** A fixed list and one host keep the download from being used for anything else, and keep the app to translations a church may use without asking. Checking every book before keeping it means a translation never shows a verse from the wrong Bible without saying so.

### D42. Planning Center comes in by itself, reads only, and never moves a service under the operator
- **Context:** The owner chose Planning Center as the first connector (30 Nov 2026, "Build it" to `docs/design/planning-center.html`). Churches plan in Planning Center Services during the week; the booth needs those plans ready, offline, on Sunday. Planning Center's developer pages are a JavaScript app, but its API describes itself (`/services/v2/documentation`, `/open_api/2018-11-01`).
- **Decision:** Each church connects with its own Personal Access Token (Application ID and Secret), kept locked by the desktop app and sent only to Planning Center: nothing to register, and no Voice Verses server. Plans become services directly (not through a service package: Planning Center's items map onto parts and items more finely than a package's parts), each item carrying where it came from and how it looked when it came in. Changes come in by themselves until an hour before the service, then wait for "Bring them in"; what was changed here stays. Pictures and videos are downloaded, because Planning Center's file addresses expire and its files are removed 15 days after the plan.
- **Why:** The booth must never be surprised during a service (D40), the operator's own edits must never be lost, and the core works offline. A personal token is what a church can do in two minutes; OAuth ("Sign in with Planning Center") would need the owner to register an app with Planning Center and can be added later beside it.

### D43. Devices: an encrypted connection trusted by fingerprint, what each did in plain view, and one switch to pause them
- **Context:** The owner asked how unauthorised people are kept from controlling the screens (30 Nov 2026) and approved all four improvements in `docs/design/device-control.html` ("All", then "Yes, go ahead with device control", 1 Dec 2026). The pastor's iPad (the coming pulpit app) will stand on this.
- **Decision:** Keys work only over https on its own port, with a certificate each Voice Verses makes for itself; devices trust it by its SHA-256 fingerprint (shown in Settings, announced by Bonjour), checked before anything is sent and then pinned. The live screen says which device put up what is on, and its devices button pauses control from every device at once (they can still read). The API keeps what devices did for 7 days. A key stops after it goes unused for a chosen time (3 months by default). Devices paired over plain http pair again once.
- **Why:** A church network is often open Wi-Fi: plain http let anyone there copy a key. A certificate authority can't vouch for a computer on a church network, and a fingerprint read off the booth screen proves the same thing as the pairing code does (D34), without accounts or a server. Seeing who did what, and one switch to stop it, keeps the booth in charge in the moment, which a list in Settings can't. No new packages: the certificate is written with Node's crypto (D27).

### D44. Sermon preparation: one download with two roles, the booth stays in charge
- **Context:** The owner asked whether the preacher could prepare in Voice Verses and, in the service, tap a scripture to put it on the screens without waiting for the booth (30 Nov 2026), wanted it downloadable on its own and connected safely rather than by "an ordinary fragile network address", mostly on an iPad, and approved the mock-up `docs/design/sermon-preparation.html` ("Yes", 1 Dec 2026): taps go straight to the screens and the booth can pause them; one person prepares a sermon for now; AI ideas are optional and later.
- **Decision:** The same Voice Verses download opens as **In the booth** or **Preparing and preaching** (the iPad gets the same screens as an app once the church's Apple Developer membership exists). A preaching computer pairs with the booth once through the local API (D34), checking the booth's fingerprint (D43), and from then on finds it by itself and talks only to that certificate. Sermons are kept on the preaching computer and sent, as they change, into the services they are for as their own items (marked as from the sermon, replaced as a whole when sent again, nothing else touched). Show in the pulpit asks the booth to put up the sermon's own slide; while the booth has paused devices, taps go to Next.
- **Why:** A web page from the booth can't make a secure connection or use an iPad's microphone reliably, and a typed address breaks when the booth's address changes; pairing with a fingerprint and finding by Bonjour fixes both with no accounts or server. Keeping the sermon on the preacher's computer means it is there with no network at all, and the booth always has the latest before the service, so listening expects its scriptures and a tap in the pulpit is one request. Next while paused lets the preacher still help without taking the screens from the booth. Two roles in one download keep installing to one download (CLAUDE.md requirements).

### D45. The preacher's microphone goes to the booth, which does the listening; pairing by QR code
- **Context:** The owner asked whether a microphone on the preacher could be heard through the tablet, and for a connection that isn't clunky, difficult or unstable (1 Dec 2026), then approved `docs/design/pulpit-connection.html` ("Yes", 2 Dec 2026).
- **Decision:** A preaching computer (and later the iPad) sends its microphone's sound to the booth over the pinned connection; the booth listens to it with its own engine and rules, and chooses whether it hears the desk, the device, or the desk with the device taking over when the desk goes quiet. One device's sound at a time. Pairing shows a QR code holding the booth's address, full fingerprint and one-time code; scanning it is the first way, typing stays.
- **Why:** One listening engine and one detection rule in one place (rule 1), no speech models on the iPad, and the booth stays in charge of what it hears and shows. The desk stays first where the preacher's microphone reaches it: fewer things to fail. Sound late is worse than sound missing, so a slow network drops it rather than queueing it. A QR code with the full fingerprint is both easier and safer than reading 12 characters off a screen.

### D46. The run sheet is a fourth output, fed by what actually went live; Voice Verses Online for what lives outside the building
- **Context:** The owner asked for "a beautiful schedule list display and countdown and burnoff after each item in a service … on their large screen … as ON AIR" (3 Dec 2026), approved the run sheet in `docs/design/church-online.html` ("The run sheet is fine"), and said yes to building the coming features before selling and to Voice Verses Online ("1. Yes, 2. Yes", 3 Dec 2026).
- **Decision:** The run sheet is an output like the projector and the stage monitor: the same Settings → Screens, DeckLink, NDI and network outputs carry it, with a phone layout for a narrow browser. It follows the part whose slide last went live, not the clock alone. Teams, members' phones and the run sheet from home will come through a small online service the booth syncs with when it has internet (Voice Verses Online); nothing in the booth waits for it.
- **Why:** One way to put any screen anywhere keeps the booth simple (rule 6), and a TV backstage needs no app, just a browser. A schedule is not proof a part has begun (D40), so ON AIR is what the room actually saw; ahead or behind is measured from that. Work that lives outside the building (a choir member at home, a member's phone) needs somewhere online to meet the booth, but the service itself must never depend on the internet (rule 2).

### D47. The sermon is kept as plain sound on the booth computer, with its words and marks beside it
- **Context:** The owner asked for recorded services to become a podcast every member can get on their phone, and for each Sunday's teaching as the week's devotional (recorded 3 Dec 2026), and said yes to building After the service (its mock-up shows the review page, the podcast episode, the notes and the devotional). Everything it makes (the episode, its chapters, the notes, the transcript, the devotional) needs the sermon's sound and to know when each thing was said and shown.
- **Decision:** The booth keeps what its own engine hears: a WAV at 32 kHz on the computer, written as it arrives, with every sentence's time and marks for parts, verses, songs, slides and points written beside it by the operator's window, which already knows all of them. Marks are not new bus events: the window that records is the one that knows. Kept 30 days unless kept on purpose; repaired after a crash; nothing under 20 seconds; never in practice; a feature that can be switched off. Compressing to a podcast file is left to After the service, when it is saved or sent.
- **Why:** Plain WAV can be written a piece at a time and still be read after a power cut (an M4A or MP3 written live cannot), and costs no CPU while the service runs, so listening stays as light as before (LESSONS "Listening got slower"). 32 kHz holds everything a voice needs at a third the size of 48 kHz. The sound never leaves the computer unless the church saves or sends it, and 30 days keeps a disk from filling up in a booth nobody tidies.

### D48. Write with AI drafts only from the sermon, guarded in code, and a person checks every piece
- **Context:** After the service should give a church its podcast summary, quotes, small-group questions and the week's devotional without someone writing them each week. The owner said "Proceed" (3 Dec 2026) to Write with AI as proposed: drafts from the sermon's own words and scriptures, the pastor checking every word, the church's own AI (Claude, OpenAI or a model on its computer), optional.
- **Decision:** The AI reads only the sermon between the handles: the preacher's words and the scriptures and points that went on the screens. Code, not the prompt, guards the two things that must never be wrong: a quote is kept only if those words are in the transcript, and a devotional's scripture must be one the sermon showed, with the words the booth showed. Every draft must be marked as checked before it can be used or saved. The page says where the sermon's words go before anything is sent. Choosing the AI is separated from the verse assistant's switch, so a church can write with AI without AI listening in the service.
- **Why:** A made-up quote put in the pastor's mouth, or a wrong verse in a member's devotional, would do real harm (rule 1's spirit beyond the screens). Models invent quotes and references; checking them against what was heard and shown is cheap and certain. A person checking each piece keeps the pastor responsible for what goes out. Local models keep the sermon in the building for churches that want that.

### D49. The podcast episode is made on the booth computer as an MP3, with LAME as a separate WebAssembly file
- **Context:** After the service part C (approved mock-up `docs/design/where-sermons-go.html`, 3 Dec 2026): churches send each sermon to any podcast they choose, to our own podcast later, or keep the file, with a welcome and a closing around it if they want. Podcast hosts and apps expect MP3; the recording is a WAV. The core must work offline (rule 2) and install as one download.
- **Decision:** The episode (welcome, half a second, the sermon with a short fade in and out, a second, the closing) is made in the main process as a 64 kbit/s mono MP3 (48 kbit/s at 16 kHz) with an ID3 tag: the title, the church as the artist, the year and the chapters (CTOC and CHAP), moved on by the welcome's length. The encoder is LAME compiled to WebAssembly (`wasm-media-encoders`, MIT; LAME itself LGPL), loaded from its own `mp3.wasm`, which the installer keeps unpacked beside the app, so it can be replaced as the LGPL asks, and Voice Verses' own code is not covered by it. Each finished episode is kept for 7 days, so several places with the same welcome and closing share one. Hosts with no public way to send episodes (Spotify for Creators, and any other) are **made ready**: the file saved, the title and description copied, the upload page opened, "I've put it up" kept with the sermon. Places are settings on each computer for now (`podcast-settings`); branches and our own podcast come with Voice Verses Online.
- **Why:** MP3 plays everywhere and every host takes it; WebAssembly runs the same on Intel and Apple Macs and Windows with nothing to install (FFmpeg would add about 80 MB per platform, and its own licence questions); making it on the computer works offline and keeps the sermon in the building until the church sends it. The welcome and closing go in the file itself, so the download and the podcast are the same finished episode.

### D50. People and roles at the booth: 4-digit codes on the computer, Live never locked
- **Context:** The owner asked for role-based control: up to two super admins add admins, and each person can change only what they look after, "so that people won't touch and mess up what they have no business with" (3 Dec 2026). They approved `docs/design/roles.html` and left the booth codes and the order to Claude ("You decide the best booth codes", 5 Dec 2026).
- **Decision:** Off until a church turns it on; the person turning it on becomes the first super admin. Each person taps their name and types a 4-digit code they chose themselves at the booth (never 1111 or 1234); after 5 wrong codes the pad waits a minute. Codes are kept only as a salted PBKDF2 hash (WebCrypto, 120,000 rounds), with everything else in `voice-verses-people` on this computer. Ten parts, each See or Change, started from a role (Runs the presentation, Plans services, Songs, Sound and listening, Podcast, Admin). **Live and Alerts and countdowns are always Change**, and Show me the fix opens any part while it runs. Everyone sees every page: someone else's part shows who looks after it above the page made `inert` (never faded, FOUNDATION §5). A super admin can open it once with their code, until the person leaves that page. At most two super admins, never none, and the person at the booth can't be removed. It stays with the last person, even after a restart, until someone presses Switch, and switching never touches the screens. Who changed what keeps 30 days in IndexedDB (`files` → `people-changes`): settings by their key, screens, services and songs by their item. Changes from Planning Center, a service package or the pulpit are named as such. Put it back undoes one change only if nothing has changed it since.
- **Why:** A booth computer is shared by volunteers in the dark under time pressure: a short code is quick to type and enough to stop mistakes and curious hands, which is the risk the owner described. It is not a defence against someone determined who owns the computer, and the page says so. A service must never wait for a code, so whatever puts things on the screens or fixes them is never locked. Seeing everything lets volunteers learn and check settings without asking. Two super admins means one being away never locks the church out, without many keys to everything. The list stays on the computer, so it works offline. With Voice Verses Online the same people and roles come to every booth computer and branch (D46).

### D51. Checklists before the service start at the booth, by position, and never hold the service
- **Context:** The owner asked for preparatory checklists that volunteers complete before services start, which an admin adds and gives to a group such as camera or sound to mark completed (5 Dec 2026). Claude chose the order: roles at the booth, then the booth's own checklists, then sending straight to podcast hosts, then Voice Verses Online with checklists on phones (approved, `docs/design/serving-teams.html` screen 9).
- **Decision:** A checklist is made once for one or more **positions** at the booth (Presentation, Sound, Stream, Camera 1, …; any name), for every service or chosen types of service, due a set time before the start (0 to 240 minutes). Each position ticks its own copy for each service and day; ticks are kept two weeks (`voice-verses-checklist-runs`), the lists with the settings (`voice-verses-checklists`). A step is a tick or a note; a note counts once written. **Can't do this one** asks why, and at once the live screen warns, the booth check counts it, Who changed what writes it down, and `checklist.problem` goes on the event bus, so a paired app or webhook can tell the leader. What Voice Verses can see for itself (the projector, stage monitor or lower third going out, the preacher's microphone heard, speech recognition, the Bible, today's service loaded, ProPresenter connected) ticks itself, from the booth check, and never over a person's mark. Ticking is open to everyone at the booth; making and changing the lists is part of Services in People and roles. Nothing about a checklist ever blocks Live.
- **Why:** At the booth, before the online service exists, a position is what the church knows: who serves Camera 1 this Sunday comes with serving teams online, so the person ticking types their name (or it is the person at the booth). Positions carry over unchanged when teams and phones come (D46). The app checking what it can see saves volunteers steps and is more reliable than a tick. A problem nobody hears about is no better than no checklist, so it is said the moment it is reported; but a checklist is a help, not a gate: a service must never wait for a list (rule 6's spirit and D50).

### D52. Episodes go straight to the church's own host with the key from its account; hosts that need a registered app are made ready
- **Context:** Part C2 of where sermons go (approved mock-up `docs/design/where-sermons-go.html`, screens 1 and 3; the owner said "proceed!!" to it, 6 Dec 2026). Checked from each host's own API documentation (6 Dec 2026): Buzzsprout (an API token), Transistor (an API key), Podigee (an API key, on plans that have it), Captivate (a user ID and API key) and Podbean (an app's client ID and secret, for the church's own podcasts) all let another app send episodes with what the church copies from its account. Spreaker takes them only through a browser sign-in (OAuth) to an app registered with Spreaker, and Spotify for Creators from no app at all.
- **Decision:** Those five are sent straight to once connected in Settings → Podcast: the key is checked with the host (by listing its podcasts) before it is kept, kept with Electron `safeStorage` (`secrets.js`, providers marked main-only, which the window can save, check and remove but never send requests with), and read only by `electron/podcastHosts.js`, which sends it only to that host's API. The sound goes to the upload address the host gives (its file store) without the key, or to Captivate itself as a form. The episode carries its title, the description as simple HTML with its chapters, the church's name, and the chapters where the host has a place for them (Buzzsprout, Podbean); it goes up as a draft to check or published, chosen per place. A host's draft is made private first and published only once its sound is in. Every place is still saved on the computer first, so a refusal (said in words) leaves Get it ready working. Spreaker, Spotify for Creators and any other host stay made ready. The mock-up's "Connect and send a test" became **Connect and check**: checking the key lists the podcasts, and nothing is posted to the church's feed to test it.
- **Why:** The church's own key from its own account needs no app registration by us, no server and no sign-in page, so it works the same for every church and keeps rule 4 (keys only in the main process, only to that host). A test episode would land in a real podcast feed. Sending a draft by default lets a pastor listen before the world does; a church that trusts it can choose Published. Keeping a local copy first means the internet failing on a Sunday afternoon never loses the episode. Spreaker could be added once Voice Verses has its own registered Spreaker app (the owner's account) and a one-time browser sign-in.


### D53. Voice Verses Online runs on Supabase, with every rule about who sees what in the database
- **Context:** Serving teams, schedules, away days and members' phones need somewhere online for the booth, leaders at home and volunteers' phones to meet (D46). The owner chose Supabase ("Supabase (Recommended)", 6 Dec 2026); the owner makes the project, and its keys come through the secure form, never chat or the repository. The first part's mock-up is `docs/design/online-start.html` (put the church online, the booth connected, people, joining on a phone).
- **Decision:** One Supabase project for every church. Sign-in is by email only: a 6-digit code or the link in the same email, no passwords (Supabase Auth, email OTP, "Confirm email" on). Every table is per church and closed by row-level security, written and tested as SQL in `supabase/migrations/` (part 1: `20261206000000_online_start.sql`): super admins (at most two, never none, enforced by a trigger) and admins run the church; a team's leaders run their team (positions, people, who serves when), and only admins make leaders; a volunteer sees the church's teams and services, the people and schedule of their own teams, and answers only their own places; emails and phones are seen by the person, admins, their own leaders and whoever invited them; an away day's dates by the person and their leaders, its reason only if they share it; someone with no phone is answered for by their leaders. Roles, status and joining change only through `security definer` functions (`create_church`, `ask_to_join`, `let_in`, `turn_away`, `withdraw_invitation`, `claim_invitations`, `set_role`, `remove_member`, `answer_place`, `new_join_link`, `join_link_code`), never a direct update; the columns people may write are granted one by one. An invitation is claimed by signing in with the email it was sent to, which the code just proved. People signed out can only read a church's name from its join link (`church_for_code`). Leaving keeps the name for what someone served and opens their places. CI CHECK 26 (`tools/checks/online-db-check.sh`) applies the migrations to Supabase's own Postgres image and runs `supabase/tests/` as each kind of person, including another church. The booth signs in as the admin who connected it and keeps that session with Electron `safeStorage`; it sends its services up (by its own id, so never twice) and keeps today's schedule, and nothing in a service waits for it (rule 2). The web app on GitHub Pages carries the project's address and its **anon key**, which Supabase makes public by design: it only identifies the project, and gives nothing without a signed-in person and the rules above. This is not a secret in the web build in rule 4's sense; the service-role key never leaves Supabase.
- **Part 1 as built (1.19.41):** invitations are sent by the `invite` Edge Function (`supabase/functions/`), which first checks the caller with their own token and reads the people through the database's rules as them, and only then uses the service-role key (a Supabase secret, never in the app) to send Supabase's invite email, or a sign-in code to someone who already has an account. The emails (`supabase/templates/`) carry the 6-digit code and a link to `#/online/welcome?token_hash=…`, which works with the app's hash router and on a phone that didn't ask for the code. People who asked to join see only the church's name until let in (`private.has_asked`). A service the booth sends carries the booth's id (`events.booth_id`), so a booth removes only its own. Everything is tested against a local copy of Supabase's own images (`tools/e2e/online-stack.cjs`) until the owner's project exists.
- **Why:** The rules live where the data is, so a bug in a page, a booth or a phone can't show one church's people to another, or a volunteer's away reason to their leader; and they are tested the way an attacker would try them, as each person. Email codes suit volunteers who forget passwords and work on any phone and computer; the email proving who someone is lets invitations need no extra link or token. Supabase gives Postgres, sign-in and live updates without running our own server, keeps a church's data in one region, and can be moved off (it is plain Postgres) if ever needed. A single project keeps cost and upkeep to one place for every church.


### D54. Who serves when: planned by leaders, nobody told before Send, fair by the rules, away days kept private
- **Context:** Part 2 of Voice Verses Online (approved `docs/design/serving-teams.html` screens 1, 2, 3 and 6; "Complete the online", 6 Dec 2026). Leaders need to plan a month without everyone seeing half-made plans, without asking people who are away, already busy on another team, or worn out; volunteers need to answer in one tap and say when they're away without explaining themselves.
- **Decision:** A place is planned (`draft`) until its leader presses **Send**, which asks every planned place at once, by that leader (`send_requests()`); volunteers see only places that were sent (the select policy hides drafts), and `answer_place()` treats a planned place as not theirs. **Fill the open places** is worked out on the leader's device (`lib/online/schedule.ts`, CHECK 28), from what the leader may already see: their team's people, positions and places, their people's away dates (never the reason unless shared), and `serving_elsewhere()`, which tells a team's leaders only which of their people are on which other team at that time, never that team's answers. It never offers someone away (that day or that part of it, for every team or this one; repeats by week, every other week or the same weekday of the month), on another team then, already in that service, who said no, or at their most for the month (the lower of the team's rule, default twice, and the person's own); whoever has served least that month goes first. Each team's rules (`teams.most_a_month`, `ask_weeks_ahead`) are changed by its leaders; a person's own most (`members.most_a_month`) by them. A position a service doesn't need is a place marked `not_needed`, once per service. A new away day over a place someone was asked for or said yes to is said at once, and saving it answers "can't" for that place, so the leader sees it open with their name (swaps come with planning a month, part 3). Someone without a phone has their away days added and their places answered by their leaders.
- **Why:** Volunteers trust a schedule that only shows what they're really asked; a leader can try things out without anyone being told. Doing the fair choice on the leader's device keeps the database's rules simple (it already decides what the leader may see), and makes the choice testable in Node. Never offering someone away or busy, instead of only warning, is what makes away days worth adding. Saying "can't" when someone becomes away after saying yes is never quiet: the leader sees the open place and who it was.

