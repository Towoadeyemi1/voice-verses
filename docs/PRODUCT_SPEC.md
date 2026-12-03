# Voice Verses: product specification

This document describes what the app does, precisely enough to rebuild it. Numbers are the shipped values, and the file that holds each one is named so it can be checked. The current version is in `package.json`.

## 1. Purpose and users

A church presentation app whose core is **listening**. It follows the preacher and puts the right scripture on every screen without anyone typing. It also runs everything else in a service: songs, pictures, videos, countdowns, announcements, the order of service and logos.

The goal is to replace ProPresenter as the church's main presentation app. ProPresenter integration remains optional, for churches that keep both.

- **Users:** volunteers in a dark booth, under pressure, little training. Other churches download it too, so nothing may assume the owner's hardware.
- **Platforms:**
  - macOS 12 or later on Intel and Apple chips (built separately).
  - Windows x64.
  - A web version on GitHub Pages, with fewer features: no built-in speech engine, no screen placement, no stored keys.

## 2. Listening (speech engines)

Engine types are `builtin`, `webspeech` and `openai` (`src/speech/SpeechProviderFactory.ts`). The default is `builtin` on desktop and `webspeech` on the web.

- **Built-in (desktop, offline):**
  - Runs in an Electron utilityProcess (`electron/speech/worker.cjs`) using `sherpa-onnx-node` 2.0.0, the NVIDIA **Parakeet TDT 0.6B v2 int8** model, and **Silero VAD**.
  - VAD settings: threshold 0.7, minimum silence 0.25 s, maximum speech 8 s, 0.3 s pre-roll.
  - Call `vad.front(false)`, because Electron forbids external buffers.
  - Audio is captured at 16 kHz by an AudioWorklet.
  - Partials are lag-aware: `MAX_LAG = 0.4` s, with the clock anchored on the earliest audio arrival. The partial interval adapts to 3× the decode time, clamped to 0.5–3 s, so a slow computer never falls behind.
  - The models download at build time (`npm run models`, `scripts/fetch-models.mjs`) and ship inside the installer, so users install nothing else.
- **Web Speech:** the browser's recogniser, online, on the web build.
- **OpenAI Realtime:** transcription-only session through `/v1/realtime/client_secrets` and `/v1/realtime/calls` with `gpt-4o-transcribe`. Optional, and needs a key.
- **Microphone:** any input device, including multichannel interfaces.
  - Requests up to 32 channels (`MAX_CHANNELS`) and picks one channel, for example the preacher's desk channel. Settings → Speech shows a meter for each channel.
- **Test with a recording** (Settings → Speech): runs the shipped engine and detector on an audio file in 15 s chunks and lists what would have been shown.
- **Background:** detection and display keep running when the app is not the focused window.
  - Main process switches: `disable-renderer-backgrounding`, `disable-background-timer-throttling`, `disable-backgrounding-occluded-windows`.
  - Windows are created with `backgroundThrottling: false`.
  - `powerSaveBlocker` uses `prevent-display-sleep` while outputs are open or listening, and `prevent-app-suspension`.

- **Microphone access and sound check** (1.6.1):
  - The desktop app asks the system whether it may use the microphone (`mic:status`: granted, denied, restricted, not-determined). When refused, Settings → Listening and a failed Start listening say so, with "Open microphone settings" (`mic:open-settings`: macOS Privacy → Microphone, Windows privacy-microphone).
  - Settings → Listening runs a sound check while open: one bar for what Voice Verses hears (the chosen channel, or the first two for the normal input), and a meter per channel to pick the preacher's. "Sound is coming in" holds 2.5 s after the last sound above 5%.
  - The input is saved with its name (`audioDeviceName` in `cornerstone-settings`) and found again by name when its id changes.
  - Listening with no sound (volume under 2) for the first 10 s shows "No sound is reaching Voice Verses", with a button to the Listening settings.

## 3. Detection (the heart)

`src/speech/VerseDetectionController.ts` receives every partial and final transcript.

1. **Normalisation** (`transcriptNormalization.ts`):
   - Number words become digits.
   - "verses" and "verse" are handled, `3 :16` is collapsed, and ranges and "through/to" are understood.
2. **References** (`referenceExtraction.ts`):
   - Book names and their spoken variants are recognised, including single-chapter books.
   - Concatenated numbers are split ("John 316" becomes John 3:16).
   - It returns the last confident reference spoken.
   - Forms understood: "John 3:16", "John chapter 3 verse 16", "John 5:8-13", "John 5 from verse 8", and a whole chapter ("John 5").
3. **Partials:** a reference in a partial transcript is acted on when at least 2 words follow it, so it cannot still grow (3:1 becoming 3:16). Otherwise it waits for the final.
4. **Passages:** a range becomes a passage, and each verse goes on screen as it is read.
   - **A chapter named without a verse** (1.11.0: "somewhere in Isaiah 53", "turn to Psalm 23", not "John 5 from verse 8") puts nothing on screen. The whole chapter becomes the passage, `onChapterCalled` loads it into the live screen (verse 1 in Next, "which verse?"), and the verse goes up when three pairs of its words are heard, clearly more than any other verse of the chapter (read or quoted). A verse paraphrased is offered (two or more telling words shared, more than any other verse of the chapter; 55% and up). Showing any verse ends the wait.
   - **"Verse 5"** with no book, while a chapter is called or a passage is being read, is that verse of it, said outright (in a partial, once a word follows the number).
   - **Following inside a passage** (`followPassage`) compares word pairs from the last 12 words heard with each verse of the passage.
   - **The word follower** (`readingTracker.ts`):
     - `readingPosition` finds the last word read, searching the rest of the verse. A jump counts only when the neighbouring word agrees, so a common word cannot jump it ahead.
     - `wordsAhead` estimates the reader's pace and runs up to 3 words ahead between recognitions. It stops after a 2.5 s pause.
     - When the last word of a verse is read, the next verse of the passage goes live.
5. **Reading on without a reference** (`scriptureMatcher.followReading`): compares the last 14 words with the next 1–4 verses after the one on screen.
6. **Quotes without a reference** (`scriptureMatcher.findQuotes`):
   - The index holds word trigrams of KJV and WEB, hashed with FNV-1a and kept as sorted arrays.
   - Words are reduced to a common form: archaic endings, thee/you, hath/has.
   - Phrases found in more than 120 verses (`MAX_COMMON`) are ignored for finding candidates.
   - **Confidence** = coverage × (0.75 + 0.25 × distinctness).
     - Coverage is measured with all trigrams over the last 40 words.
     - Distinctness compares the match against rivals that have at least 3 hits.
   - `AUTO_SHOW_CONFIDENCE = 0.99`: only a verse said word for word, with nothing else matching, goes up by itself.
   - Everything else is a **suggestion** with its percentage (high ≥ 0.75, medium ≥ 0.45) and a preview of the verse.
6b. **Stories told in the preacher's own words** (1.10.0, `scriptureMatcher.findStory`):
   - A second index of single words (KJV and WEB, stems without a final "e"), searched by weight: words in fewer verses count more (`ln(N/df)`), words in more than 1,200 verses are ignored, and a verse is weighed by its length (gently, like BM25). Its neighbours count a little (±1 at 0.35, ±2 at 0.15), because a story is told over several verses. One verse per story is offered (others within 3 verses are dropped).
   - A few modern words also look for the Bible's own ("boat" → ship, "giant" → Philistine, Goliath; `STORY_WORDS`).
   - It needs three **telling words** (in under 300 verses: names, places, "sycamore", "fleece"), or two **very rare** ones (under 40 verses: "Goliath", "sling"), or two telling words in the verse when its chapter has three, two of them very rare (Goliath is named early in 1 Samuel 17, the sling at the end). The best match must have a word in under ~150 verses and enough weight overall.
   - Confidence = 0.3 + 0.35 × strength + 0.2 × how far ahead of the next story it is (counted fully only with three telling words), at most `STORY_MAX_CONFIDENCE` 0.9. **A story is always a suggestion, never shown by itself.** It is offered only when it is surer than the quote search's best.
6c. **While the sentence is still being spoken** (1.10.0; 450 ms from 1.11.0): every 450 ms, once the sentence has 6 words and 3 more since the last look, the quote and story searches run on the partial transcript and offer what it sounds like. Nothing goes on screen from a partial; a whole verse quoted word for word still goes up when the sentence ends (99%).
6d. **"Help me find it"** (1.10.0, `ASKED_TO_FIND`): "help me find it", "somebody find it", "can you find…", "what verse is that", "look it up", "put it on the screen", acted on once per sentence as soon as the partial has it. Everything said since the screen last changed (up to 80 words) is searched at once, more widely (two telling words are enough), the AI assistant (if on) is asked about the last few sentences together, and the operator sees "Asked to find a scripture".
6e. **Offering** (1.11.0, `offer`): each candidate is made surer by context, up to 0.98 (never enough to go up by itself): the chapter called or being read +0.15 (its book +0.05), a verse planned in today's service +0.12 (its chapter +0.06, `setPlanned`), a book hinted at in the last minute +0.1. Only the best and those within 0.2 of it are offered, none under 20% (`MIN_OFFER`). Each offer carries its sentence (`utterance`) and search (`batch`): the live screen drops a sentence's earlier, less sure guesses when a later search of it offers more.
7. **AI assistant** (optional):
   - When the words describe a verse but don't quote it (and no quote or story was found), it asks the chosen model. A sentence under 8 words is asked about with the one before it. Bible people's names (Zacchaeus, Gideon, Elijah…) also wake it (1.10.0). It asks (Claude, OpenAI, Ollama or OpenAI-compatible) for a reference using a JSON schema.
   - The answer is checked against the Bible before it is offered.
   - It is shown as an "AI suggests…" suggestion, never auto-shown.
8. **Commands:** "next" or "next verse" (alone, on a final transcript) moves on. "previous verse" goes back. In song mode, "next" moves to the next slide.
9. **Duplicates and timing:** the same verse is not shown again within 10 s (`dedupeWindowMs`). Debounce is 500 ms.
10. **Song mode** (the ♪ Song toggle by the transcript):
    - Pauses scripture detection while people sing. A reference said outright, such as "John 3:16", still works.
    - **Library songs are recognised** from the words sung (`lyricsMatcher.ts`: triples score 2, pairs score 1). The app asks before switching to the song, and does not re-ask about the same song within 60 s.
    - **Following a song:** once a song is live, the matcher follows the section being sung and moves the slide.
    - **Worship leader cues** (1.6.0, `src/speech/worshipCues.ts`): "one more time", "sing it again", "last time", "go to the bridge", "back to the chorus", "pre-chorus", "verse two", "from the top".
      - Only an utterance of 10 words or fewer counts (a sung line with "again" is not a cue); "again"/"one more"/"last time" alone need 4 words or fewer, and a bare "verse" is ignored.
      - Acted on once per sentence, as soon as the partial transcript has it. The operator sees "Heard “go to the bridge” · Went to Bridge".
      - Targets use the slides' section labels in sung order: a section goes to its next occurrence after here, else the last one before. "One more time" goes to the start of the section being sung, or of the one just sung if the lyrics moved on in the last 4 s. Without section labels only "from the top" is followed.
    - **Spontaneous worship** (1.6.0, `src/lib/spontaneousSong.ts`): in song mode, two finished sung lines in a row (4+ words) that match neither the song on screen (score < 3) nor any library song (< 4) bring a "Singing something new" suggestion (at most once a minute).
      - "Show the words live" captures: each sung line (3+ words, fillers dropped, a line heard twice in a row kept once) goes up two lines to a slide, and the middle shows the song so far. A captured song is not followed or cued.
      - "Stop and save", song mode ending, or anything else going live ends it and saves a draft song (category Drafts, tags `draft`, `sung live`): lines sung three or more times become the Chorus, the rest Verses of four lines, Chorus after each verse.
12. **Predictive Next** (1.6.0, `src/speech/scriptureHints.ts`, `src/lib/predictNext.ts`):
    - A hint is a book named without a chapter ("the book of Acts", "turn to Isaiah", "in Romans", "Proverbs says") or a writer saying something ("Paul says", "as David wrote", "Jesus said"); with both ("Paul says the same thing in Romans") the book wins. Book names that are ordinary words or people (Job, Acts, Mark, John, Numbers…) count only after "the book of", "turn to", "the gospel of" and similar.
    - Candidates in the hinted books, best first: scripture planned in today's service (score 3), cross-references of the live verse (2, by votes), of the 4 verses before it (1.2 down). Verses already shown are skipped.
    - The best goes into **Next** labelled "likely next (why) · Take to show it". It never goes on screen by itself, and not while the operator has a suggestion in Next or a song is being captured.
    - Cross-references: OpenBible.info (CC BY), top 10 per verse with 4+ votes, bundled (`src/data/cross-references.json`, loaded when first needed; see `src/data/CROSS-REFERENCES.md`). Credited in Settings → Bible.
13. **Send mode** (`src/lib/sendMode.ts`, key `voice-verses-send-mode`):
    - **Auto:** clear references and 99%+ matches go live.
    - **Preview first (Ask):** everything waits in Preview/Next until the operator takes it.

The checks in `tools/speech-eval/detector-check.ts` cover all of the above and run in CI. Add a case for every behaviour change.

## 4. Bibles

