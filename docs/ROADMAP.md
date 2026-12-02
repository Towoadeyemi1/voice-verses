# Roadmap: from good to the best church presentation app

The owner asked: "Is this the best you can do feature wise and design and aesthetic and function? Is that all a presentation app can have?"

**The honest answer is no.** Voice Verses already beats ProPresenter on scripture: it listens, follows the reader and finds quotes. Its live screen is calmer and easier. But a full presentation app does much more, and several design basics are still plain.

This file is the plan. `OWNER_REQUESTS.md` tracks what has shipped.

## Where it falls short today

**Looks and first impression**
- The built-in looks are plain black, so previews and thumbnails look empty. A new church sees a dark, bare app.
- There are no motion backgrounds and no transitions. Slides cut hard.
- There is no light mode.
- The slide designer's inspector and a few dialogs (lyrics editor, slide settings, countdown) still use the older style.

**What ProPresenter and EasyWorship have that we don't**

| Area | Missing |
| --- | --- |
| Layers | Separate layers for media, slide, announcements, props (lower logos, bugs) and messages, each cleared on its own or in clear groups |
| Transitions | Dissolve, fade-through-black, push and zoom for slides and media, with a duration, per look or per slide |
| Media | Transport controls (scrub, loop, jump to end), audio playlists, a media playlist for the walk-in loop, live camera inputs, masks |
| Timers | Several at once (service clock, sermon, segment), counting up or down, shown anywhere |
| Messages | Messages over any slide ("Parent of child 42 to the nursery", "Car with plate … lights on"), with fields |
| Stage | A layout editor for stage screens: current and next slide, clock, timers, notes, messages, the preacher's outline, with layouts per screen |
| Slides | A reflow editor (all of a song's text in one box, split by blank lines), automatic splitting of long verses, scripture as one slide or verse by verse, slide timers, and looping announcements |
| Import | PowerPoint and Keynote (as pictures or text), PDF, ProPresenter and EasyWorship files, OpenLyrics |
| Integrations | Planning Center Services, Stream Deck, MIDI and OSC, a phone or tablet remote, NDI in and out, built-in recording and streaming (RTMP) |
| SDI | DeckLink output with key and fill (a transparent lower third straight into the switcher) |
| Reliability | Undo everywhere, autosave and crash recovery, a show-day check ("all screens connected, mic working, service ready") |
| Team | Several operators, roles, and shared libraries across campuses |

## What only Voice Verses can do (because it listens)

These are what would make it the best, not just equal.

1. **Live captions and translation**: what the preacher says, captioned on the stream and on phones, and translated into other languages live. Useful for multilingual churches and the hard of hearing.
2. **The congregation's phones**: scan a QR code to follow the service: the verse on screen (in their own translation), the song words in large print, sermon notes, and give/connect links. It works offline on the church Wi-Fi.
3. **Sermon recap, written for you**: after the service, a summary, every verse used, key quotes with timestamps, social-media clips, show notes for the podcast, and a searchable archive of every sermon.
4. **Voice commands for the operator**: "show the logo", "clear", "next song", "countdown five minutes".
5. **Autopilot for small churches with no operator**: it follows songs and scripture by itself and asks only when unsure.
6. **AI design help**: "make this look like Easter" or "a calm background for this hymn". It picks or generates backgrounds and looks in the colour team.
7. **CCLI reporting done for you**: songs shown are counted automatically and the report is ready to submit.
8. **The preacher's outline, live**: sermon notes on the stage monitor that move along as they preach, and points shown on screen when they are reached.
9. **Accessibility**: large print on phones, high-contrast stage layouts, and screen-reader support for operators.

## Signature features: things no presentation app does yet

The owner asked: "You cannot think deeply and come up with more ingenious features that other presentation apps have not even thought of, but it's a game changer?"

Every other presentation app is a remote control: it does only what the operator presses. Voice Verses hears the room. That changes the question from "what can the operator do?" to "what can the app understand and get ready before anyone presses anything?" None of the presentation apps we know of (ProPresenter, EasyWorship, MediaShout, FreeShow, OpenLP, Proclaim) does any of the following, because none of them listens.

The rule from `CLAUDE.md` still holds for all of them: **never act confidently on a guess.** Anything below 99% sure becomes a suggestion the operator takes with one key.

### A. The service runs itself, and the operator stays in charge

1. **Moment autopilot.** The app recognises moments from what is said: "let us pray", "would you please stand", "turn to your neighbour", "as the ushers come forward" (offering), "every head bowed, every eye closed" (altar call), "a few announcements". It moves the order of service to that part and switches to the right look, for example a calm, dim look for prayer, the giving details for the offering and a quiet background for the altar call. *Offline: a phrase list plus the timeline.* **Build first.**
2. ✅ 1.6.0 **Worship leader voice cues.** "One more time", "sing that again", "go to the bridge", "back to the chorus", "everybody sing", "last time": the slides jump or repeat by themselves, so the operator is never a line behind. *Offline: the song follower already knows the sections.* **Build first.**
3. ✅ 1.6.0 **Spontaneous worship, captured.** When the leader sings something that isn't in the library, the app writes the words as lyric slides on the fly and saves them as a draft song for next week. *Offline: on-device speech.*
4. ✅ 1.6.0 **Predictive Next.** The verse most likely to come next is already waiting in Next before it is said: from the pastor's outline, the passage being read, and cross-references (OpenBible.info, CC BY). When the preacher says "and Paul says the same thing in Romans…", Romans 8:28 is already one key away. *Offline.*
5. **Second service on autopilot.** The app remembers what was shown in the first service and when. In the second service it has every cue armed and follows the same preacher with much more confidence. *Offline.*
6. **A safety net that never sleeps (Guardian).**
   - It warns when the microphone goes silent or a screen is unplugged, and moves the output to another screen.
   - If the operator is called away, it can take over the obvious moves (next verse, next line) until they are back.
   - A readability guard catches text that is too small, too long or too low in contrast for the room, and fixes it before it goes out.
   *Offline.*

### B. The sermon comes alive on screen

7. **Sermon points on cue.** "Point number two…", "write this down…", "say this with me…": the app makes a styled point or quote slide from the preacher's own words, in the current colour team, ready to take. *Offline, with optional AI for tidier wording.* **Build first.**
8. **Bible atlas, people and word studies on cue.**
   - A place is mentioned (the pool of Bethesda, Capernaum, the road to Emmaus): a map appears in Next.
   - "The Greek word *agape*…": a word card with the original word, its meaning and where else it appears (Strong's, public domain).
   - A person (Abraham, David, Ruth): a family tree or timeline card.
   *Offline datasets that are free to bundle.*
9. **The preacher's pace coach.** The stage monitor shows where the preacher is in their outline, worked out from what they have said, and the time they will probably finish ("Point 3 of 4 · on track to finish 12:14"). Nobody has to wave from the back. *Offline.*
10. **Interpreted services.** For a preacher and an interpreter taking turns in two languages: the app follows both, shows the verse side by side in both languages, never shows it twice, and does the same for song words. *Offline for the languages the speech engine knows.*

### C. Beyond the walls

11. **Everyone's own Bible, on their phone.** Each person scans a QR code once and sees the verse in their own translation and language, in large print if they want it. They can highlight it and keep it in "My service notes", then get the recap afterwards. *Works on the church Wi-Fi with no internet.*
12. **Overlays timed to the stream.** Online viewers see the verse arrive with the preacher's words, not 20 seconds early, because the overlay is delayed to match the stream. Several campuses can follow one preacher's verses live.
13. **The black box.** A record of everything shown, when and why (said outright, followed, suggested and taken), which also feeds the CCLI report, the sermon recap and a "what went wrong at 11:42?" review.

### D. Training and trust

14. **A flight simulator for volunteers.** Play a recorded sermon or worship set and practise running it. The app scores how quickly and accurately each cue was taken and shows what it would have done. New volunteers can train at home on Tuesday instead of learning live on Sunday. *Offline.*

### What to build first

The three marked **Build first** (moment autopilot, worship voice cues and sermon points on cue) use the listening that already exists, work fully offline, and are what a volunteer would notice in the first five minutes of a service. They can ship together as one release, before or alongside Phase 1 below.

## What churches need most (ranked 2 Dec 2026)

Ranked by what helps the most churches the most, not by what is easiest to build. The owner's own requests marked ★.

**1. Build next**
1. ★ **After the service, the sermon goes everywhere.** Voice Verses already hears the preacher and knows every verse, point and quote with its time. From the booth's own sound: the sermon recorded and trimmed (from the first words to the closing prayer), a **podcast episode** (to Apple Podcasts, Spotify and YouTube, through the church's podcast feed), the transcript, a summary, every verse used, the points, chapters by point, quote cards and short clips for social media, questions for small groups and a five-day devotional. Reviewed by the pastor before anything is published.
2. ★ **Every member's phone.** During the service, by a QR code on the screen, on the church Wi-Fi with no internet: the verse in their own translation and language, the song words in large print, the sermon points, their own notes and highlights, giving and the connect card at the right moment. Afterwards: the sermon, the podcast and their notes, in the church's own app (sent to it) or on a page Voice Verses makes for churches without one.
3. **Captions and translation, in many languages.** On the stream and on phones; listening and Bibles in more languages (Yoruba, Igbo, Hausa, Pidgin, French, Spanish, Portuguese and more). Needed to sell around the world and for the hard of hearing.
4. **CCLI reporting done for the church.** Every song shown is counted; the report is ready to send. A legal duty that takes hours by hand.
5. **Never lose a service.** Autosave, crash recovery (back to the same slide within seconds) and undo everywhere.
6. **spirit runs the order of service** (1.20.0, mock-up waiting) with Help from AI (1.21.0).

**2. Strong for many churches**
7. Switching made easy: open ProPresenter and EasyWorship libraries and files (the first thing a church asks when it changes app).
8. A phone remote for the operator (the one-person booth, or the worship leader running their own words).
9. Bilingual and interpreted services, side by side.
10. The second service on autopilot, from what the first one learned.
11. The preacher's pace on the stage monitor, and a stage layout editor.
12. Layers and props (the speaker's name, a logo bug), a count-up timer and a service clock.
13. Announcement and walk-in loops, video controls, audio playlists.
14. The church app both ways (the CCCG Dashboard: services in, the sermon out).

**3. Later**
15. Bible maps, word studies and family trees on cue; the record of everything shown; practice with scores; light mode.

**Not worth building:** streaming, cameras and NDI input (OBS, vMix and the switcher already do these well), MIDI and OSC (rare in churches; Stream Deck covers it), overlays timed to the stream delay, several operators with roles (only the largest churches).

## Plan (each phase ships as releases; record each in OWNER_REQUESTS.md)

**Next (owner, 4 Nov 2026: "most features optional; ProPresenter and screens simpler")**
- ✅ 1.13.0 Settings → Features (presets), the booth check and warnings during the service, Find and set up ProPresenter, screen tiles and Identify screens.
- ✅ 1.14.0 Settings redesigned (owner approved the mock-up): screens and outputs as a picture of the room, ProPresenter found on the network, preset cards, the Booth check page, every page in the same look.
- ✅ 1.15.0 NDI output: each output as an NDI source, the lower third see-through, through the free NDI Runtime (D28).
- ✅ 1.16.0 Moment autopilot and sermon points on cue, off by default: into Next, never on screen by itself. Still to come: per-moment looks (a calm look for prayer) and editing the phrases.
- ✅ 1.17.0 spirit (D29, owner approved `design/spirit.html`): Settings → spirit and Cues, cues the church teaches or spirit notices by watching, a trust ladder per cue (Learning, Ready in Next, Hands-free after 10 right in a row), "Not this" with why, learning shared through the library folder.
- ✅ 1.18.0 spirit for the whole service: types of service (D30), every move on its own ladder (the countdown into the next part and the next song now), "What spirit will do next" with Pause, How it went with Just this once.
- ✅ 1.18.2 Listening as light as before spirit (the meter, spirit's strip, saving what was heard, the still orb), checked by `listening-load.cjs`.
- ✅ 1.18.3 Service templates for every type of service (the church's own, from a ready-made order, a service or nothing), a ready-made order for each of the 18 types, and Children's Sunday school.
- ✅ 1.18.4 ProPresenter: "Why isn't it on the screens?" (what ProPresenter says about the message, layers, screens and Look); the message by its own id; says when ProPresenter isn't showing the verse.
- ✅ 1.18.5 ProPresenter: Hide there is respected, Clear and slides take the verse off ProPresenter, a lower-third theme at set-up.
- ⏳ 1.20.0 spirit runs the order of service: getting the service ready, moving on when a part's time is up (with each type's learned timings), the next song going live when the singing ends, clearing after a reading, the logo between parts, the end of the service.
- ⏳ 1.21.0 Help from AI for spirit (optional): Claude, OpenAI, and models on the church's own computers (Ollama, LM Studio, llama.cpp, any OpenAI-compatible server). It understands meaning when no cue matches, learns after each service, and prepares before Sunday. Never puts a verse up.
- ⏳ 1.22.0 The church's app feeds each service (`docs/integrations/church-app-feed.md`): songs, announcements and media pulled on a schedule; spirit drafts the order for the service's type; the team approves or adjusts before the service; spirit learns each adjustment and why.
- ✅ 1.19.0 Set up your booth (opens by itself on a new computer; microphone, screens, ProPresenter and services found and confirmed) and practice mode (D31): the demo after it reaches nothing in the room.
- ✅ 1.19.1 Training tab and the guide: Your first Sunday (Show me / Let me try), Watch the demo (narrated aloud, with the pointer), When something goes wrong.
- ⏳ Training (mock-up `docs/design/training/`, approved 13 Nov 2026), still to come: Set up your booth (found for you, you confirm), Your first Sunday, every lesson as Show me or Let me try on the real screens in practice mode, by role, picture guides to share, and the ProPresenter lesson with each ProPresenter step checked through its network connection.
- ✅ 1.19.3 ProPresenter by slide: a slide with linked text and a slide with Voice Verses' NDI picture, beside the message (D32). Billie's test now uses the app's own Write a test verse.
- ✅ 1.19.4 The event bus and module registry (D33, `docs/architecture/`): step 2.1 of the approved architecture.
- ✅ 1.19.5 Step 2.2: the local API v1 on the network server (D34, `docs/api/README.md`): pairing with a six-digit code and scoped keys, modules, live control (show, next, take, clear, logo), events over WebSocket/SSE, signed webhooks, Bonjour, OpenAPI and AsyncAPI (D27, D33). For a Stream Deck, a phone or another app.
- ✅ 1.19.6 Step 2.3a: the service package (D35, `docs/api/service-package.md`): over the API or as a file, expected scriptures feeding detection and Next.
- ✅ 1.19.7 Step 2.3b: Add from a file (D36): PDF, PowerPoint, Word and text sermon notes, reviewed before adding; notes on the stage monitor. Step 2.4: connectors (CCCG Dashboard, Planning Center, the open church feed). ✅ 1.19.27 Planning Center (D42, `docs/integrations/planning-center.md`); the CCCG Dashboard waits on its documentation. Step 2.5: sermon preparation (approved mock-up `docs/design/sermon-preparation.html`): ✅ 1.19.30 parts 1 and 2 (D44: Preparing and preaching on a laptop, connected to the booth, In the pulpit); part 3, the iPad app with Listen with this iPad, waits on the owner's Apple Developer membership.

**Phase 1: make it beautiful and smooth (1.5.x)**
- ✅ 1.5.0 Built-in motion and still backgrounds, generated in the app so they work offline with no copyright issues: soft gradients, light rays, bokeh, aurora and paper textures in the colour team's colours.
- ✅ 1.5.0 Built-in looks rebuilt on them, so the app looks rich from the first launch.
- ✅ 1.5.0 Transitions: dissolve, through black, lift, push and zoom, with a duration, per look and per slide.
- 🟡 Restyle the remaining dialogs (slide settings done in 1.5.0) and the designer inspector, and add a light mode.

**Phase 2: layers, messages, timers, stage (1.6.x)**
- Layers: slide, media, announcements, props and messages, with clear groups.
- ✅ 1.8.0 Messages (alerts) over any slide, for the room, the stream or the stage. ⏳ Props.
- 🟡 Several timers at once: ✅ 1.8.0 several countdowns, each on its own screen; ⏳ counting up, and a service clock.
- A stage layout editor. ✅ 1.19.7 notes on the stage monitor, ✅ 1.19.21 the stage monitor redesigned; ⏳ the layout editor and the preacher's pace.

**Phase 3: content in and out (1.7.x)**
- ✅ 1.19.7 PowerPoint, Word and PDF (Add from a file). ⏳ Keynote, ProPresenter and EasyWorship files, and OpenLyrics.
- A reflow editor, automatic splitting of long verses, and looping announcements and walk-in media.
- Media transport controls and audio playlists.

**Phase 4: the congregation and the world (1.8.x)**
- Phones by QR code.
- Live captions and translation.
- Sermon recap and archive.
- CCLI reporting.

**Phase 5: control and broadcast (1.9.x)**
- ✅ Stream Deck through Bitfocus Companion (1.19.16, `docs/integrations/stream-deck.md`). Still to come: MIDI and OSC, and a phone remote.
- NDI in and out, and recording and streaming.
- DeckLink key and fill, which needs the owner's computer through Remote Control.
- ✅ 1.19.27 Planning Center.

**Phase 6: team and trust (2.0)**
- ✅ 1.13.0 the show-day check (the booth check). ⏳ Undo everywhere, autosave and crash recovery.
- Several operators and roles, and multi-campus libraries.