- **Bundled (offline):** KJV (with italics shown and margin notes removed), WEB, ASV. Loaded lazily.
- **The church's own Bible file** (1.19.15, `lib/bibleFiles.ts`; Settings → Bible → Your own → Add a Bible file): OSIS XML (container or milestone verses), USFX XML, Zefania XML, USFM (one book, several joined, or a .zip as eBible.org shares them) and JSON (the built-in shape, BibleSuperSearch's), in UTF-8 or UTF-16. Read on the computer into the 66 books in order; footnotes, cross-references, headings and Strong's numbers are left out; the translators' added words become `{word}` (italics, like the built-in KJV); a verse across paragraphs is joined with a space; books outside the 66 are left out and counted. Its name and short name come from the file (Digital Bible Library metadata in eBible.org zips, the copyright page's title, OSIS `osisWork`, Zefania `title`/`identifier`), else from the file name. The Bible is kept in IndexedDB (`files` → `custom-bible`; an older one in localStorage is still read), its name in `cornerstone-custom-bible-info`; the screens, the Settings card and the live screen's translation switch use its short name. A book it lacks comes from the KJV. A message says how many verses were read and what was left out. Checked in CI by `tools/checks/bible-files.ts` and end to end by `tools/e2e/bible-file.cjs` (a whole KJV-text Bible as a USFM .zip). Tested on eBible.org's WEB (USFX) and KJV (USFM): every verse of the 66 books read.
- **Several Bibles, and free translations in one click** (1.19.24, approved mock-up `docs/design/bible-page.html`, D41; `lib/addedBibles.ts`, `lib/freeBibles.ts`, `electron/freeBibles.js`):
  - Settings → Bible: **On this computer** (KJV, ASV, WEB and every added Bible, marked Added; one tick chooses the translation on the screens; Save as a file), **Free translations to add**, **Your Bibles** (each added Bible with its verses and where it came from; Remove asks once; Add a Bible file), and **Over the internet** (ESV, NLT, API.Bible, as before).
  - Free translations (public domain, from eBible.org as USFM, each read in full on 29 Nov 2026): BSB (engbsb, 31,086 verses), YLT (engylt, 31,102), GNV (enggnv, 31,090), WEBBE (eng-webbe, 31,098), DRA (engDRA, 31,438), RV (eng-rv, 31,086). **Add** downloads it in the desktop app (`bibles:download`: only these six ids, only from `https://ebible.org/Scriptures/<id>_usfm.zip`, through Electron's own network so it follows the computer's proxy, at most 20 MB, progress as `bibles:progress`), reads it with `readBibleFile`, refuses it when books are missing (saying which), then keeps it. Without the desktop app the buttons are off and say why. `VV_TEST_EBIBLE_BASE` points the download at a stand-in for tests.
  - Each added Bible is kept whole in IndexedDB (`files` → `bible-<id>`); the list (`id`, short name, name, verses, source `ebible`/`file`, licence, when) in localStorage `voice-verses-added-bibles`, so every window labels it. Its version key is `added:<id>`; its short name is shown after the reference and in the live screen's translation switch. A Bible file named like one already added replaces it; otherwise it is added beside the others. Removing the Bible on the screens goes back to the KJV.
  - The one Bible file added before 1.19.24 (`custom-bible`, `cornerstone-custom-bible-info`) moves into the list by itself at start, and a screen set to it follows it.
- **Online, licensed, chapter at a time** (`src/lib/onlineBibles.ts`):
  - Text is cached in memory for the session only and never stored on disk.
  - **API.Bible** (`rest.api.bible/v1`, header `api-key`):
    - Whichever translations the church has licensed: NKJV, NIV, CSB, NASB, AMP and others.
    - Verses are parsed from the JSON content by `attrs.verseId`.
    - Each time a verse is shown, its FUMS fair-use token is reported to `fums.api.bible/f3` with an image request.
  - **ESV** (`api.esv.org`, text with `[n]` verse markers).
  - **NLT** (`api.nlt.to`): HTML `verse_export` blocks, with footnotes removed (drop the nested `tn-ref` span first, then the `tn` note).
- Translations bought inside ProPresenter can't be used outside ProPresenter. Say so in the UI.
- Version keys: `kjv`, `web`, `asv`, `esv`, `nlt`, `api:<bibleId>`, `added:<id>` (`custom` only until it moves into the list). `BibleParser.getVersionLabel()` gives the label shown after a reference.

## 5. Outputs (screens)

| Output | Route | What it shows |
| --- | --- | --- |
| Projector | `/projection` | Live content in its look; video slides full screen with sound; pictures as they are; a countdown full screen or in the corner; the logo |
| Lower third | `/lower-third` | The stream look on a key colour (green by default); `?transparent=1` for OBS/vMix browser sources |
| Confidence / stage | `/confidence` | Current verse or slide, what is coming next, the clock and the countdown; its own settings |
| Run sheet | `/run-sheet` | The order of service for the team (1.19.33): ON AIR on the part now with its time left, parts done, NEXT, the service clock, when it ends and how far ahead or behind; a phone layout under 720px wide |

- **Shared state:** `syncService` uses BroadcastChannel plus the localStorage keys `voice-verses-live` and `voice-verses-countdown`, so a window opened later catches up.
- **Settings → Screens** (desktop, `electron/screens.js`):
  - Each output is Off or assigned to a display.
  - The app opens that output frameless and full screen on its display (`setSimpleFullScreen` on macOS), shown with `showInactive` so it doesn't take focus.
  - It reappears when a display is plugged back in.
  - It closes and reopens with the main window.
  - Esc on an output on the main screen turns that output off. The handler is deferred with `setImmediate`.
  - It warns when an output would cover the operator's screen.
- **Screen shape** (`src/lib/screenShapes.ts`), for each look-drawn output:
  - Shapes: Match the screen (the default, measured from the output window), 16:9, 16:10, 21:9, 32:9, 4:3, or a custom size.
  - The stage is 1080 tall and `round(1080 × ratio)` wide.
  - On screens wider than 16:9 the design either **spreads** across, or stays in the **middle** 16:9 with the background filling the sides.
- **Network outputs** (`electron/network.js`, port 47100):
  - Any device's browser can show any output.
  - `/live` is a Server-Sent Events stream of the live state, templates, assignments, logo, Bible version, colour team and screen shapes.
  - `/media/:id` serves media with Range support.
  - Viewer pages are flagged with `window.__VOICE_VERSES_NETWORK__`.
- **SDI:** a DeckLink port directly (below), or an HDMI-to-SDI converter on a spare video output.

- **The run sheet** (1.19.33, D46, approved mock-up `docs/design/church-online.html` screens 1 and 2; `lib/runSheet.ts`, `components/RunSheetScreen.tsx`, `pages/RunSheet.tsx`, CI CHECK 18 `tools/checks/run-sheet-check.ts`, `tools/e2e/run-sheet.cjs`):
  - The live screen writes the run sheet (key `voice-verses-run-sheet`) whenever the service or the part on air changes, never while practising. The part on air is the part whose slide last went live (the same one moving on by time follows). Each part's planned start and length come from the timeline (its timer, else a typical length for its kind).
  - **On a big screen**, drawn at 1920×1080 and fitted to any shape, always dark: ON AIR (red, with words) and the part's name, what it holds (its songs, "2 slides, 1 video", its readings, else its section; never its own name again), a ring with the time left of its planned length (amber, "+1:20 over its 5:00" when over), the service clock, Ends at (the planned end moved by how late it is running), and "● n min behind" (amber) / "ahead" (green) / "On time". On the right, the service's name and start, then up to 7 parts: the last two done ("✓ done", grey with a bar, never faded), ON AIR, NEXT (green, with words), then later parts and "and n more". Before the service: "STARTS AT 10:00" and the first part as NEXT.
  - **Ahead or behind:** when the part on air went live against its planned start on the service's day, plus any time it has run over. More than two hours off is a rehearsal or a sample, and shows neither.
  - **On a phone** (any window under 720px wide): ON AIR with its time left, NEXT, then every part with its time, done and ON AIR marked, and when it ends.
  - **Where it shows:** Settings → Screens → Shows … Run sheet (a fourth output, `runSheet` in `electron/screens.js`, so a display, a DeckLink port or NDI can carry it too), and any browser through network outputs: the start page offers Run sheet, or `http://<booth>:47100/#/run-sheet` (the snapshot carries `runSheet`).
- **Settings → Screens and outputs** (1.14.0, `components/ScreenSettings.tsx`; also on the Screens page). Network is part of it.
  - **The room:** a picture of every display (this computer drawn as a laptop, others as monitors, numbered), each DeckLink port (a box with SDI connectors), "NDI on the network" (1.15.0; its panel has a switch per output) and "On the network", each showing what it shows through the real renderer (`settings/OutputPreview.tsx`; a sample KJV verse when nothing is live; the lower third over a dark stand-in, not its key colour). A display an output was set to but that isn't connected shows as "Not connected". **Identify screens** puts a big number and name on every display for 4 seconds (`screens:identify`).
  - **The chosen screen:** Shows Projector | Lower third | Stage monitor | Nothing (one output per screen or port; choosing moves it there); for a port, the video format, Show test colours and "Sending · format · n pictures a second" or why not; Show its number. A warning when an output would cover the screen you work on. For the network: Share on/off, port, every address with Copy, how many devices watch.
  - **Each output and where it goes:** a preview per output listing every destination (a screen, a DeckLink port, any browser), each with a dot (amber when not connected or not sending), its screen shape (Projector and Lower third), and "Send it somewhere else too" (a screen, a free port, the network) or take it off. An output can go to a display and a port at once.
  - **Ways to connect a screen:** a display cable, Blackmagic DeckLink, the network, ProPresenter (links to its page), NDI® (Ready / On / Needs NDI Runtime), Syphon and Spout (planned), each with its state; the NDI trademark note and a link to ndi.video under them.
  - Moving backgrounds on this computer (Automatic, Always move, Keep still).
- **ProPresenter: three ways** (1.19.3, D32), chosen in Settings → ProPresenter → "How the words get into ProPresenter" (`ProPresenterSettings.route`: `linked` | `ndi` | `message`, default `message`, so a church already using the message sees no change):
  - **A slide with linked text** (`electron/linkedText.js`): with "Send the words to ProPresenter" on, each verse that goes live is written to `verse.txt` (the words), `reference.txt` ("John 3:16 KJV") and `verse-and-reference.txt` (both, two lines), each through a temporary file then renamed; Clear (Esc), the logo, and a slide going live empty them. "Also song words" (`linkedSongs`, off) writes a song slide's words, with "Song · Section" as the reference. The folder is `Documents/Voice Verses/ProPresenter` unless another is chosen (`linked-text.json` in the app's data folder): for ProPresenter on another computer, a shared or synced folder. Show the files, Write a test verse, Clear it (these two work with sending off), the files listed, and the six steps in ProPresenter (a slide with a text box → Format → Linked Text → File). Only those three file names are ever written.
  - **A slide with Voice Verses' picture**: the projector output over NDI (1.15.0), switched on from this page; ProPresenter adds it as a live video input on its own slide. Nothing else is sent. Steps in ProPresenter, the NDI Runtime note.
  - **A message over everything**: the "Voice Verses" message, below.
  - Nothing is written or sent in practice. The booth check checks the way chosen: the folder can be written to; the projector is going out over NDI; or the message is ready.
- **ProPresenter (optional, 7.9+ API), the message way:**
  - **Settings → ProPresenter** (1.14.0): a status card ("Connected to Mac-mini · ProPresenter 21.4 · port · message ready", or "Can't reach ProPresenter", or "Not connected") with the Send verses switch; **ProPresenter on your network**, searched on opening and with Search again (`propresenter:search`): this computer from its listening ports (`lsof` on Mac, `tasklist` + `netstat` on Windows), Bonjour (`_pro7proremote._tcp` and others, 1.5 s), and every address of the local /24 networks on ports 50001, 1025, 20652 and the saved port (TCP connect within 450 ms, 128 at a time), each confirmed with `/version`. **Connect** saves it and creates the "Voice Verses" message with the best-suited theme if missing (`propresenter:set-up`). Then what ProPresenter shows (its look, stage screens, Send a test verse, Clear it, companion screen), "Not in the list?" in three steps, and Type the address yourself.
  - Creates a message named "Voice Verses" (`{Verse} — {Reference}`) and triggers it with token values; can also show a stage message.
  - (1.18.4) The message is always addressed by its uuid, read from `/v1/messages` by its exact name, and looked up again if ProPresenter forgets it. A new message is posted with only its name (no uuid, no index). The message list is compared before and after; if ProPresenter changed another message instead, Voice Verses names it and stops. After each verse, `/v1/status/layers` says whether messages are showing; if not, a warning (once, until one shows) says what to check in ProPresenter. The test verse says the same. **Why isn't it on the screens?** (button beside Send a test verse, and shown after each test verse) lists what ProPresenter says: the message's text, each token's kind and value, its theme, the Messages layer, the audience and stage screens, and the current Look's Messages layer per screen, each with a grey tick or amber mark and what to change (`propresenter:diagnose`).
  - (1.18.5) Before each verse, if Voice Verses' verse was showing after the last one and ProPresenter's Messages layer is now off, someone pressed Hide there: the verse is not sent, and Voice Verses stops sending until **Send again** (toast) or a test verse. Clear (Esc), and a song or slide going live, clear Voice Verses' message (and its stage message, if it sent one); only what Voice Verses sent since it last cleared. Set-up picks a theme named lower/third first, then message, then scripture.
  - Host and port are validated, and requests time out after 3 s.
  - A simple "ProPresenter companion" screen exists for churches that only want that.


**NDI® out** (1.15.0, `electron/ndi.js`, `electron/ndiFrames.js`): each output can also be sent as an NDI source ("COMPUTER (Voice Verses Projector)", "… Lower third", "… Stage"), at 1920×1080, 30 frames a second when it changes, and the last frame again every second so receivers keep it. Drawn in an offscreen window like DeckLink (rule 5). Opaque outputs go as BGRX; the lower third goes see-through as BGRA (its `?transparent=1` page, Chromium's premultiplied alpha turned straight, as NDI wants). Frames are sent on NDI's own thread (koffi `async`), one at a time per output. Uses the free **NDI Runtime** when the computer has it (`NDI_RUNTIME_DIR_V6/V5`, `/usr/local/lib/libndi.dylib`, `C:\Program Files\NDI\NDI 6 Runtime\v6`; `VOICE_VERSES_NDI_LIB` for tests) through `koffi` (no compiling); Voice Verses doesn't ship NDI's library (D28). Without it, Settings and the booth check say to get NDI Tools from ndi.video/tools. Status per output: Sending, how many receivers, see-through. Saved in `ndi.json` in the app's data folder. Wherever NDI appears: "NDI® is a registered trademark of Vizrt NDI AB" and a link to ndi.video (NDI's terms), also on the Desktop app page.

**DeckLink SDI out** (1.12.0, macOS, `electron/decklink.js`, `native/decklink`): in Settings → Screens, each output can go to a Blackmagic DeckLink port instead of a display ("DeckLink Duo (3) — SDI out"). The output is drawn in an offscreen window at the port's size (1920×1080, or 1280×720 for 720p) and each changed frame goes to the card (BGRA → 8-bit YUV Rec. 709, `DisplayVideoFrameSync`, two frames in turn); the card repeats the last frame. Video format per output (key `mode`, default 1080i 59.94; also 1080i 50, 1080p 29.97/30/25/59.94/50/60, 720p 59.94/50), which must match the switcher. A port is used by one output at a time; a port another app uses (ProPresenter) reports "Another app is using this DeckLink port". Status shows "Sending to … · format · n pictures a second", or the reason it couldn't start; "Show test colours" sends bars for 8 seconds. Saved in `decklink.json` in the app's data folder. Needs Blackmagic Desktop Video (comes with the card). `VOICE_VERSES_DECKLINK_MOCK=1` gives a pretend two-port card for tests.

## 6. Looks (templates), the designer, colour teams, themes

- **Template** (`src/lib/templates.ts`):
  - **background:** colour, gradient, **moving** (made by the app), image or video, with dim and blur.
    - Moving backgrounds (`src/lib/backgrounds.ts`, drawn by `components/MotionBackground.tsx`): 17 styles: aurora, colour flow, lights (bokeh), light rays, waves, stars, glow, horizon (dawn), paper, cross of light, clouds, snow, fireflies, ripples, sunburst, light streaks and sheen. Each has two colours (team colours by default) over the background colour, and a speed from 0 (still) to 2.
    - 40 ready-made **samples** in their own colours (`BACKGROUND_SAMPLES`), grouped Worship, Scripture and prayer, Seasons, Celebration and Calm. Samples don't follow the colour team.
    - **Speed guard** (`src/lib/motionQuality.ts`, Settings → Screens → "Moving backgrounds on this computer"): Automatic (default), Always move, Keep still. In Automatic, the first time a window shows a moving background at least 960 px wide, it counts frames for 3 s after a 1.5 s warm-up; under 40 a second, this computer is marked slow and every background stands still, with a "Try moving again" button. Hidden or paused windows abandon the measurement.
    - Galleries animate only the tile pointed at or chosen.
    - They are gradients moved only with CSS `transform` and `opacity` (keyframes `vv-*` in `index.css`), timed from the wall clock so every screen and preview is at the same point.
    - Where a stage is shown under 240 px wide on screen (thumbnails), they stand still.
  - **transition:** how slides in this look arrive (see Transitions below). Default: dissolve, 0.5 s.
  - **area:** the text box in %.
  - **panel:** a box behind the text, with colour, opacity and radius.
  - **text:** font, size, weight, italic, letter spacing, colour, alignment, vertical alignment, line height, uppercase, shadow, outline, and a highlight colour.
  - **label:** reference or title; above or below; size and colour; whether to include the version.
  - **logo:** corner position and size.
  - **layers:** text, shape or image, each positioned in %, with opacity, rotation, and above or below the text.
- **Built-in looks:** scripture full screen (glow), scripture lower part, songs centred (aurora), announcements (colour flow), countdown (lights), stream lower third (green), "Lower third – colour bar", "Lower third – light card". The four projector looks are on moving backgrounds in the team colours (1.5.0), so the app looks rich from the first launch. Plain black versions are starter looks.
- **Transitions** (`src/lib/transitions.ts`, `components/Transition.tsx`):
  - Kinds: dissolve, through black, lift, zoom, push and cut, each with a length from 0.2 to 3 s.
  - A look has one; a slide in a service can choose its own (Slide settings). The incoming slide's transition is used.
  - Layers: the background, the look's own shapes and logo, and the words each change separately. When only the words change, the background and shapes carry on untouched (no flicker, a video keeps playing). Through black is the exception: it takes the whole screen down to black and up again.
  - A leaving background stays fully visible under the new one until covered, so a dissolve never dips darker. Through black fades out, then in.
  - Changing between a look, a full-screen video, a picture and a countdown also plays the transition (`OutputContent`).
  - Nothing animates when a screen first opens. A timer removes the old slide even if the window was hidden and the animation never ran.
- **Backgrounds gallery** (Looks → Backgrounds, and "All backgrounds and samples" in the designer): every style in the team colours and every sample; one click puts it behind scripture, songs, announcements and countdowns on the projector (it changes the looks those use), or behind the look being designed.
- **Assignments:** one look per output and content kind (`scripture`, `lyrics`, `announcement`, `countdown`). A slide can choose its own look.
- **Rich text in bodies:** `**bold**`, `*italic*`, `__underline__`, `==highlight==`, `[#hex]coloured[/]` (`src/lib/richText.tsx`).
- **Rendering:**
  - `TemplateRenderer` draws on the stage (`ScaledStage` provides the size).
  - `FitText` shrinks text to fit by binary search. Measure with `offsetHeight`, not `scrollHeight`.
  - Positions are in %, and sizes are px at a height of 1080.
- **Designer** (`components/designer/SlideDesigner.tsx`, on the Templates page and on any slide):
  - Drag and resize with snapping guides, an inspector for every property, undo and redo.
  - Previews in 16:9 or the projector's wide shape.
  - `DesignSlideDialog` applies a design to this slide, the whole item, or every slide of that kind.
- **Colour teams** (`src/lib/colorTeams.ts`):
  - A team has 5 colours: main, second, highlight, background and text.
  - Built-in teams: Gold, Advent purple (December), Easter white & gold (April), Pentecost red, Ocean blue, Harvest (November).
  - Look colours can be `team:<key>`, so changing the team recolours every look.
  - The app's accent follows the team (`applyTeamAccent` sets `--primary`, `--accent` and `--ring`).
  - "Change with the month" picks the team for the current month.
- **Themes** (`src/lib/lookThemes.ts`): a saved set of assignments plus a team, applied in one click.

## 6b. Starter templates (`src/lib/starters.ts`)

Ready-made choices for everything that takes a design or a set-up. Each is added as the church's own copy, to change freely. They contain titles and layouts only, never copyrighted words.

- **Looks** (Templates page → Starter looks): 10 scripture, 9 songs, 6 announcements, 6 countdowns and 6 lower thirds, many on moving backgrounds, and a plain black version of each projector built-in. They are previewed with public-domain words; lower thirds are shown over a stand-in camera picture. "Add" copies one in; "Use on projector" or "Use on stream" also assigns it.
- **Colour teams:** "More colour teams" adds Christmas, Lent (March), Royal blue, Graphite, Spring (May), Youth and Thanksgiving.
- **Themes:** Living colour (the built-ins), Classic black, Night sky, Ocean, Modern, Editorial, Christmas, Easter, Pentecost and Youth night. "Use this theme" adds its looks and colour team, then applies them.
- **Orders of service** (Service Planner → Start from an order of service): Sunday, Midweek Bible Study, Prayer Meeting, Communion, Youth, Wedding and Thanksgiving (celebration of life). Each part has a typical length, stored as a switched-off timer so the live timeline works.
- **Stage layouts** (the confidence monitor's settings): Classic, Large words, Preacher, Singers and High contrast. Sizes (words now / Next / clock, px on a 1080-tall screen): Classic 96/56/56, Large words 120/56/48, Preacher 84/48/96, Singers 96/64/44, High contrast 104/56/60. Settings saved before 1.19.21 that match an old layout move to its new sizes (and the old Classic blue to gold); sizes a church chose keep, with Next raised to at least 44 px (`layout: 2` marks the new sizes).
- **The stage monitor** (1.19.21, approved mock-up `docs/design/stage-monitor.html`, `ConfidenceScreen.tsx`), drawn at 1920 × 1080 and scaled to the TV (`/confidence` scales by the window's height):
  - **NOW** (red, with its word) and what is on, named once: a song and its part ("Holy, Holy, Holy · Verse 1"), a verse and its part of the service ("Romans 8:28 · The reading", or "· Scripture"), anything else and its part. Then the stage countdowns (their message and time, gold by default; yellow and red as before) and the clock (no seconds). "Nothing on the screens" when nothing is.
  - **The words** as large as they fit (`FitText`, at most the layout's size, at least 28 px): lyrics and announcements in the UI face; scripture in the reading face with its verse number in the highlight colour; a picture shown whole; a video as its still. The preacher's notes under them, with a highlight-coloured rule.
  - **NEXT** (green, with its word) along the bottom on a faint band of the words' colour (8%), for 0–3 things (0 switches it off): named by its part ("Verse 2 · Holy, Holy, Holy", "Romans 8:29 · next verse", "Baptism class · Notices") with its first two lines, or the picture itself. After the last slide of a part, Next is the next part of the service (`SLIDE_UPDATE.data.nextPart`: its name and first three slides); a song there is named "Blessed Assurance · Verse 1". `SLIDE_UPDATE.data.part` carries the part's name.
- **Countdowns** (Countdown → Quick start): before the service, until the service starts, a sermon timer (stage only), a 5-minute speaker timer (stage only), offering and break.

## 7. Services, songs, media

- **Service Planner → Service Builder:**
  - Sections and items: scripture (single, range or chapter), songs (library, with arrangement chips and the CCLI line), announcements, pictures, videos (loop and sound options), countdowns (a length of time or to a time of day; projector full, corner or off; stage; stream).
  - Drag to reorder (dnd-kit).
  - **Duplicate for next Sunday** gives every item a fresh id.
- **Songs** (`src/lib/songs.ts`): sections are parsed (Verse 1, Chorus…), with an effective arrangement, credits and the CCLI licence number.
  - **SongSelect import** (`songSelectImport.ts`): `.txt` and `.usr` files, with the title, CCLI number, writers, and the copyright or "Public Domain".
  - Worship-song import from other formats (`worshipSongImport.ts`).
- **Media library:** pictures and videos are kept in IndexedDB (`files` store) and played via object URLs; thumbnails come from video stills.
- **Library folder** (optional, `src/lib/library/*`):
  - Each service or media item is a JSON file in a folder the church chooses, so any cloud drive (iCloud, Dropbox, OneDrive, Google Drive) syncs it.
  - Uses `updatedAt`, tombstones for deletions, and conflict copies.
  - Desktop watches the `services/` and `media/` subfolders; the browser uses the File System Access API.
- **AI slides** (`src/ai/slideGenerator.ts`, `AiSlidesDialog`): from a bulletin or sermon notes, makes announcement or sermon slides through a JSON schema, with scripture references resolved to real verses.

- **Every state in words** (1.19.23, approved mock-up `docs/design/cards-and-states.html`, `components/states.tsx`):
  - The live screen's library (Songs, Service), Media and Services each know whether their list is loading, read, or couldn't be read. Loading shows the shape of the list (`aria-busy`), never "empty". A failed read shows "Your songs didn't load" / "Your media didn't load" / "This day's services didn't load" with Try again (`ServiceStorage.getServices`/`getMedia` throw instead of returning an empty list, so nothing is saved over a list that couldn't be read).
  - Empty: the library's Songs says "No songs yet" with Add a song and From SongSelect (Media, with the SongSelect steps, `#/media-library?from=songselect`); Service says "No services yet" with Plan a service; a search with no match says so.
  - Media: a file that can't be added stays on the page as a banner (not a SongSelect song file; a video that isn't MP4, MOV or WEBM; not a picture, video or song; storage full), with Add another file and Close.
  - Settings → ProPresenter → Type the address yourself: an address or port that's wrong says what is wrong under it once the field is left or Connect is pressed (`lib/addressCheck.ts`), and Connect waits until it is right.
  - Services → Coming up: long names get two lines and the whole name when pointed at.

### Service templates (1.18.3, `lib/serviceTemplates.ts`, `components/service-templates/TemplateDialog.tsx`)

- A template is a service with `isTemplate`, `templateName` and `type`. It is never listed as a service on a day (Plan services, Coming up, the calendar, the live screen).
- **Ready-made orders** (`STARTER_SERVICES`, `readyOrderFor`): one for each type of service, with a typical length per part. Each card has **Use for <day>** and **Make it a template**.
- **Service templates** in Plan services: the church's own, sorted by type, each with its type, its parts and length, the order as a bar, **Use for <day>**, **Edit** and **Delete** (Undo in the toast).
- **New template** asks for the type of service (the app's or any name), a name, and what it starts from:
  - the ready-made order for that type
  - a service or template the church has ("Keep its songs, verses and slides", off by default)
  - nothing
  
  It then opens in the editor.
- **Save as a template** in the editor uses the same dialog for the service open: its type is suggested, and its slides are kept.
- In the editor, a template shows "Template for <type>", edits its name, and has no date.
- Everything copied gets new ids (`duplicateService`), so a template, the services made from it and the original never share a part or slide. A service made from a template keeps its type.

## 8. The operator's live screen (1.4.0, design 4, `components/LiveWorkspace.tsx`)

- **Top bar:**
  - The service name and date, which opens a menu of the other pages.
  - `StatusCapsule`: Start/Stop listening, a level meter, what the app is following, Mute, ♪ Song, and Auto / Ask first.
  - Search (⌘K), Countdown, Settings, and a clock with "ends hh:mm" or "n min over".
- **Timeline** (`live/ServiceTimeline.tsx`):
  - The service chosen this session; otherwise, of today's services, the one under way (started, or starting within 30 minutes); otherwise the one opened last. Each item is as wide as its minutes.
  - **Several services today** (1.9.0, `live/ServicePicker.tsx`): they sit side by side before the timeline (time and name); one click switches, loading the first part into Next without putting anything on screen.
  - **Move on by time** (1.9.0, key `voice-verses-auto-advance`): a switch after the timeline. The part on screen is timed from when its first slide went live and shows "m:ss left" on its tile. When the time is up, **moving on safely** (1.19.22, D40, approved mock-up `docs/design/moving-on-safely.html`): the screens go to the logo (or clear, with no logo set), the next part loads into the strip and Next (never on screen), its tile says "waiting for you", and a card above Take asks "Has Prayer started?" with why ("Moving on · Notices had 4 minutes"), **Not yet** (what was on goes back on the screens; the part still waits in Next) and **Show it** (= Take, Space). Taking anything ends the question. While a part is waited for (asked, or after Not yet), spirit hearing it begin asks again with what it heard ("Heard “let us pray”"), or, when that cue is at Hands-free, shows it with Undo (back to the logo and the question). spirit's Hands-free "countdown into the next part" asks the same way instead of going live after 3 seconds. Parts named sermon/word/message/preach/teach, a verse on screen, and a song being captured never move on by themselves ("time up"). The length is the item's timer, or a typical length for its kind.
  - Each item is tinted by kind; the current one is solid with its progress.
  - It scrolls sideways; click an item to load it.
- **Now pane** (`live/NowPane.tsx`), the same pattern for scripture and songs:
  - A title and status, with the **translation switch** (1.9.0, `live/VersionSwitcher.tsx`, "KJV ▾") beside a chapter or verse: KJV, ASV, WEB, plus ESV/NLT with a key and the chosen API.Bible translations. Changing it refetches the chapter, Next and the verse on screen, and re-sends it. Step chips (verses or song sections) show only when nothing is loaded into the strip.
  - **The slides strip** (1.9.0, `live/SlideStrip.tsx`) along the bottom: every slide of what is loaded, as 184px pictures drawn by `OutputContent` (verses of a chapter as text cards), each with its label (V1.2, C, 16) and first words. Live is framed red ("Live · V2"), Next green, done slides faded. Click = pick (per the switch above Live); double-click = show now; the pencil = Quick edit (always shown on the Live slide from 1.19.17, on the others when pointed at). It scrolls to keep Live in view. "See all slides" makes it a grid filling the middle; "Show the words large" goes back. A part with its own countdown shows "Countdown 5:00 · starts with the first slide" (then "running").
  - The verse being read, large in Newsreader, with the word being read underlined at the reader's pace (`usePacedWord`).
  - What comes next, faded underneath.
  - "Heard" (the last words recognised).
- **Suggestion bar** (`live/SuggestionBar.tsx`): the surest suggestion of the last 20 seconds (else the newest), with a ring showing how much of the verse's wording was heard (not the chance it is right), its strength in words (1.11.1: Strong match ≥ 0.9, Likely ≥ 0.6, Possible ≥ 0.35, Faint match) and why (`DetectionInfo.why`: how much was quoted, the story's words as said, the chapter named, today's plan, a book mentioned, the AI's answer), Show now, Use (puts it in Next) and dismiss. Clicking it or "All n" (1.11.0) opens every suggestion of the last 3 minutes (at most 12), newest first, each with its ring, how long ago, Show now, Use and dismiss, and "Clear them all".
- **Screens column** (`live/ScreensColumn.tsx`):
  - **When I pick a slide: Goes live | Waits in Next** (1.9.0, `lib/clickMode.ts`, key `voice-verses-click-mode`, default Waits in Next). It applies to the strip, step chips, Library verses and songs, parts of the service, ⌘K picks and moving on by time. Verses found by listening keep following Auto / Ask first.
  - Live (red frame), with Edit (Quick edit, for a slide), Logo and Clear.
  - **One screen | Every screen** (1.19.12, approved mock-up `docs/design/all-screens.html`, `lib/liveView.ts`, keys `voice-verses-live-view` and `voice-verses-live-view-big`, default One screen): a switch beside Live (icons on a laptop, words from 1900px wide, with the number of outputs that are on).
    - Every screen: each output (projector, stream lower third, stage monitor) live, each in its own shape, drawn by the real renderer. One is big, with its name and where it goes on it ("HDMI-SDI", "SDI", "NDI", "Browser"); the others are small with that underneath; click a small one to make it big. The lower third is drawn over a stand-in for the camera, as it is see-through.
    - An output that is on no screen shows "Not on any screen yet" and **Choose where it goes** (Settings → Screens). Where each goes is checked every 5 seconds and on any settings change (`hooks/use-output-routes.ts`).
    - On a laptop the small ones sit under the big one; from 1900px wide they stack beside it like a switcher's multiview, and the column widens (up to 1240px). Take stays under the screens; Next sits beside its words ("Take puts it on every screen") so everything fits the window (`.wall-fit`).
  - **Take** (Space): a raised graphite button whose arrow turns green when Next is ready.
  - Next (green frame), with Edit. If Next is the first slide of a part with its own countdown, the picture shows that countdown, as the room will see it.
  - The stream and stage screens, as chips (below 1900px) or live pictures (1900px and up).
  - Monitors keep the projector's shape and fit the window's height (`.monitor-fit`).
- **Quick edit** (1.9.0, `live/QuickEdit.tsx`): title, section name, words (lyrics, announcement, picture caption) and look, beside a picture of how the room will see it. Saved to the slide's service in IndexedDB (or for this time only for a library song), in the strip and Next, and re-sent to the screens if live. Scripture keeps the Bible's words; only its look changes.
- **Part countdowns** (1.9.0): when a slide of a part whose `countdown.enabled` (and `autoStartCountdown` is not false) goes live, its countdown starts (`countdownFromConfig`); it is stopped when a slide of another part goes live. Only the countdown this screen started is stopped.
- **Library:** a column at 1900px and wider; otherwise a drawer from the left. Bible tab has the translation switch. Service tab (1.9.0) groups services under Today, Coming up, Earlier and Samples (date tile, time, number of parts, a green dot on the one on the timeline); inside, sections carry their timeline colour and each part its slides and minutes, the loaded one marked. The palette (`live/CommandPalette.tsx`, ⌘K or Ctrl+K) finds references, service items, songs and actions.
- **Layout by window width:** under 1000px, one column; 1000–1900px, Now and Screens; 1900px and up, Library, Now and Screens.
- **Keys:** Space or Enter = Take (or the next item); ←/→ = previous/next; Esc = clear the words; ⌘K = search.
- **Colours:** warm graphite tokens in `index.css`; `--live` and `--next` for meaning. The live look's colours softly light the window.

## 8b. Samples, welcome and demo (1.7.0)

- **Samples** (`src/lib/samples/`): the first time the operator window opens (`seedSamplesOnce`, key `voice-verses-samples`), three services are added: "Sample: Sunday Celebration" (today, 10:00), "Sample: Christmas Carols by Candlelight" (20 December, using the night-sky and rising-lights looks) and "Sample: Midweek Bible Study" (next Wednesday). Nine public-domain hymns and carols are added too (tag `sample`, category Samples). Scripture comes from the bundled KJV.
  - Services carry `sample: true`. The live screen and the Library only fall back to samples when the church has none of its own; a church song with the same title replaces the sample song in matching.
  - Services → "Remove samples" / "Add samples". Removed samples are never added back by themselves.
- **Welcome view** (`components/live/WelcomePane.tsx`): shown in the middle of the live screen while nothing is loaded or live. It has a greeting, "<service> is ready.", Start listening, "Watch a 1-minute demo", find (⌘K), a picture card for each part of today's service (click to load) and quick verses. The first slide of the service waits in Next from the start.
- **Demo** (`src/lib/demoScript.ts`): scripted words fed through the real detector, with Auto send for its length (restored after). It shows:
  - John 3:16 called, read and followed to 3:17;
  - "And Paul says the same thing in Romans" → Romans 5:8 in Next;
  - the quote offered with its percentage and taken by the operator;
  - Blessed Assurance followed, with "Verse two!" and "Back to the chorus";
  - new lines offered as a new song.
  A bar shows each step with Stop the demo. Starting to listen stops it.
  - The demo's detector has every feature it shows switched on (read along, quotes, Predictive Next, song recognition, worship cues, Singing something new), for the demo only; the church's Settings → Features are not changed. If any of those are off for the church, the demo ends by naming them and pointing at Settings (1.19.10).
- The overrun ("N min over") shows only on the service's day, for the church's own services, and up to 90 minutes.

## 8c. Countdowns, alerts and screens (1.8.0)

**Countdowns** (`src/lib/countdown.ts`):
- Several can run at once. Each has its screens (projector full/corner/off, stage monitor, stream), `warnSeconds` and `flash`. Starting one takes only its screens from those already running, so each screen can count to something of its own. Section timers from Presenter work the same way.
- Tones: normal; yellow (`#facc15`) from `warnSeconds` left; red (`#ef4444`) at zero. With `flash`, the time blinks (`.vv-blink`, 1 s) while yellow or red.
  - Projector: the full-screen numbers change colour, and the corner timer's box turns amber or red.
  - Stage monitor: every stage countdown is listed with its message (when there are several), and when over shows a red box with how far over it is.
- The sync message `COUNTDOWN` carries `countdowns` (and `countdown`, the first, for older screens). `voice-verses-countdown` holds the list.
- The panel lists what is running (time in its tone, +1 min, −1 min, Stop, Stop them all) above the form: quick starts, length or until, message, Show it on (All screens, Projector, Stage monitor, Stream, plus full screen or corner), Turn yellow with (30 s, 1, 2, 5 min) and Blink.

**Alerts** (`src/lib/alerts.ts`):

- An alert is a short message over whatever is on screen, without changing it: `{ text, projector, stream, stage, position: bottom|top, urgent, flash, until? }`.
- Several can be up at once. A new alert takes only the screens chosen for it; alerts already up keep their other screens and are dropped when they have none left. Each screen shows its newest.
- Alerts are sent like countdowns: sync message `ALERT` with `alerts` (and `alert`, the first, for older screens), kept in `voice-verses-alert` (a list) so reopened windows show them, and included in the network snapshot.
- **Projector and stream** (`components/AlertBanner.tsx`): a dark rounded bar 5% from the bottom (or top), 54 px bold Figtree, with the team colour along its left edge and a glowing dot. Urgent alerts are amber. It is drawn on the stage canvas over everything, the logo included, and on the operator's Live monitor and stream preview.
- **Stage monitor:** a full-width bar across the top (blue, or amber when urgent) at 90% of the verse size.
- **Operator** (`components/AlertControl.tsx`): an "Alert" button beside Countdown on the live screen, every page and Presenter. It turns amber ("Alert on") with a × to clear while one is up.
  - Presets for the room: nursery, children's church, car lights, move a car, seats at the front. Presets for the stage only: five minutes, please wrap up, a little louder, microphone off.
  - The number or number plate is typed in; any message can be written instead.
  - Options: which screens, where, normal or amber, and hide after 15 s, 30 s, 1 min, 2 min or until cleared. A preview shows the projector.

## 8d. Features, booth check and warnings (1.13.0)

- **Settings → Features** (`lib/features.ts`, `components/FeatureSettings.tsx`, key `voice-verses-features`): a switch for each smart feature, grouped:
  - Scripture: follow the reading, a chapter alone waits for its verse, verses quoted without a reference, stories told in the preacher's own words, "help me find it", Predictive Next.
  - Worship: recognise songs from the library, worship leader's cues, singing something new.
  - The service: a part's own countdown starts with it; moment autopilot and sermon points on cue (1.16.0, off unless switched on, also in Recommended).
- **Moment autopilot** (1.16.0, `speech/momentCues.ts` `findMoment`, `partForMoment`): on each finished sentence (and, from 1.19.25, in the words still being spoken once two more words follow the phrase, in two partials in a row, because the finished sentence can mishear a cue the partials had right), narrow phrases name a moment: prayer ("let us pray", "bow your heads", "every head bowed"), giving ("tithes and offerings", "receive the offering", "as the ushers come forward"), welcome ("turn to your neighbour", "first-time guests"), notices ("a few announcements"), worship ("stand and worship"), the word ("open your Bibles", "today's message"), response ("every eye closed", "altar call", "come to the altar"), communion ("the Lord's table"), close ("the benediction", "the grace of our Lord", "go in peace", "as we close this service"). The part of that kind (by section and part name, as the timeline colours them) up to 6 parts ahead, or 2 behind, is loaded into Next with its slides in the strip: never on screen by itself. Next says "Prayer: (its first slide) · ready because the preacher said “let us pray” · Take to show it"; a toast offers Undo. The same kind is not passed on again for 2 minutes, nor any moment within 8 s of the last. Ordinary sermon words ("how they ought to pray", "the offering of Isaac", "before we go any further") don't count.
- **Sermon points on cue** (1.16.0, `findSermonPoint`): "point number two …", "my third point is …", "Number three: …" at the start of a sentence, "write this down …". The words after the cue (or the next finished sentence, within 15 s) become the point, tidied (capital, full stop, at most 24 words). The service's own point slide is used when it has one (an announcement slide titled "Point 2", or starting "2."); otherwise an announcement slide "Point 2" with the words is made, in the church's announcement look. It waits in Next with "· ready because the preacher said point 2"; Undo in the toast. Not while singing; a reference said in the same sentence wins (the verse shows, no point). Checking a sentence takes about 4 µs.
  - Safety: booth check, warnings during the service.
  - Presets (cards with a bar of which features are on): Essentials (follow the reading, chapter waits, part countdowns, booth check, warnings), Recommended (a new install; Predictive Next, Singing something new and the coming features stay off, 1.14.0), Everything. "Your own choice" when the switches match no preset. A feature added later starts as Recommended says. A reference said outright always works.
  - The listening engine gets plain flags (`VerseDetectionController.setFeatures`, `DetectionFeatures`); it never reads storage. Changes apply at once, in every window (`voice-verses-features-changed` and `storage` events).
- **Booth check** (`lib/boothCheck.ts`, `components/live/BoothCheck.tsx`, and as a page in Settings, `settings/BoothCheckPage.tsx`: a ring with n/total ready, the checks grouped Sound, Screens, Connections and today): a light on the live top bar, "Ready" (grey tick) or "n to check" (amber; never red or green, which mean On Air and Next). Checks again every minute, on opening, on a settings change and when the internet comes or goes. Its list:
  - Microphone: access allowed; an input connected; the chosen input present (else the default is used).
  - Speech recognition: the on-device models installed, or OpenAI's key and the internet.
  - Each output on a display (connected?) or DeckLink port (sending?); "Only this computer's own screen is connected" when none.
  - ProPresenter, when switched on: reachable, and the message ready.
  - Bible: an online translation while offline (verses come from a Bible on the computer).
  - Today's service: planned and loaded.
  - Each problem has a fix: **Show me the fix** when it is on a Settings page, else the computer's microphone settings or Plan a service.
- **Warnings during the service** (`Guardian`): every 5 seconds, screens, DeckLink ports and ProPresenter are checked again, and the microphone is watched while listening (no sound for 20 seconds, unless muted). A problem shows as an amber warning below the top bar with **Show me the fix** and **Not now**. Not now hides it; it comes back only if it clears and happens again.
- **Show me the fix** (1.19.11, `lib/fixGuide.ts`, approved mock-up `docs/design/training/`, screen 6), from a warning, the booth check light or the Booth check page:
  - Settings opens on the right page, scrolls to the one control (`BoothFixInfo.target`: the projector's card, the DeckLink or NDI port, `#mic-device`, the speech engine, the ProPresenter way, the Bible), waits for the scroll, then lights it with the guide's spotlight and pointer and shows one line (`say`; never said aloud, as a service may be on, 1.19.13): e.g. "The projector's screen isn't connected. Check its cable, or choose another screen for it here." "Listening carries on. Esc goes back."
  - **Do it for me** where Voice Verses can (`doIt: 'findSound'`, the microphone): listens to every input for 1.5 s (`findSound`), saves the loudest (input, and channel on a desk feed), and listening restarts on it (`SPEECH_INPUT_CHANGED`). If none has sound: "No input has the preacher's sound right now. Check the desk channel and the cable, then choose it here."
  - The check runs again every 1.5 s (the booth check item, or for "no sound" a sound in the last 3 s). When it passes: "✓ The projector is showing again." (`solved`), then back to the live screen 2 seconds later.
  - Esc (closing Settings) ends it at any time. Going to another Settings page ends it quietly and stays there. It gives up after 5 minutes.

## 8e. spirit (1.17.0, `lib/spirit.ts`, D29)

The autopilot that learns how a church runs its service. Approved mock-up: `docs/design/spirit.html`.
- **Cues.** A cue is a phrase (whole words, at least two) that gets something ready: a part of the service by name, any part of a kind of moment (prayer, giving, welcome, notices, worship, the word, response, communion, close), or a sermon point (the words after it become the point). The built-in phrases of 1.16.0 come as cues (`builtin:<moment>:<phrase>`, `builtin:point:*`); the church teaches its own (`taught`), or accepts what spirit noticed (`noticed`). Taught cues are checked before built-in ones. A cue for a part goes by the part's name, so a duplicated service keeps it.
- **Trust ladder, per cue:** Learning (spirit only notes whether it would have been right: the part the operator picks within 90 s), Ready in Next (default: into Next, the operator Takes), Hands-free (goes live by itself, only while spirit is set to Hands-free, after a 3-second countdown toast with Stop; Stop keeps it in Next). Hands-free can be chosen only after **10 right in a row** (`HANDS_FREE_AFTER`). Each cue keeps its last 10 outcomes and its streak.
- **Outcomes.** Taking what spirit got ready, as it was, counts right. "Not this" beside Next asks what was wrong: *Wrong part* (and the part the operator then picks is noted), *Not now* (while singing, the cue no longer counts during songs), *Never for these words* (a built-in cue is switched off; a taught one is removed). Any correction resets the streak and sends a Hands-free cue back to Ready in Next. Next's label says why it holds what it does: "Offering: (first slide) · spirit heard “as the ushers make their way” · Take to show it".
- **Learning by watching.** Each finished sentence without a reference is kept for 7 days (`heard`, to pick a cue from). When the operator goes to a part themselves, the last 3 sentences said within 15 s are kept (`observe`, last 300). Words of 3–6 (not just filler) said before going to the same part on 2 or more occasions, and never before another part, become a suggestion ("spirit noticed", up to 6, overlapping ones joined); "Make it a cue" or "Not a cue" (remembered).
- **How much spirit does** (Settings → spirit): Off (verses said outright still go up), Ready in Next (default), Hands-free. The page shows the last service (times spirit got something ready, taken as they were, corrected, and a bar of the service from start to end: spirit right, the operator chose, corrected) and what spirit knows: verses said outright (always hands-free, rule 1), following the reading and the singers (the Features switches), moments and sermon points (Off / Learning / Ready in Next for all their cues; Hands-free per cue), and the order of service (coming in 1.20.0).
- **Settings → Cues:** the sentence "When the preacher says [words] get [a part of this service / any … part / a sermon point] ready." and Teach spirit; "what was said lately" to pick the words from; the spirit noticed cards; the cues grouped by part, moment and sermon points, each with its record (10 dots), its trust and remove (or switch off/on for built-in ones). Built-in phrases nobody has changed are folded away. The sidebar shows "n new" when spirit has noticed something.
- **Saved** in `voice-verses-spirit` (every window; events kept 120 days, at most 3000) and, with a library folder, in `spirit/learned.json` (`lib/spiritSync.ts`): pulled on start and when the file changes, pushed 5 s after a change. Merging keeps the newest change of each cue and the union of the rest; content is compared without times so computers don't keep rewriting each other.

### spirit for the whole service (1.18.0)

- **Types of service** (`lib/serviceTypes.ts`): `Service.type` (Plan services → Type of service, any name; ready ones: Sunday service, Communion Sunday, Thanksgiving Sunday, Midweek service, Bible study, Friday Night Prayers, Prayer and Fasting, Youth Day, Children's service, Special event, Conference, Christmas, New Year, Easter, Wedding, Funeral, Dedication). Without one, the name decides ("Crossover" → New Year, "Sunday" → Sunday service), then the day. Every spirit event, observation and timing carries the service and its type. A cue can be for every type or only one ("…ready in [every service ▾]"); the listening engine only hears the cues for the type loaded.
- **Moves** (`MOVES`, `recordMove`, `setMoveLevel`, `moveTrust`): each kind of move has its own trust (Learning → Ready in Next → Hands-free after 10 right in a row), in `moves`. Working in 1.18.0:
  - *The countdown into the next part*: when a part's own countdown reaches zero (made longer: waits), the next part with slides is got ready. It may become Hands-free.
  - *The next song*: when the last slide of a song part goes on screen and the next part is a song, it waits in Next. Hands-free comes in 1.20.0, when spirit can tell the singing has finished.
  - Coming in 1.20.0 and shown as "Coming soon": get the service ready, the end of the service, move on when a part's time is up, clear after a reading, the logo between parts.
- What spirit gets ready waits in Next without changing the slides in the middle; when it is taken, its part comes into the middle. "Not this" works for moves as for cues; "Never" sends a move back to Learning.
- **"What spirit will do next"** (`live/SpiritStrip.tsx`), under the order of service when spirit is not Off: "spirit · <type>", up to three things it is waiting for (the part after a running countdown, the next song, the next parts' cues with their phrases, a point slide in the sermon) with how far each goes, "spirit today: n of m", and **Pause** (also the P key): nothing is got ready or goes live by itself until Resume; the saved level is unchanged; verses said outright still go up.
- **Light while listening** (1.18.2): sentences heard are kept and saved together every 20 s, when the operator moves on, and when listening stops (`hearSoon`, `flushHeard`). The strip is worked out only when something it shows changes. The microphone meter updates about 15 times a second. spirit's orb is still on the live screen.
- **Timings**: when a part ends, how long it ran is kept per type of service (`recordTiming`, last 500; parts of 1–180 minutes). `usualMinutes` gives the middle of the last runs (for 1.20.0).
- **How it went** (`settings/SpiritSummary.tsx`, `serviceSummary`): when listening stops and spirit took part in this service; also in Settings → How spirit runs for the last service. spirit's moves taken as they were out of every move (spirit's, corrected and the operator's own), a bar of the service from start to end, each correction with **Just this once** (`forgive`: the cue or move goes back exactly as it was, a removed taught cue comes back, and the correction stops counting), and what has earned Hands-free with **Make it Hands-free**.
- Shared through the library folder like the rest: moves by newest change, timings together, a correction forgiven on one computer stays forgiven.

## 8f. Set up your booth and practice (1.19.0, D31)

- **Set up your booth** (`components/booth-setup/BoothSetup.tsx`, `lib/boothSetup.ts`; approved mock-up `docs/design/training/SetUp.dc.html`): a sheet over the live screen, "Welcome. Here is what Voice Verses found." Four cards, each confirmed or changed, the first unconfirmed one ringed in the team colour ("Check this one"):
  1. **The preacher's microphone**: every input except video cards is listened to for 1.5 s (`findSound`); the loudest channel above 0.15 wins (on a desk feed with more than 2 channels, that channel alone). A live meter, the other inputs heard, Looks right (saves input, name and channel), Listen again, Change (the Listening settings inline, then Use this).
  2. **Screens**: a tile per output (Projector, Stream lower third, Stage) with the number Identify screens shows, or SDI/NDI. A new booth with nothing assigned and a second display: the projector is suggested on it, and Looks right puts it there. Identify screens; Change opens Settings → Screens.
  3. **ProPresenter**: looked for on this computer and the network. "Yes, that's it" only remembers where it is (host and port); sending stays as it was, chosen in Settings → ProPresenter. "We don't use ProPresenter" (`voice-verses-no-propresenter`). Look again when none answered.
  4. **Your services**: the types the church holds (the first six, + more), saved in `voice-verses-church-types`; Services lists those ready-made orders first.
  5. **Try it**: when all four are confirmed, Try the demo plays the one-minute demo in practice.
- **When it opens**: by itself only on a new computer (nothing at all saved before the app first draws, `noteFirstRun` in `main.tsx`), until finished or "Finish later". Never for a church already using Voice Verses. Any time from Settings → Booth check → Set up your booth.
- **Practice** (`lib/practice.ts`): the live screen works as usual, but only this window sees it (D31). A violet striped band along the bottom, "Practice: nothing goes to the projector, stream, stage or ProPresenter", with End practice; Live is titled "Live in practice". The ordinary Watch a 1-minute demo on the welcome screen still uses the real screens, as before.

## 8g. Training and the guide (1.19.1)

- **Training** (`pages/Training.tsx`, route `/training`, a tab in every page's bar, a button on the live screen's welcome and in its menu; approved mock-up `docs/design/training/Main.dc.html`): lessons by who they are for (Everyone, Setting up, Before Sunday), each New or ✓ Done on this computer, with Show me and Let me try; Carry on for a lesson left part-way; lessons still to come shown as Coming soon. Kept in `voice-verses-training`.
- **Lessons** (`lib/lessons.ts`): *Your first Sunday* (Live, Next, Search, type John 3:16, Return, Take, Clear, Start listening), *Watch the demo* (the narrated demo in practice), *When something goes wrong* (the booth check light and its list), *Set up your booth* (opens it), and from 1.19.14 *Screens and outputs* (Settings → Screens: the room, Identify screens, each output and where it goes, the ways to connect, Every screen on the live screen), *Plan a service from a template* (Services: the calendar, the ready-made orders, Make it a template, Use for the day, the day's plans, New template) and *Teach spirit a cue* (Settings → Cues: the sentence, typing the words, what to get ready, Teach spirit, then how trust grows and Not this), and from 1.19.17 *Songs and slides* (Media: Add files for a SongSelect song, Lyrics; the live screen: the Library's Songs tab, a song's slides along the bottom, Take for the first slide and again for the next, the pencil for Quick edit, its words and look, Open the full designer when the slide belongs to a service, Cancel, See all slides, then Looks). A step marked `tryOnly` changes something real (planning a service), so Show me only points at it and Let me try waits for the volunteer to do it. A lesson can tidy up after itself (`onStart`, `onEnd`): Show me's example cue is taken out again, while a cue taught in Let me try is kept. A control further down the page is scrolled into view before it is lit. Each step names a control by `data-guide` (or another selector), says one line, and has a check of what the app really did (`done`), e.g. Live shows John 3:16.
- **For the preacher** (1.19.31): on a computer for Preparing and preaching, Training is in the page bar (My sermons, In the pulpit, Training, Settings) and shows only the group **For the preacher**: *Write a sermon* (New sermon, title, its day and service, a point, Add scripture, Psalm 46:1 with its words, verses that go with it, Add words to say, saved and sent as it changes; Show me's example "Practice sermon" is taken out again, Let me try keeps what the preacher wrote), *Preach from the pulpit* (a practice sermon `sermon-practice`, Hope that holds with Hebrews 6:19 and Romans 5:5, taken out again: the point, the words to say, Show, what the screens show, the next point, Take it off the screens, then what happens when the booth pauses devices or the computer isn't connected) and *Connect to the booth* (the chip opens Connect; the fingerprint, the code, typing the address; Esc closes it). In practice nothing is sent to the booth (`sendToBooth` refuses; sermons aren't sent by themselves) and Show in the pulpit changes only this computer's preview ("Practice: shown here only", no red), with or without a booth: **Practise** in the pulpit rehearses a sermon the same way. The practice band says "Practice: nothing goes to the booth or the screens". Checked by `tools/e2e/preacher-training.cjs`.
- **The guide** (`components/guide/GuideHost.tsx`, `lib/guide.ts`): over every page (not the output windows). A dim with a hole over the control and a ring in the team colour; a white pointer that glides there (0.75 s) and taps; a card beside it (never over the control: beside things on the right, above the search box) with Show me / Let me try, Step n of N, the line, Why?, ✓ what happened, Back, Pause, the voice switch and Leave (Esc).
  - *Show me*: the guide clicks, types a letter at a time and presses Return itself; the volunteer's clicks wait.
  - *Let me try*: the pointer beckons; a click elsewhere is stopped and named ("Nearly. That's Settings. The lit one is the one to click."); after two, Show me this step is offered.
  - Lessons run in practice (D31); ending practice ends the lesson.
- **The voice** (1.19.13, D37; owner 26 Nov 2026):
  - **Only in Training's lessons and the demo, and never during a service.** While listening to a real microphone the guide is silent (`setServiceOn`); Show me the fix is words only.
  - **"Hear the guide?" every time** a lesson or the demo starts, before anything is heard: "It speaks through this computer's sound. If this computer's sound goes to the room, choose Words only." **Words only** (Esc) or **Play the voice** (`askForVoice`, `setTrainingVoice`). The lesson waits for the answer.
  - **The recorded voice**: every sentence the guide says is recorded ahead in one natural voice (Kyutai Pocket TTS copying the CC0 voice "developer-1"; `tools/voice/`), checked word for word by Voice Verses' own speech recognition, and shipped as `public/voice/<id>.mp3` (24 kHz mono, 48 kbps; 42 sentences, about 0.6 MB) with `src/lib/voice-lines.json`. A line plays sentence by sentence with 0.32 s between (`lib/voiceLines.ts`: `sentencesOf`, `lineId` = FNV-1a of the sentence). Spoken lines use full stops and commas only (`spokenForm`: a colon or dash becomes a full stop or comma; the card keeps its punctuation).
  - A line with a sentence that has no recording uses the computer's own voice (`speechSynthesis`, e.g. Samantha or Microsoft Aria) and is named in the console (`[voice] no recording`). CI check 8b fails if any line of the lessons or the demo has no recording (`tools/voice/check-lines.ts`); a line made at run time lists its wordings (`sayings` on a step, `spoken` on a narration).
  - The speaker button on the card turns it off for the rest of the lesson (`voice-verses-guide-voice`). Without sound the card stays up as long as reading it takes.
- **The demo, narrated**: each demo caption has a target and a line (`lib/demoScript.ts`); the demo goes on when the line has been said. Both the welcome screen's Watch the demo (real screens) and Training's (practice).

## 8h. The user guide (1.19.2)

`docs/user-guide/README.md` and `index.html`: every feature step by step, each picture with numbered markers that match its numbered steps. `tools/guide/capture.cjs` drives the real desktop app (sample service, fake second screen and microphone, voice off) at 1440×900 and saves `docs/user-guide/img/*.jpg`; `tools/guide/build.py` writes both files from `tools/guide/content.py`. A marker that can't find its control is listed as MISSING.

## 8i. Modules and the event bus (1.19.4, D33)

- Every part of the app is a module with a manifest (`src/core/modules.ts`): live, outputs, listening, detection, bibles, services, library, spirit, propresenter. The registry (`src/core/registry.ts`) keeps them; each announces `module.registered` when the operator window starts.
- The event bus (`src/core/bus.ts`) carries CloudEvents 1.0 envelopes: `type` `org.voiceverses.<name>.v1`, `source` `voiceverses://app/<module>`. It keeps the last 200 events in the window and passes them to the app's other windows over the `voice-verses-bus` BroadcastChannel (marked `remote`).
- Events: `live.changed` (verse with reference, translation and text; slide with its words, song and section; logo; clear), `next.changed`, `countdown.changed`, `alert.changed`, `listening.started`, `listening.stopped`, `speech.heard` (finished sentences only), `verse.found` (went to the screens or Next), `suggestion.offered`, `service.updated`, `service.deleted`, `media.updated`, `media.deleted`, `bible.changed`, `module.registered`. Events carry plain values, never sound, pictures or keys.
- Practice: events are marked `practice`, stay in the window and reach only subscribers that ask for them.
- ProPresenter (`src/modules/proPresenter.ts`) follows `live.changed` from its own window: a verse is sent, a slide is sent (linked song words) or clears, the logo and Clear clear. The ProPresenter page's own buttons still call it directly.
- The operator window exposes `window.__voiceVersesBus` (`recent()`, `modules()`), read-only, for checks and support.

## 8j. Other apps and devices: the local API (1.19.5, D34)

- Settings → Other apps and devices (In the booth), desktop app only. Off by default. Turning it on serves the API at `http://<address>:<network port>/api/v1` (47100 unless changed in Screens) and announces `_voiceverses._tcp` with Bonjour (TXT `api=1`, `path=/api/v1`, `version`). The network screens keep their own switch; each part answers only while its switch is on.
- **Pair a device:** "See what's on the screens" (always) and "Control the screens" (switch, on by default), then Show a pairing code. The code has six digits, works once and for 5 minutes, five wrong codes use it up, and five wrong codes a minute from one address mean a minute's wait. The device receives a key `vv1_…` (32 random bytes); only its SHA-256 is saved. Scopes: `read`, `control`, `write` (write has no requests until the service package, step 2.3).
- **Paired:** each device with what it may do and when it was last used, its webhooks (stopped ones marked), Remove and Stop sending. Removing ends its key, streams and webhooks at once.
- **Requests:** `GET /api/v1` (open), `/openapi.json`, `/asyncapi.json` (open), `POST /pair` (open), `GET /me`, `/modules`, `/live`, `/services?date=`, `/events` (SSE or WebSocket, `?types=` patterns, `?key=` allowed here only), `POST /live/show|next|take|advance|back|clear|logo`, `GET|POST /webhooks`, `DELETE /webhooks/{id}`. Errors are `{ error: { code, message } }` with words a volunteer can read. CORS is open (keys, not cookies). Bodies up to 64 KB.
- **Commands** go to the operator's window and are answered by the module that owns them (`src/core/commands.ts`: `answer`, `ask`): the live screen answers `live.*` while it is open; `services.list` is answered from the saved services. Live commands are refused while practising. No answer within 6 s is a 504.
- **Events** are the bus's CloudEvents, passed on unchanged; practice events never leave the window. Webhooks: POSTed as `application/cloudevents+json`, signed `X-VoiceVerses-Signature: sha256=<HMAC-SHA256 hex>`, three tries (0, 2, 10 s) in order, stopped after 20 failed events in a row, 10 per device.
- Described for developers in `docs/api/README.md`, `electron/api-spec/openapi.json` and `asyncapi.json`.
- **Device control (1.19.29, D43; approved mock-up `docs/design/device-control.html`):**
  - **Secure connection:** while the API is on, a second server on the network port + 1 (47101) serves `/api` over https with this computer's own certificate (`electron/tlsCert.js`: P-256, self-signed, 20 years, made once and kept as `api-cert.pem`/`api-key.pem` in the app's data folder; written with Node's crypto, no packages). Pairing and every request with a key are refused over plain http (`403 use_https`, saying where the secure one is); `GET /api/v1` on either says `secure: { port, fingerprint }`. Bonjour announces the secure port with TXT `tls=1` and `fp`. Settings shows the address (`https://…:47101/api/v1`) and **This computer's fingerprint** (first 12 hex of SHA-256, `4F2A 91C3 7B0E`, `[data-api-fingerprint]`). Devices paired before (no `secure` flag) are stopped: "Paired before the secure connection. Pair it again to use it." The network screens stay on plain http.
  - **Which device did what:** each command carries the device (`by`); a device's Show, Take, Clear, Logo, Forward and Back put "Put on by <device> · just now" under Live (`[data-remote-by]`, `lib/remoteControl.ts`) until something else goes up. The API keeps what devices did (Paired, Show: John 3:16, Next, Take, Clear, Logo, Forward, Back, Sent in, Removed, Paused/Allowed again) for 7 days, at most 500, in `api-devices.json`; each device shows its last action ("last used 2 minutes ago (Take)"). Settings → **What devices did** lists the last 30.
  - **Pause:** the live screen's devices button ("1 device can control", `[data-devices-control]`, shown while the API runs and a device may control) opens **Let devices control the screens** (switch) and today's actions. Paused ("Devices paused", amber): `/live/*` answers `423 paused` "The booth has paused control from other devices. You can still see what’s on, and put something in Next.", except `/live/next` (1.19.30: putting something in Next doesn't change the screens); `GET /me` says `paused`; reading and sending in services still work; nothing is unpaired. Kept until allowed again (also across restarts).
  - **Keys that stop:** **A key stops working when it goes unused for** 1 month, 3 months (default), 6 months or Never; a stopped key answers `401 key_stopped` with why, and Settings marks the device "Stopped: not used for 3 months. Pair it again to use it."
- **Stream Deck (1.19.16):** a Bitfocus Companion module in `tools/companion-module/` (`@companion-module/base` 1.15, MIT as Companion requires; guide `docs/integrations/stream-deck.md`). Settings: the computer (127.0.0.1), port (47101, the secure one; 47100 from before is read as 47101), fingerprint (from Voice Verses; from 1.19.29 the module checks it before sending anything, then trusts only that certificate), pairing code (used once, then cleared), name ("Stream Deck"), key (saved after pairing). Actions take, clear, logo, advance, back, show and next (a verse, variables allowed). Feedbacks: on the screens (red), waits in Next (green). Variables `live`, `next`. Presets TAKE (with Next), CLEAR, LOGO, BACK, FORWARD, John 3:16, LIVE. It follows `live.*` and `next.*` over SSE, reconnecting after 1 s up to 30 s; a 401 shows "This button panel is no longer paired" (bad config). The release workflow attaches `voice-verses-companion.tgz`, versioned as the release. Checked by `tools/e2e/companion.cjs`.

## 8k. Service packages (1.19.6, D35)

- `src/lib/servicePackage.ts`: `parsePackage` (zod; `package` `1.x`; plain-words errors), `receivePackage(input, { app })`, `packageFromService(service)`. Format in `docs/api/service-package.md`; example `docs/api/examples/sunday-package.json`.
- Arrives by `POST /api/v1/packages` (scope `write`, up to 4 MB, answered in the operator's window as `services.receive`, 30 s) or **Services → Import** (any `.json` with `package` and `service`; a `.voiceverses.json` service file still imports as before). The operator sees "<name> arrived from <app>" (or "was updated"), with the first thing to check.
- Becomes a service: `name`, local `date`, `startTime` (`time`, else the previous one, else 10:00), `type` (else guessed), `from: { app, id, updatedAt, receivedAt }`, `notes`. Each `order` part is a section; its items, in this order: each song (lyric slides with credits and the CCLI licence), its scriptures and the expected ones (one item, a slide per verse, ranges up to 30, a chapter alone as its first verse), its slides of words, each announcement, its pictures; an empty part gets one empty item. The part's `minutes` are shared by its items; its `notes` go to the first item's stage notes. Expected scriptures without a part go to the sermon (name matching word/sermon/message/preach/teaching/bible), else to a part "Scriptures expected"; announcements in no part get a part "Announcements".
- Songs with words go into the song library unless the same CCLI number or title is there; a song named by title is found in the library. Unusable things (a song without words, a reference not in the Bible, a missing picture, a video or presentation) are listed in `warnings`.
- The same `id` from the same app updates that service (same id, new contents); otherwise a new service. Publishes `package.received`.
- Services page: a "From <app>" pill on services that came in a package.
- Settings → Other apps and devices: **Send in services** when pairing (scope `write`, off by default).

## 8k2. Planning Center (1.19.27, D42; approved mock-up `docs/design/planning-center.html`)

- **Where:** Settings → Other apps → **Planning Center** (`components/settings/PlanningCenterPage.tsx`); the Services page (`components/planning-center/PlanningCenterNotices.tsx`). Desktop app only (the web build says it needs the desktop app). Voice Verses only reads; it never changes anything in Planning Center. For churches: `docs/integrations/planning-center.md`.
- **Connect** (once): 1. **Open the page** (`api.planningcenteronline.com/oauth/applications`), 2. under Personal Access Tokens choose New, call it "Voice Verses", 3. paste the **Application ID** and **Secret**, **Connect**. The key is kept as `applicationId:secret` with Electron `safeStorage` (`electron/secrets.js` provider `planningcenter`) and sent as HTTP Basic only to `api.planningcenteronline.com` (requests are paths; the main process adds the host). A wrong key says so under the fields ("didn’t accept the Application ID and Secret") and nothing is kept. Connected: "Connected to <church> · As <person> · last checked …", **Check now**, **Disconnect** (forgets the key; the services that came in stay).
- **Which services come in:** each Planning Center service type with its next plan ("Next: Sunday 6 December, 09:00 and 11:00"), the Voice Verses type of service it comes in as (`SERVICE_TYPES`, guessed from its name), and on/off (all on at first).
- **When:** **By themselves** (default): the next 14 days' plans come in, checked when connected, 4 s after start and every 30 minutes while open, and on Check now. Changes come in by themselves until **an hour before** the service; from then until the end of that day they wait for **Bring them in** (`merge.ts` `changesWait`), with a message ("Planning Center changed <service · time>. The changes wait for you on the Services page." Look). **When I choose**: plans are listed on the Services page ("From Planning Center", each with **Bring in**) and changes always wait.
- **What comes in** (`lib/planningCenter/convert.ts`, one request per plan: `items?include=song,arrangement,item_notes,media,media.attachments`):
  - headers are the parts (sections); items under a header are its items; items before the first header (and every item when there are none) are parts of their own; pre-service and post-service items go in "Before the service" and "After the service";
  - songs: the arrangement's lyrics in its sequence (or the item's own sequence), matched to the lyrics' section names without minding case or a trailing "1"; credits (author, copyright, CCLI number) and the church's licence on the first slide; songs with words go into the song library (category "Planning Center") unless the same CCLI number or title is there; a song with no words uses the words chosen for it, else the library's song with the same CCLI number or title, else says "“<song>” has no words in Planning Center". **Song choices (1.19.28, approved mock-up `docs/design/song-choices.html`, `lib/planningCenter/songChoices.ts`):** with it, up to 3 songs the library has words for that may be it (a title with nearly the same words, ignoring brackets, punctuation and small words; or the same writers; score ≥ 0.6), SongSelect's first, each with its writers, CCLI number, number of sections and first line, and **Use these words**: its words go into every service from Planning Center that sings it, at once and offline (each item keeps `origin.song`: the song's id, title, sequence and credits), and the choice is remembered (`songWords`, by Planning Center song id) for later plans; the line then says "<song>: the words from SongSelect (“<library song>”). Every service that sings it uses them." with **Change** (forgets the choice, offers the songs again). **None of these?** **Add from SongSelect** (Media's SongSelect steps) or **Type its words** (Media → that song's words; saving puts them in every service that sings it);
  - items: a reference written in the title or description becomes scripture slides (a chapter alone is a mention, not a reading); the description and item notes ("<category>: <note>") are the stage notes; the length in whole minutes is the item's time;
  - media items: pictures (kept as data: URLs) and videos (media library `pco-video-<attachment>`) downloaded by the desktop app (`electron/planningCenter.js`: `POST …/attachments/<id>/open` gives a short-lived address; https, images and videos only, up to 300 MB); a file that fails is left out, listed, and tried again on the next check;
  - each service time (`plan_times` with `time_type` service) is its own service that day, id `pco-<plan>-<time>`, `from: { app: 'Planning Center', id: '<plan>:<time>', updatedAt, receivedAt, summary, attention }`; the plan's series and title go in the service notes. A service from Planning Center deleted here is remembered (`removed`) and doesn't come back by itself (When I choose still lists it).
- **Changes** (`merge.ts`): each item keeps `origin: { app, id, sig, made }` (`sig`: what came; `made`: how it looked here then). An item changed only there comes in (CHANGED, in words: "Hope that holds: 35 → 40 minutes", "its words came in", "new words or order", "“A” is now “B”", "new notes"); an item changed here stays, and if Planning Center changed it too it is listed ("You changed “X” here, so yours is kept…") with **Use Planning Center’s**; anything added here stays after the item it followed (a part after the part it followed), listed as KEPT when something else changed; an item removed there goes (REMOVED) unless changed here; a new time or day is listed first ("Starts at 09:30 (was 09:00)", "Now on …").
- **Services page:** each service from Planning Center shows "Came in from Planning Center <when>: 8 items, 3 songs, 1 reading, 3 pictures and videos" and what needs a look; changes that came in by themselves are a note with what changed (Show the service, OK); waiting changes say why they wait ("It is 45 minutes before the service…"), with Bring them in and Not now; a failed check says what went wrong, in words, with a way to Planning Center settings. `?service=<id>` shows that service's day.
- **Problems, in words:** a wrong key; an account that can't see Services plans; no internet; Planning Center busy (429: waits as long as it asks, at most 30 s, up to 3 times; 5xx); a plan or file not there any more.
- Publishes `planningcenter.checked` `{ added, updated, waiting, available, problem? }` and `package.received` for each new service. Checked by `tools/checks/planning-center.ts` (CI CHECK 16) and `tools/e2e/planning-center.cjs` (a stand-in Planning Center).

## 8k3. Sermon preparation and the pulpit (1.19.30, D44; approved mock-up `docs/design/sermon-preparation.html`)

- **One download, two roles** (`lib/role.ts`, `voice-verses-role`): **In the booth** (everything, as before) or **Preparing and preaching** (a preacher's laptop; the iPad app comes later). Chosen in Settings → **What this computer is for** (`components/settings/RolePage.tsx`), or on a new computer from Set up your booth's link **Preparing and preaching instead? Use this computer for sermons** (`[data-setup-pulpit]`). The preaching role's pages are **My sermons** (`/sermons`), **In the pulpit** (`/pulpit`, `/pulpit/:id`) and **Settings** (only What this computer is for, Bible, Desktop app); `/` goes to My sermons; the top bar shows the booth connection (`components/pulpit/BoothChip.tsx`) instead of Alert, Countdown and Logo; no sample services are added.
- **Connecting to the booth, once** (`electron/booth.js`, `components/pulpit/ConnectBooth.tsx`; desktop app only): the booths found with Bonjour (`_voiceverses._tcp`), each with its fingerprint (first 12 hex) to check against the booth's Settings → Other apps and devices; or **Type its address** (`192.168.1.20`, `:47101` or the address the booth shows) where the Wi-Fi keeps computers from finding each other: its certificate is read first, then it is asked over that certificate only whether it is Voice Verses ("Nothing answered at …", "… isn’t Voice Verses"). Then the six-digit code and this computer's name in the booth ("Pastor’s laptop"). The booth's pairing needs **Control the screens** and **Send in services**. Pairing checks the fingerprint again, then keeps `booth.json` in the app's data folder: name, address, fingerprint, certificate, the key locked with `safeStorage`, the device name. From then on every request pins that certificate (D43); when the address changes it finds the booth again by its fingerprint. It follows `live.*` and `next.*` over SSE, reconnecting with backoff. **Forget this booth** in Settings. The chip says Connected to the booth, Looking for the booth… or Not connected to a booth yet (opens Connect).
- **Sermons** (`lib/sermons/sermon.ts`; IndexedDB file `sermons`, a JSON array; nothing leaves the computer except to the paired booth): a title, a day, the booth's services that day it is for (one or more, chosen from `GET /services?date=`), and blocks in order: **Point** (a slide of its words), **Words to say** (for the preacher and the stage monitor only), **Scripture** (a reference; its verses shown as typed, in the Bible chosen here, or "This isn’t a reference the Bible here knows") and **Picture** (JPEG, PNG, GIF or WebP up to 6 MB). Blocks move up and down and are removed; **Remove** a sermon asks once. Saved half a second after each change ("✓ Saved on this computer").
- **My sermons** (`pages/Sermons.tsx`): a card per sermon (its day, title on up to two lines, its services, "2 scriptures · 3 points · 1 picture", and where it stands: "✓ Sent to the booth 2 minutes ago", "Goes to the booth when it is connected", "Choose its service to send it to the booth"), Write and In the pulpit; New sermon (for next Sunday); "Connect to your church’s booth" until paired. Loading, empty and problem states in words.
- **Writing** (`pages/SermonEditor.tsx`): the title, Day, For (the booth's services that day as choices; not connected: Connect), the points as an outline, the blocks, Add point / words to say / scripture / picture, and help beside it: **Verses** (the verses that go with the chosen scripture: OpenBible.info cross references, offline, up to 6, each with Add), **Slides** (what the booth gets) and **Ideas** (AI, later and optional, 1.21.0).
- **Sent to the booth** (`lib/sermons/send.ts`, `lib/sermons/toService.ts`): two seconds after it settles while connected, and when the booth is back; `sentSig` (a hash of what it sends) says whether the booth has the latest; never marked sent unless the booth said so. `POST /api/v1/sermons` (scope `write`, up to 16 MB) carries a *sermon package* `{ id, title, date, services: [ids], items: [point {text} | scripture {reference} | picture {name, dataUrl}, each with notes] }` (words go as the notes of the item before them; words before anything go with the first). The booth (`services.sermon` in `modules/localApi.ts`) checks it (zod: up to 200 items, 10 services, pictures as `data:image/…`), and for each service makes the items: a point an announcement slide, a scripture a slide per verse (up to 30; listening then expects them), a picture an image slide, the notes as stage notes; every slide id is `sermon-<sermon>-<item>-<n>`, every item `origin: { app: 'Sermon', id: '<sermon>:<item>' }`. Sent again, it replaces what it put there before, where it is now (else at the end of the sermon part: a part named like word/sermon/message/preach/teaching/bible; else a new part "The Word"), and nothing else. The booth sees "“<title>” arrived from <device>" once, and What devices did keeps "Sent in the sermon “…”". A service id the booth hasn't got: 404; a reference its Bible doesn't know is named back.
- **In the pulpit** (`pages/Pulpit.tsx`): the next sermon (today's or the next one, else the latest written; others in a list). A part at a time (each point starts one, what comes before is the opening; ← → and Page Up/Down), the point in 30px, the words to say in 22px, and a card per point slide, verse and picture with **Show** (48px). Show asks the booth `POST /live/show { slideId }` (the sermon's own slide, found in any service), and if the booth hasn't got it `{ text, title }` or `{ reference }`. While the booth has paused devices (`GET /me` says `paused`, or a 423) the button says **Ask the booth** and the tap goes to `POST /live/next`: "Your taps wait in Next for the booth". Beside it, **Live on the screens** (from `live.changed`): what is on, "<item>: put on from this computer · just now" or "waiting in Next for the booth", and **Take it off the screens** (`/live/clear`). Not connected: "Not connected to the booth right now" and Show is off; nothing pretends a tap arrived. The booth's live screen says "Put on by Pastor’s laptop".
- A scripture slide from a service now says which verse it is on the bus (`live.changed` `reference`, `text`, `verse`; `next.changed` `reference`), for the pulpit, ProPresenter and other apps.
- **A steady connection** (1.19.31): the booth's event stream sends a keep-alive every 10 s and the pulpit treats 25 s of silence as a dropped connection (a Wi-Fi that drops can otherwise leave it hanging for minutes); it reconnects at 1, 2, 4, 8, then every 10 s, finding the booth again by its fingerprint each time, and at once when the computer wakes (`powerMonitor` resume) or its network comes back (`online`). A tap in the pulpit fails after 5 s at most ("The booth didn’t answer. Nothing changed on the screens."). In the pulpit the screen is kept awake (`booth:keep-awake`). 
- **Steady and listening** (1.19.32, D45; approved mock-up `docs/design/pulpit-connection.html`):
  - **Connect by scanning:** while the booth shows a pairing code, Settings → Other apps and devices also shows it as a QR code (`[data-api-qr]`, `qrcode`, MIT) holding `voiceverses://pair?h=<address>&p=<port>&f=<the full SHA-256 fingerprint>&c=<code>` (`lib/pairLink.ts`). On a preaching computer with a camera, Connect starts with **Scan the code on the booth’s screen** (`components/pulpit/QrScanner.tsx`: the system's barcode reader where there is one, else `jsqr`, Apache-2.0; only a Voice Verses booth's code counts) and pairs at once, the fingerprint still checked against the booth's certificate; **Type the code instead** keeps the earlier way. The camera is asked for on a Mac (`camera:ask`, `NSCameraUsageDescription`) and its problems are said in words.
  - **The connection in words** (`BoothChip`): **Connected to the booth** (green tick), **Reconnecting…** (amber) or **Not connected** with why: `reconnecting` (just lost, trying), `not-found` after three tries ("Can’t find the booth. Is this computer on the church Wi-Fi, and is Voice Verses open in the booth with Other apps and devices on?"), `no-network` ("This computer isn’t on a network. Join the church Wi-Fi."), `unpaired` ("The booth no longer knows this computer. Connect it again."). Connected, it opens **Connected to <the booth computer's name>** (`computer` in `GET /api/v1`), Last heard from the booth (… seconds ago), A tap reaches the screens in (about 0.1 s, from the last request's round trip), The booth's address, Connected since. The pulpit's banner says the same.
  - **Listen with this computer** (`lib/pulpitListen.ts`, `components/pulpit/ListenControl.tsx`): a chip in the preacher's top bar (Listening: Off | Listening: <microphone> | Listening: reconnecting… | Listening stopped) opens the switch, the microphones (a plugged-in or wireless one marked best when it is on the preacher; the computer's own marked as hearing the room), Hearing you, and How loud you are. On: the chosen microphone is sent as 16 kHz mono 16-bit sound, 100 ms at a time, in one long `POST /api/v1/audio` over the pinned connection (`booth.js` `listen`, `sendAudio`); more than 2 s waiting on a slow network is dropped, never sent late; started again by itself when it drops or the booth comes back; a booth that took another device's sound, or refused, stops it with why. Never started by itself; the screen stays on while it runs. Nothing is recorded or kept.
  - **The booth chooses what it listens to** (Settings → Listening → **Where the preacher’s voice comes from**, `ListenFromSection`, `voice-verses-listen-from`): **The desk** (default; recommended when the preacher's microphone goes to the desk), **The preacher’s laptop or iPad** (no microphone opened in the booth), or **The desk, and the device if the desk goes quiet** (below level 3 for 10 s while the device's sound flows; back when the desk is loud for 1 s). Only with listening On this computer. `POST /api/v1/audio` needs `control`; one device at a time, a new one takes over; What devices did keeps "Sent its sound". The live screen's status says **Listening to <device>** while it hears the device (`[data-listening-to]`). The booth check (also during the service) says "<device> stopped sending sound" when it stops (a problem when only the device is heard; a warning with the desk behind it, "Listening goes on with the desk"); the 20-second silence warning is left to it while hearing the device. Detection's rule is unchanged (rule 1). Pausing devices (D43) pauses their control of the screens, not their sound: what the booth hears is chosen here.
  - Checked by `tools/checks/api-check.mjs` (the audio stream: read-only refused, whole samples, takeover, end) and `tools/e2e/pulpit-connection.cjs` (two copies: a fake camera reads the booth's QR code, the details in words, a fake microphone plays a spoken sermon on the laptop and the booth's listening follows John 5 from it, the warning when it stops).
- Checked by `tools/checks/sermon-check.ts` (CI CHECK 17), `tools/checks/api-check.mjs` and `tools/e2e/pulpit.cjs` (two copies of Voice Verses: the booth and a preaching laptop).

## 8k4. After the service, part A: the sermon kept (1.19.34, D47)

- **What is kept:** while the built-in engine listens (`providers/BuiltInSpeechProvider.ts`), the sound it hears is kept on this computer, and nowhere else, as a WAV file (mono, 16-bit, **32 kHz**: clear speech for a podcast, a third the size of 48 kHz; about 230 MB for two hours). The desk's sound comes from a second capture of the same microphone at 32 kHz (the 16 kHz one for speech is untouched); a paired device's sound (D45) arrives at 16 kHz and is doubled (each new sample halfway between its neighbours). Only what is being listened to is kept: the desk while hearing the desk, the device while hearing the device.
- **Beside it** (`speech/sermonRecording.ts`, `session.json`): every sentence heard with its start and end in seconds into the recording (the engine's own times, moved by how far the recording is ahead of the sound sent for speech), and marks with their times: **part** (a part of the service began: its name, its section, its id), **verse** (the reference and its words, from `live.changed`), **song** (its title, once per song), **slide** (its title and first 400 characters, once per slide) and **point** (a sermon point on cue: "Point 2" and its words). The same verse or song again is marked once. Saved after every mark and every ten sentences, so a crash loses little.
- **Where** (`electron/recordings.js`): `<app data>/recordings/rec-YYYYMMDD-HHMMSS-xxxx/` with `audio.wav` (written as it arrives, its header given the length when it stops), `meta.json` (when, which service, where the sound came from, how long, kept or not) and `session.json`. One recording per time listening is started; it stops when listening stops, the window closes or reloads, or the app quits. Shorter than **20 seconds** it is not kept (a test, a slip). One left open by a crash or a power cut is **repaired** the next time the list is read (its header gets the length that was written). Kept **30 days**, then removed when the app starts, unless kept on purpose (`keep`).
- **When:** only with **Settings → Features → Keep the sermon for After the service** on (`recordSermon`, in Recommended), only in the desktop app, only with the built-in engine, and **never while practising** (D31). Cloud listening keeps nothing.
- **For After the service** (the review page in part B; part C to come): the list (newest first), one recording's details and words, how loud along its length (`peaks`, up to 4000 values, for the waveform), the sound between two times as a WAV (`clip`), a copy saved where the operator chooses (`saveCopy`, a save dialog), and the sound played by the app's own player through `vv-recording://audio/<id>` (ranges, so it can jump to any time). Every name is checked against the recordings' pattern: nothing outside the folder can be read.
- Checked by `tools/checks/recordings-check.mjs` (CI CHECK 19: the WAV and its header, short ones not kept, the crash repair, peaks, clips, ranges, 30 days unless kept, names outside the folder refused) and `tools/e2e/after-the-service.cjs` (a spoken sermon: one recording, 32 kHz, every sentence in order with its time, John 5 marked near the words that brought it up, sound not silence, played back by the app; with the feature off nothing is kept).

### The review page, part B (1.19.35, `pages/AfterService.tsx`, `lib/afterService.ts`, `components/after-service/Waveform.tsx`)

- **After the service** (`/after-the-service`, in the top bar after Services; booth only): the recordings, newest first (the day and time, the service, how long, "Kept 28 more days" or Kept, "● Recording now"), and the chosen one under "The sermon from <service> is ready to review": when, how long, from the desk or the preacher's device, and "the app closed during it" for a repaired one. A recording still going says Still recording. With nothing kept: "No sermon kept yet", and when the feature is off, Turn it on in Settings (Features). In the web build: "After the service is in the desktop app".
- **The recording:** how loud it is along its length (1200 values, drawn 3px a bar), the sermon between two gold handles, quieter outside them. **Trimmed by itself** (`findSermon`): from when the last part named like word/sermon/message/preach/teach/bible (else its section) began to when the next part began, tightened to the first words heard after it began (1 s before them) and the last before the next part (2 s after); without parts, from the first words heard to the last; with no words, the whole recording; it says why in words ("Trimmed by itself from “Turn with me to Hebrews chapter 6…” to when “Altar call” began. Drag either end to change it."). The handles drag, or move with the arrow keys (1 s, 10 s with Shift); at least 10 s apart. **Find the sermon again**, **Use all of it**. **Play** plays between the handles (from the first handle, or from where it was) and stops at the second; a click on the waveform, a chapter or a sentence plays from there; the line shows where. The sound comes through `vv-recording://audio/<id>`.
- **Podcast episode:** a title (first: "<service>, <day>") and a description (first: "Scriptures: …", the points, and the chapters), both editable; **chapters** from what went on the screens between the handles (`chapters`): by the sermon's points when it had them, else its scriptures, each once, at least 20 s apart, from 0:00 ("Opening" when the first is later), none when only one. **Save the sound** (a WAV of the sermon between the handles, written a piece at a time by `recordings.saveClip`), **Save the title and description** (text).
- **Sermon notes** (`sermonNotes`): the points and the scriptures with their words that went up between the handles, each once, in order; **Save the notes** (text: POINTS, SCRIPTURES; a Bible's {added words} read plainly).
- **Transcript:** every sentence heard between the handles with its time from the start of the sermon; **Save as text** (`[0:01] …`) or **Save as subtitles** (SRT). WebVTT is made too (`transcript(…, 'vtt')`) for part C.
- Saving asks where (the Documents folder first) and names the file by the day and the service ("2026-12-06 Sunday Celebration - sermon.wav"); a message says where it went, or why it couldn't.
- What the church changes (the trim, the title, the description) is kept with the recording (`review` in `session.json`), half a second after it settles. **Keep after 30 days** (a switch) and **Remove** (asks once: Remove it for good / Keep it).
- Checked by `tools/checks/after-service-check.ts` (CI CHECK 20) and `tools/e2e/after-the-service-review.cjs` (a seeded 10-minute service: listed, trimmed to 2:04–7:56 and why, the notes, chapters and transcript, a handle moved by keyboard and kept, Find the sermon again, it plays from the sermon's start, the sound, notes and transcript saved, Keep, Remove, every word readable).

### Write with AI (1.19.36, D48, `ai/sermonWriter.ts`, `components/after-service/WriteWithAi.tsx`)

- **On the review page**, the section **Written with AI from this sermon**: **Write with AI** drafts the episode's **summary** (2 to 4 sentences), **key quotes** (3 or 4), **questions for small groups** (5) and **this week's devotional** (7 days, Monday to Sunday: a title, a scripture, a thought of 60 to 100 words, and Today: one thing to do or pray). It writes from the sermon between the handles only: what the preacher said (at most 9000 words, marked as heard by speech recognition), and the scriptures (with their words) and points that went on the screens. Two requests, one after the other ("Writing the summary, quotes and questions…", "Writing the week’s devotional…"), with **Stop**; a problem says so in words with **Try again**. Fewer than 25 words between the handles: it says to move the handles.
- **Guards, whatever the model writes:** a quote is kept only when the preacher said those words (found in the transcript, punctuation and case aside; at least 4 words; each once; at most 4), and when none were, it says so; a day's scripture must be one the sermon showed, written as the sermon has it, and its words are the ones the booth showed (the AI's are never used); a scripture the sermon never used is left out of that day; a day with no title or thought is dropped; fewer than 3 days is a problem, not a draft.
- **Checked before used:** every draft is editable and has **Mark as checked** (✓ Checked, in green with the word). **Use it as the episode’s description** (the summary, then the chapters), **Save the quotes**, **Save the questions** and **Save the devotional** (when all seven days are: "3 of 7 days checked") work only once checked. Saved as text files named by the day and service.
- **Where the sermon goes:** before writing, the section says "Written on this computer by <model>; the sermon stays here." (Ollama, LM Studio and others) or "The sermon’s words are sent to Claude (Anthropic) / OpenAI to write these." A model on this computer is asked to read up to 16k tokens (`num_ctx`, the `long` request option) so it reads the whole sermon. No AI set up (no model, or Claude/OpenAI without a key): **Set up an AI in Settings**.
- The drafts, which AI wrote them and when, and what was checked are kept with the recording (`review.writing` in `session.json`). **Write them again** replaces them.
- **Settings → Listening → AI (optional)** (`AiAssistantSettings.tsx`): the provider, its key or server address, and the model are always shown; **Recognise verses that are described, not named** (the AI verse assistant, `enabled`) is its own switch with its options under it. Writing slides and Write with AI use the AI whether or not the verse assistant is on.
- Checked by `tools/checks/sermon-writer-check.ts` (CI CHECK 21) and `tools/e2e/write-with-ai.cjs` (a stand-in Ollama: no AI offers Settings; the sermon stays here; only the sermon between the handles goes, with room to read it; a quote never said and John 3:16, never read, are refused; Hebrews 6:19 in the booth's words; nothing used before it is checked; the summary becomes the description; the devotional and questions saved; kept and shown again; Settings shows the AI with the verse assistant off; every word readable).

### Where sermons go, part C1 (1.19.37, D49, approved mock-up `docs/design/where-sermons-go.html`, `electron/episode.js`, `lib/podcastPlaces.ts`, `lib/podcastSound.ts`, `components/after-service/SendEpisode.tsx`, `components/settings/PodcastPage.tsx`)

- **Send the episode** (on the review page, before Write with AI; **Change where sermons go** opens Settings → Podcast): a strip of what goes in, **Welcome** (its name and length), **The sermon** (between the handles), **Closing**, and the switch **Add the welcome and closing** (off for this sermon only, kept as `review.plain`). The places, each with a tick (ticked when the place says "Ticked each time") and what it puts around the sermon ("Welcome to Grace Chapel before, Closing after" or "The sermon alone"). **Send to N places** makes each different episode once ("Making the episode… 40%") and then: this computer's folder gets the file ("✓ Saved", with Show the file); a host made ready gets its file saved in the church's folder as "<name> (for <place>)" and a **Get it ready** button; what was done and when is kept with the recording (`review.sent`) and shown again ("✓ Put up", "Not done"). **Save the episode as…** saves one copy where the operator chooses. The WAV stays as **Save the sound as WAV**.
- **The episode** (`episode.make`, in the main process): the welcome, 0.5 s, the sermon between the handles (0.3 s fade in, 1.0 s fade out), 1.0 s, the closing; a mono MP3 at the recording's rate (32 kHz: 64 kbit/s; 16 kHz: 48 kbit/s) by LAME in WebAssembly, encoded 2 seconds at a time so the app stays responsive; an ID3v2.3 tag: the title, the church (Settings → Podcast → Your church) as the artist, the year, and chapters (CTOC/CHAP): "Welcome" at 0:00, the sermon's chapters moved on by the welcome ("The sermon" when none starts at 0), "Closing" last. Named "YYYY-MM-DD <service> - <title>" (the service once). Kept 7 days in the app's data folder (`podcast/episodes`), so places with the same welcome and closing share one.
- **Get it ready** (every host for now; Spotify for Creators and other hosts take no episodes from other apps, and the six that do are sent straight in C2): 1 the sound is saved (Show the file), 2 Copy the title, 3 Copy the description with the chapters as the finished episode has them (moved on by the welcome; a closing named only where there is one), 4 Open its upload page in the browser (https only), then **I’ve put it up** (or Later).
- **Settings → Podcast** (group After the service): **Your church** (written inside every episode). **Before and after every sermon:** the recordings (play, rename, Take it off), **Choose a file** (anything the computer plays: decoded, mixed to one channel, silence at the ends trimmed, kept as a 32 kHz WAV in `podcast/sounds`; 0.5 s to 10 minutes) or **Record one here** (the microphone, with its level, Stop and keep it); a new one named like welcome/intro or closing/outro is put on every place with none. **Where sermons go from this computer:** each place's name, its folder (This computer: Music › Sermons first, Change folder) or upload page, **At the start** and **At the end** (a recording or none), **Ticked each time**, Remove; **Add where your podcast is**: Buzzsprout, Transistor, Podbean, Captivate, Spreaker, Podigee (each named, with its page; sent straight from Voice Verses in C2, made ready until then), Spotify for Creators, Another host (its upload page typed in), Another folder. The page says Apple Podcasts, Spotify, YouTube Music and Amazon Music list a podcast from its host's feed, so the host is enough. Coming next, said on the page: straight to Buzzsprout, Transistor, Podbean and Podigee; our own podcast and each branch's places with Voice Verses Online.
- Only files the app made can be copied, shown or saved (`podcast:save`, `podcast:show-file`); the welcome and closing are read only by their ids.
- Checked by `tools/checks/episode-check.mjs` (CI CHECK 22: the plan of the parts, chapters moved and named, MP3 rates, the tag, an episode made from a WAV and measured, sounds added and refused) and `tools/e2e/where-sermons-go.cjs` (a welcome from an M4A, a closing from a WAV, places set up, two episodes sent: their lengths, chapters and tag read back by ffprobe; Get it ready copies the title and the description with moved chapters and opens the page; I've put it up kept; the welcome and closing left off one sermon; every word readable).

## 8l. Add from a file and stage notes (1.19.7, D36)

- **Where:**
  - Service editor → Add panel: **From a file** (`[data-add-from-file-button]`). It adds to the section of the chosen part, else the chosen section, else the last.
  - Each section card takes a dropped file (gold ring while over it).
  - An empty section offers **Add from a file**.
- **Accepts** `.pdf`, `.pptx`, `.docx`, `.txt`, `.md` up to 150 MB. Refusals, in plain words:
  - `.ppt`, `.doc`, `.key`, `.pages`: save it as PDF or `.pptx`/`.docx` first;
  - a password-protected or damaged file;
  - nothing found in it.
- **PDF** (`importers/pdf.ts`, pdf.js 4.10, worker loaded on demand):
  - each page drawn at up to 1920 px wide as JPEG (0.82), at most 150 pages, with its text kept;
  - **As pictures: exactly as made** (default) or **As words, in your church’s look** (an announcement slide per page: first line as title, the rest as words).
- **PowerPoint** (`importers/office.ts`, fflate):
  - slides in the presentation's order, hidden slides left out;
  - for each slide: its title, its words (without slide number, date or footer), its biggest picture (png/jpeg/gif/webp/bmp under 12 MB) and its speaker notes;
  - always **as words**: an announcement slide with the picture behind; a slide that is only a picture becomes a picture slide;
  - the screen explains that an exact copy needs a PDF;
  - **Notes to the stage monitor** (on by default) keeps speaker notes as each slide's notes.
- **Sermon notes** (Word, text, Markdown):
  - **Scriptures** are the written references (`importers/references.ts`: capitalised book names and abbreviations, ranges, lists like "Romans 8:28, 31", Roman numerals, one-chapter books). Each is shown with its first words in the current translation; a chapter alone starts unticked.
  - **Points** are headings (Word Heading 1–3, Markdown `##`) and numbered lines (Word numbering at the top level; "1.", "2)", "IV.", "Point 3:"), up to 12 and 120 characters each. The title and lines that are only a reference are left out.
  - **The rest of the notes** (on by default) is the whole text, up to 8,000 characters, as the first added part's notes.
- **What is added:** new parts at the end of the section:
  - the presentation (named after the file) and a **Scripture** part for the references written on it;
  - or **Scripture** (a slide a verse, as with a service package) and **Points** (announcement slides "Point n").
  - A message says what was added; the service is saved with **Save**.
- **Picture slides are shown whole** (1.19.20, `SlideDisplay`: `object-contain` on black), on the projector and the stage monitor: a designed announcement or a presentation page (PDF pages are pictures) loses nothing on a screen or box of another shape. The stage monitor's top line names the kind in plain words (Song, Scripture, Announcement, Picture, Video, 1.19.19), and **Coming up next shows the next picture itself** under its name (16:9, on black); words are shown for everything else.
- **Stage notes:** when a slide goes live, `SLIDE_UPDATE.data.notes` carries its own notes, else its part's presenter notes. The stage monitor shows them under the slide ("Notes"), never the projector or stream.

## 9. Keys, AI and privacy

- Keys for OpenAI, Anthropic, ESV, NLT and API.Bible:
  - On desktop they are encrypted with Electron `safeStorage` (`electron/secrets.js`) and added to requests in the main process for that provider's host only (`secrets:fetch`).
  - On the web they stay in the browser, and the user is told so.
- **AI providers** (`src/ai/providers.ts`):
  - Claude through `@anthropic-ai/sdk`, using `secretFetch` on desktop, JSON-schema output and low effort.
  - OpenAI, Ollama (`/api/chat`, any installed model) and OpenAI-compatible servers.
  - Every provider is optional.
- No account or server of ours is needed. There is no telemetry.

## 10. Installing and updating

- `build-electron.yml` runs on a tag `v*`. It builds Mac arm64 and x64 DMG and zip, plus a Windows NSIS exe, with the speech models and native modules unpacked (`asarUnpack` sherpa), then publishes a GitHub Release.
- Download names (`src/lib/releases.ts`):
  - `Voice-Verses-mac-arm64.dmg`
  - `Voice-Verses-mac-x64.dmg`
  - `Voice-Verses-Setup-win-x64.exe`
- The download page detects the Mac's chip.
- **Updates** (`electron/updates.js`, 1.19.9):
  - Looks for a newer release when the app opens, then every 4 hours, and on **Check now** (Settings → Desktop app → Updates). The window asks for the state when it opens (`app:update-state`), so an answer that arrives first is never lost.
  - Windows and a signed Mac: `electron-updater` downloads in the background (progress shown), then **Restart to update**, or it installs on quit.
  - An unsigned Mac can't install by itself. **Download** fetches this Mac's installer (`Voice-Verses-mac-<arch>.dmg`) to Downloads as `…-<version>.dmg`, checked against the SHA-512 in `latest-mac.yml` (a mismatch is deleted and said). Then **Open the installer**, with the steps (quit, drag to Applications, Replace).
  - A message once per version and step (available, downloaded, ready), and the new version shown beside **Desktop app** in the Settings list. Nothing restarts or opens by itself.
  - Tests use a local feed: `VOICE_VERSES_UPDATE_FEED` and `VOICE_VERSES_UPDATE_MODE` (`tools/e2e/updates.cjs`).
- Signing secrets are optional in CI and need the owner's Apple Developer account and a Windows certificate.

## 11. Pages and settings (1.4.2)

Every page except the live screen and the output windows uses `components/shell/AppShell.tsx`:
- The same quiet top bar, with the pages as one pill: Live · Services · After the service · Media · Looks · Screens · Training · Settings (their names from 1280px wide, icons alone below that, each still named for a screen reader and on hover). Countdown and Logo sit on the right.
- Then the page's title, what it is for, and its actions (the main one is white on graphite).
- Content sits in soft `Section` surfaces.

The pages:
- **Services** (`/service-planner`):
  - A month calendar (dots on days with services) and a "Coming up" list.
  - The chosen day's services, each with its order as a coloured bar, and Edit and Present.
  - Starter orders of service, and the church's saved orders.
- **Service editor** (`/service-builder/:id`):
  - A sticky side panel: name, date and time; "Add to …" tiles for the selected part; Find a verse; Order of service tools.
  - Sections with a colour edge by kind. Parts are soft rows; slides are drawn by the real renderer.
- **Presenter** (`/presenter`):
  - The service as sections with slide thumbnails (real renderer), with the live slide in red and the next in green.
  - A Live/Next column, with a graphite Next slide button and Start/Stop.
- **Media**:
  - Filter pills with counts, search, and drag-and-drop to add.
  - Songs as a list (writers, sections, CCLI number, Lyrics).
  - Pictures and videos as a thumbnail grid.
- **Looks:** three tabs: Design a look (every look as a picture, with where it is used, and the designer), Which screen uses what (with previews), and Colour teams and themes.
- **Screens:** what each screen shows now; Screens and Network settings side by side; setting-up notes.
- **Settings** (1.14.0, `/settings`, and a large sheet over the live screen; design `docs/design/settings-redesign.html`, parts in `components/settings/`): the booth check card at the top of the sidebar (ring, "n things to check", opens the Booth check page), then coloured icon squares in three groups: **This service** (Features, Bible, Songs and CCLI, Logo), **In the booth** (Listening, Screens and outputs, ProPresenter; a count of booth check problems beside each), **This computer** (Library and backup, Desktop app). Pages are grouped rows on soft surfaces. Bible offers translations as cards (on this computer; over the internet). The speech engine is three cards and saves at once. Everything saves as it is changed.

Base components: buttons default to white on graphite, with neutral hovers; delete is soft red. Cards are soft rounded surfaces. shadcn's `--accent` is a neutral hover colour, and only `--primary` follows the colour team.

## 12. Saved settings (localStorage keys)

| Key | Holds |
| --- | --- |
| `voice-verses-live`, `voice-verses-countdown` | What is on screen, and the running countdown (for late-opened windows) |
| `voice-verses-send-mode` | `auto` or `preview` |
| `voice-verses-click-mode` | `live` or `next`: what picking a slide does (1.9.0) |
| `voice-verses-live-view` | `one` or `all`: what Live shows on the live screen (1.19.12) |
| `voice-verses-live-view-big` | Which output is big with Every screen (`projection`, `lowerThird`, `confidence`) |
| `voice-verses-run-sheet` | The run sheet the live screen writes for the run sheet window and network viewers: the service's name, start and day, its parts (name, section, what each holds, planned start and length), the part on air and when it went on air (1.19.33) |
| `voice-verses-planning-center` | Planning Center (1.19.27): `connected` (church, person), `types` (id, name, on, as, next), `mode` (`auto`/`choose`), `lastChecked`, `problem`, `available` plans, `waiting` and `changed` changes by service, `removed` plan times, `songWords` (words chosen per Planning Center song, 1.19.28). The key itself is in the desktop app's locked store |
| `voice-verses-features` | Each smart feature on or off, e.g. `{"quotes": true, "stories": false}` (1.13.0); missing ones follow Recommended |
| `voice-verses-auto-advance` | `on` or `off`: the service moves on by time (1.9.0) |
| `voice-verses-templates`, `voice-verses-template-assignments` | Looks and which look each output and kind uses |
| `voice-verses-color-teams`, `voice-verses-color-team`, `voice-verses-color-team-by-month` | Colour teams, the chosen team, follow the month |
| `voice-verses-look-themes` | Saved themes |
| `voice-verses-screen-shapes`, `voice-verses-screen-measured` | Shape for each output; the ratio measured by "Match the screen" |
| `voice-verses-alert` | The alert on screen, if any (see §8c) |
| `voice-verses-samples` | When the sample services were first added (they are never added again by themselves) |
| `voice-verses-motion`, `voice-verses-motion-slow` | Moving backgrounds on this computer (`auto`/`full`/`still`); when and how slowly this computer drew them, if it was too slow |
| `voice-verses-network`, `voice-verses-propresenter` | Network outputs and ProPresenter connection |
| `voice-verses-listen-from` | `desk` (default), `device` or `desk-then-device`: where the booth hears the preacher (1.19.32) |
| `voice-verses-pulpit-mic` | `{ deviceId, name }`: the microphone a preaching computer sends to the booth (1.19.32) |
| `voice-verses-role` | `booth` (default) or `pulpit`: what this computer is for (1.19.30). Sermons are the IndexedDB `files` entry `sermons`; the booth a preaching computer is paired with is `booth.json` in the app's data folder (the key locked with safeStorage) |
| `voice-verses-api` | `{ enabled }`: Settings → Other apps and devices (1.19.5). Paired devices (a hash of each key, scopes, webhooks) are in `api-devices.json` in the app's data folder, not here |
| `voice-verses-mode`, `voice-verses-ask-first`, `voice-verses-last-service` | App mode, ask-before-showing, last opened service |
| `voice-verses-countdown-setup` | Countdown defaults |
| `cornerstone-bible-version`, `cornerstone-custom-bible-info` | Translation in use; the church's own Bible's name and short name (the Bible itself is in IndexedDB `files` → `custom-bible`; `cornerstone-custom-bible` held it before 1.19.15) |
| `cornerstone-confidence-settings` | Stage monitor colours and sizes |
| `cornerstone-settings`, `cornerstone-services`, `cornerstone-media` | Legacy settings and fallbacks |
| `apibible-key`, `apibible-versions`, `apibible-device`, `cornerstone-esv-api-key`, `cornerstone-nlt-api-key` | Online Bibles (web build; desktop uses safeStorage for keys) |
| `ai-assistant-settings` | The AI: provider, model, server address (local), and the verse assistant's switch (`enabled`) and options; used by the verse assistant, writing slides and Write with AI |
| `podcast-settings` | Where sermons go from this computer (1.19.37): `{ author, places: [{ id, kind: computer \| buzzsprout \| transistor \| podbean \| captivate \| spreaker \| podigee \| spotify \| other, name, url?, folder?, start, end, on }] }`; the welcome and closing recordings themselves are WAV files in the app's data folder (`podcast/sounds`, `index.json`) |
| `global-service-logo` | The church logo (data URL) |
| `library-sync-state`, `library-tombstones` | Library folder sync |
| `voice-verses-booth-setup` | Set up your booth (1.19.0): whether this computer started new, what was confirmed and when, finished or "Finish later" |
| `voice-verses-training`, `voice-verses-guide-voice` | Training: lessons done on this computer and the one left part-way; the guide's voice on or off |
| `voice-verses-church-types`, `voice-verses-no-propresenter` | The church's types of service, first in Services; "We don't use ProPresenter" |
| `voice-verses-spirit` | spirit (1.17.0): its level, every cue (phrase, target, source, trust, last 10 outcomes, streak, correction note, types of service), each move's trust and timings per type of service (1.18.0), what it observed and was told were not cues, events and words heard (7 days). Shared as `spirit/learned.json` in the library folder |

Desktop-only files in `userData`: `screens.json` (display for each output), saved output window placement, and the encrypted secrets.
