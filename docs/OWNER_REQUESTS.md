# Everything the owner has asked for

The owner asked: "please remember everything that I have asked for and said that I wanted". This is that list, in their words where possible, with where each request stands. **Read it before planning any work. Add every new request the moment it is made, and update its status when it ships.** Nothing here may be dropped or reversed without the owner saying so.

Status: ✅ shipped (version) · 🟡 partly · ⏳ not yet · 💬 answered (advice, not code)

## The vision (always applies)

- "Voice Verses must be primary… Propresenter was supposed to be an addition!!" The app replaces ProPresenter; ProPresenter support is optional. ✅ (1.2.0)
- "Scripture is the most important thing… it must do scripture excellently well, including projecting and sending the various outputs through SDI and maybe over network." ✅ core; ⏳ native DeckLink
- "Easier, intuitive, and better aesthetically than ProPresenter with a far cry." "Like an Apple-designed application." "Colourful", not monochrome; "the white colour looks so bad". It must fill the screen. ✅ 1.4.0: design 4 live screen (other pages next)
- "Users should be able to use other models too, such as Claude"; Ollama for people's installed models. ✅ (1.1.0)
- Works on older Macs (Intel) and Windows; internet may be unreliable; "one of the problems I faced was getting to separately install dependencies." ✅ (1.1.0: one installer, offline speech)
- Other churches use it too. ✅ (nothing assumes our hardware)
- "Remember everything that I have asked for." ✅ this file, `CLAUDE.md`, `docs/*`, `.claude/skills/*`

## Listening and scripture

| Request | Status |
| --- | --- |
| Fix the app ("Failed to get ephemeral token: 405"), using the best architecture | ✅ 1.1.0 (offline engine, no Azure) |
| "Can I use the microphone here to send scripture calls?" | ✅ |
| Follow the preacher when they keep reading the next verses through the chapter | ✅ 1.2.1 |
| Pick up scripture quoted without a chapter and verse | ✅ 1.2.1, 1.3.0 (with confidence %) |
| Full chapters and ranges ("John 5:8-13") shown and followed through, not just the first verse | ✅ 1.3.0 |
| Detection works when the app window isn't the current window | ✅ 1.3.0 |
| Detection and display were slow; make them keep up | ✅ 1.3.0 |
| A word-by-word follower on the preview, moving to the next verse at the end of a verse | ✅ 1.3.0 |
| "The tracker might be too slow depending on how fast the preacher is reading"; follow the reader's pace | ✅ 1.3.5 |
| The preacher can say "next" or "next verse" | ✅ 1.3.0 |
| Suggestions show a confidence level; only send by itself at 99–100% | ✅ 1.3.0 |
| A setting: send to the outputs automatically, or wait in preview for the operator | ✅ 1.3.0 (Auto / Ask first) |
| Suggestions have a preview before sending | ✅ 1.3.0 |
| Many Bible versions; "please add the NKJV, NLT and other types" | ✅ 1.3.3 (API.Bible, ESV, NLT) 💬 ProPresenter's purchased Bibles stay in ProPresenter |
| Audio from the DAW (Logic) channel to the display computer; Focusrite outputs | 💬 answered (output 3/4 to the display computer's input) |

## Songs

| Request | Status |
| --- | --- |
| Detect a library song being sung, ask whether to switch to it, then follow the verse the leader is on | ✅ 1.2.x–1.3.0 |
| A Song switch by the transcript, so singing between sermon parts doesn't trigger verses until scripture is said again | ✅ 1.3.0 |
| Detect songs from SongSelect as well as the library; SongSelect wired in | ✅ 1.3.1 (import .txt/.usr) |
| "I have rights to have songs I paid for from SongSelect in my library!" | ✅ always allowed. The copyright rule only covers the public code. |

## Screens and outputs

| Request | Status |
| --- | --- |
| Projector, lower third and confidence monitor outputs, explained simply | ✅ |
| Texts must fit and adjust to the screen | ✅ 1.1.1 |
| Confidence monitor shows the scripture | ✅ 1.2.1 |
| Choose the screen for each output in the app; no dragging; not needing the window open or current | ✅ 1.2.x (Settings → Screens) |
| HDMI-only churches can use the same settings | ✅ |
| SDI via the DeckLink Duo's free outputs, straight from the app | ⏳ needs the ProPresenter computer connected (Remote Control) to test; HDMI-to-SDI converter works now |
| Switching back to ProPresenter on the switcher; confidence TVs | 💬 answered (switcher inputs, network outputs) |
| A 45″ wide screen displays cleanly, in good proportions | ✅ 1.3.7 (screen shapes, detected automatically) |
| "Why do you have laptop and 45″ as an option instead of detecting the screen size?" | ✅ the app detects; design 4 adapts to the window |

## Design and editing

| Request | Status |
| --- | --- |
| A ProPresenter-like layout that fills the screen, with a proper preview of what is going out | ✅ 1.3.0; design 4 in 1.4.0 |
| The order of service scrolls horizontally | ✅ 1.4.0 (timeline) |
| Check the best designs available, analyse them and do better; "think hard" | ✅ research in `DESIGN_SYSTEM.md`; designs 3 and 4 |
| Design 3 "can be better aesthetically… very clean, intuitive and very easy to use" | ✅ design 4, owner said "Proceed"; in the app in 1.4.0 |
| Full formatting for scripture, songs, announcements, media and others: background, video, colour, font, text, position | ✅ 1.3.4 (slide designer) |
| Create themes and templates; text positioned anywhere and saved as templates for each projector and the lower thirds | ✅ 1.3.4, 1.3.6 |
| Colour teams that change monthly, affecting every design in the app, editable | ✅ 1.3.6 |
| Lower-third background (not just green): uploaded media or made in the app, with adjustable width, height, position and full text formatting | ✅ 1.3.4, 1.3.6 (presets) |
| AI-generated slides | ✅ 1.3.2 |
| Duplicate a previous service to edit it faster | ✅ 1.3.1 |
| Header aligned with the body | ✅ 1.3.0 |
| Restyle every other page to match; "totally restyle and revamp the other tabs… the best design, structure, and aesthetics and arrangement" | ✅ 1.4.2: one shell for every page; Services, service editor, Presenter, Media, Looks, Screens and Settings rebuilt |
| "Do you have some template to add under each feature and settings that needs many template options to start with?" | ✅ 1.4.1: 26 starter looks (scripture, songs, announcements, countdowns, lower thirds), 7 more colour teams, 7 ready-made themes, 7 orders of service, 5 stage layouts, 6 countdown quick starts |
| "Why is the take button yellow like that… it doesn't look good at all." | ✅ 1.4.0: quiet graphite Take; the team colour is never used as a big block |

## Features the owner asked for ("do all these things… that will make it better than ProPresenter")

All promised, none built yet. Do them in this order after design 4:

1. ✅ 1.5.0 Slide transitions (dissolve, through black, lift, zoom, push, cut; per look and per slide)
2. ⏳ On-screen messages, and layers (props) that stay up across slides
3. ⏳ Several timers at once
4. ⏳ A stage-display layout editor; the preacher's outline on the stage monitor
5. ✅ PowerPoint import (1.19.7, Add from a file: .pptx as words, PDF as pictures)
6. ⏳ CCLI usage reporting
7. ⏳ Verses on phones (QR code)
8. ⏳ Live captions and translation
9. ✅ Stream Deck (1.19.16, through Bitfocus Companion: `docs/integrations/stream-deck.md`); ⏳ MIDI, OSC and a phone remote
10. ⏳ Planning Center import
11. ✅ 1.15.0 NDI output (see below)
12. ⏳ Native DeckLink SDI output (see Screens)

## "Is this the best you can do… Is that all a presentation app can have?"

No. The full gap list and the six-phase plan are in [`ROADMAP.md`](ROADMAP.md): beautiful backgrounds and transitions first, then layers, messages, timers and stage layouts, then imports, then phones, captions and sermon recaps, then control and broadcast, then team features. ⏳

## "Is that all the features? …come up with more ingenious features that other presentation apps have not even thought of, but it's a game changer."

💬 Answered with 14 signature features that only an app that listens can do, in [`ROADMAP.md`](ROADMAP.md) → "Signature features". Recommended first, all offline: moment autopilot (prayer, offering, altar call recognised from speech), worship leader voice cues ("one more time", "go to the bridge") and sermon points on cue ("point number two…"). ⏳ waiting on the owner to choose the order

## "Background and transitions" (chosen to build first, over the signature features)

✅ 1.5.0:
- Nine moving backgrounds made by the app in the colour team's colours (aurora, colour flow, lights, light rays, waves, stars, glow, dawn horizon, paper). They work offline with no files and no copyright to check.
- The built-in projector looks are on them, so the app looks rich from the first launch; plain black versions are starter looks.
- Looks → Backgrounds puts one behind everything on the projector in one click.
- Transitions per look and per slide; only the words move when the background stays the same.
- ⏳ Still in Phase 1: light mode and the designer inspector restyle.

## "Can you add many great sample backgrounds… is the app going to be slow and freezing? Or you are going to make it fast?"

✅ 1.5.1:
- 17 background styles (new: cross of light, clouds, snow, fireflies, ripples, sunburst, light streaks, sheen) and 40 named samples in their own colours (Worship, Scripture and prayer, Seasons, Celebration, Calm).
- They're chosen from Looks → Backgrounds, or "All backgrounds and samples" in the designer.
- Speed: measured. Listening runs on its own and is never slowed by backgrounds. Each computer checks itself and keeps backgrounds still if it can't move them smoothly; Settings → Screens can choose Automatic, Always move or Keep still.

## "First update the app, then build: worship leader voice cues, spontaneous worship captured, Predictive Next"

- ✅ 1.5.0 merged (the owner publishes the `v1.5.0` release).
- ✅ 1.5.1 merged.
- ✅ 1.6.0 Worship leader voice cues ("one more time", "go to the bridge", "back to the chorus", "verse two", "from the top").
- ✅ 1.6.0 Spontaneous worship: offered as "Singing something new", shown live as it is sung once the operator chooses, and saved as a draft song.
- ✅ 1.6.0 Predictive Next: "Paul says the same thing in Romans" puts the likely Romans verse in Next, from today's plan and cross-references. It never goes up by itself.

## "It should come with full sample services… the landing page of the app is just blank, why? It looks like nothing is happening. Most of the dropdown options are hidden when clicked."

(Said with a photo of the live screen in Safari, 1 Nov 2026.)
- ✅ 1.7.0 Sample services added the first time the app opens: Sunday Celebration (today), Christmas Carols by Candlelight and Midweek Bible Study, with 9 public-domain hymns and carols, KJV readings, a sermon with its outline, and notices. They are marked Sample, never chosen over the church's own services, and removed or added again in one click on the Services page.
- ✅ 1.7.0 The live screen never opens blank: "Sunday Celebration is ready", a picture of every part, Start listening, a 1-minute demo through the real listening engine, quick verses, and the first slide already waiting in Next.
- ✅ 1.7.0 "Choose a service dropdown seems to drop inside instead of outside": the Library's Service tab is now a list of services (no dropdown).
- ✅ 1.6.1 Dropdowns and pop-up windows always on top and fully visible: menus fit the window, and tall windows scroll instead of being cut off (Safari included).

## "I cannot get sound signal saved or working in the new version, also channel selection does not seem to be working"

✅ 1.6.1:
- The app now checks whether the computer lets it use the microphone. If not, it says so and opens the right privacy settings in one click. Unsigned updates can look like a new app to macOS, which then refuses the microphone without asking.
- Settings → Listening starts a sound check by itself: one bar for what Voice Verses hears, plus a meter for every channel. The input is remembered by name as well as its id, so it is found again after an update or replugging.
- Starting to listen with no sound for 10 seconds now shows a warning with a button to the Listening settings.
- If the desk's channels don't all reach the computer (only 2 shown), Settings explains how to route the preacher's channel.

## "What [about] putting alerts and countdown on the screens?"

- 💬 Countdowns were already on every screen: the projector (full screen, or small in the corner), the stage monitor (amber near the end, red when over) and the stream lower third.
- ✅ 1.8.0 Alerts: an Alert button beside Countdown (live screen, every page, Presenter) puts a message over whatever is on screen without changing it.
  - For the room: nursery and children's church (with the child's number), car lights and moving a car (with the number plate), seats at the front, or any words typed.
  - For the stage only: "Five minutes", "Please wrap up", "A little louder, please", "Your microphone is off".
  - Choose the projector, stream and stage monitor; bottom or top; normal or amber; hide after 15 s to 2 min, or stay until cleared. A preview shows how the projector will look, and the Live monitor shows it too.

## "The alerts and countdown should have the option to add it to individual screens or all, or different alerts and countdown for each screen. Some alerts also have ability to blink yellow when close and red when done"

- ✅ 1.8.0 Several countdowns and alerts at once, each on the screens chosen (All screens, or any of projector, stage monitor, stream). A new one takes only its screens, so each screen can show its own: the room counts down to the start while the stage times the sermon. The panels list what is running, each with its own Stop or Clear.
- ✅ 1.8.0 Countdowns turn yellow when close (30 s, 1, 2 or 5 min left, as chosen) and red when done, blinking if chosen (on by default), on the projector, stage monitor, stream and the Countdown button. Alerts can blink too.
- 💬 Also asked: "How else can we make this way better and excellent features wise, aesthetically, and intuitive" (answered with a prioritised list).
- ✅ 1.8.0 merged and released by the owner (v1.8.0).

## "Here is ProPresenter. Do you think our own design is more aesthetic, exceptional, intuitive and excellent?"

- 💬 Answered honestly: calmer and clearer (one status, Live and Next framed like a switcher, the words large, listening built in), but ProPresenter showed every slide of a section at once and Voice Verses did not. Fixed in 1.9.0 (below).

## "Why can't we see the slides or rest of the slides or content below… Do you think it should spread horizontally?"

- ✅ 1.9.0 Every slide of what is loaded (a song, a service part, a chapter's verses) along the bottom of the middle, spreading horizontally, as small pictures drawn exactly as the room will see them. Live is framed red and Next green, each with its word. Click picks a slide, double-click shows it now, and the pencil opens Quick edit.
- ✅ 1.9.0 "See all slides" turns the middle into a grid of every slide (like ProPresenter), and "Show the words large" goes back.

## "Can we only have suggestions that are at least 50%…" then "actually can you leave it, don't adjust it to 50%, because sometimes it's less than 50%"

- 💬 Left as it is, as asked. A 30% suggestion can still be the right verse; suggestions never go on screen by themselves.

## "What if there are more than 1 service on Sunday, can we see multiple services listed?"

- ✅ 1.9.0 When there are several services today, they sit side by side before the order of service (9:00 First service · 11:00 Second service). The one under way is chosen by the clock, and one click switches (nothing goes on screen when switching).
- ✅ 1.9.0 The Library's Service tab lists services under Today, Coming up, Earlier and Samples, each with its date, time and number of parts. The one on the timeline is marked.

## "Can order of service be timed and self move and display the next section in the slides section?"

- ✅ 1.9.0 "Move on by time" beside the order of service. While on, the part on screen shows its time left on the timeline. When its planned time is up, the next part loads into the slides strip, with its first slide in Next (or on screen, if picking a slide goes live). The sermon, a verse on screen and a song being captured never move on by themselves.

## "I don't see anywhere to switch scripture versions without going into Settings"

- ✅ 1.9.0 A translation switch ("KJV ▾") beside the passage on the live screen and in the Library's Bible tab: KJV, ASV and WEB always, plus ESV, NLT and API.Bible translations once set up. The verse on screen, Next and the chapter change at once. "More translations" opens Settings → Bible.

## "Can slides or any item be quickly edited from the preview area? Where users can click and have a quick edit on the go"

- ✅ 1.9.0 Quick edit: Edit on the Live and Next pictures, and a pencil on every slide in the strip. Change the words, title, section name or look, with a picture of how the room will see it. It is saved to the service, and the screens update at once if it is showing. (A song from the library changes for this time only; scripture keeps the Bible's words.)

## "The countdown section of your template has no countdown, why, and is that possible?"

- ✅ 1.9.0 A part with its own countdown (the sample's "Countdown" before the service) now starts it when its slide goes on the live screen ("We begin in 4:59"), and stops it when the service moves to another part. Next shows the countdown it will start, and the strip says "Countdown 5:00 · starts with the first slide", then "running".

## "Sometimes all the slides could be pictures. Does the app and service settings allow that?"

- 💬 Yes: Services → Pictures adds many pictures at once, one slide each, full screen. A whole service can be pictures (an exported PowerPoint, for example).
- ✅ 1.9.0 The pictures now keep the order of their file names (Slide1, Slide2 … Slide10), whatever order they were picked in, and show as pictures in the slides strip.

## "Also on top of the area where the live display is should have something that could allow users to change the settings so that sent items go straight instead of staying at preview first"

- ✅ 1.9.0 Above Live: "When I pick a slide: Goes live | Waits in Next". It applies to slides in the strip, verses, songs, parts of the service and the order of service moving on by time, and it is remembered. (Verses found by listening still follow Auto / Ask first in the top bar.)

## "For the list section on the right, can it be made more aesthetically pleasing and more organised"

- ✅ 1.9.0 The Library's service list is grouped (Today, Coming up, Earlier, Samples) with a date tile, time and number of parts. Inside a service, each section has its colour from the timeline, and each part shows its slides and minutes, with the loaded part marked.

## "When he quotes or paraphrases scripture, sometimes he even says help me find it, but it takes too long to find it and suggest it. He mentions names of the Bible characters and paraphrases what happens, but it still didn't catch it fast enough"

- 💬 Also asked: "If the preacher mentions or calls for the particular chapter and verse, you can send it directly to Live, is that what is happening?" Yes: in Auto, a reference said outright goes live at once and the reading is followed; quotes go up by themselves only at 99%+, and Ask first holds everything in Next.
- ✅ 1.10.0 Stories told in his own words are found offline from their names and telling words ("Zacchaeus… climbed a sycamore tree", "a sling and a stone… Goliath", "the walls of Jericho fell"), and offered while he is still speaking (every 0.6 s), not after the sentence ends. They are offered, never shown by themselves.
- ✅ 1.10.0 "Help me find it" (also "somebody find it", "what verse is that", "look it up") searches everything he said since the screen last changed, at once and more widely, asks the AI helper (if on) about the last few sentences together, and tells the operator it heard the request.
- ✅ 1.10.0 The AI helper (optional) also wakes on Bible names, and a short sentence is asked about with the one before it.

## "For the suggestions area, users should be able to click and it will display the available suggestions by recency, like an overlay… or is there a better way?" · "Somewhere in Isaiah 53… what will let the app know which actual verse? Else the app is always pushing verse 1 to live, which is wrong" · "A lot of false suggestions push the right ones way below. How can we make suggestions more accurate?" · "Is the response time faster? It needs to be faster" · "Can you merge and push the update and build"

- ✅ 1.10.0 merged and the desktop build started (the owner publishes the `v1.10.0` release).
- ✅ 1.11.0 Clicking the suggestion bar (or "All n") opens every suggestion of the last 3 minutes, newest first, each with how sure, how long ago, Show now, Use and dismiss, plus "Clear them all". The bar itself shows the surest suggestion of the last 20 seconds, not simply the newest, so a faint late guess doesn't hide a good one.
- ✅ 1.11.0 A chapter named without a verse ("somewhere in Isaiah 53", "turn to Psalm 23") no longer pushes verse 1. The chapter fills the middle with all its verses, verse 1 waits in Next, and the status says "which verse?". The verse goes up when it is read or quoted, or named ("verse 5"); one paraphrased is offered first.
- ✅ 1.11.0 Fewer false suggestions: context makes a verse surer (the chapter called or being read, today's planned scripture, a book just mentioned); only the best and those nearly as good are offered; guesses under 20% are not offered; a later, longer hearing of the same sentence replaces that sentence's earlier guesses.
- ✅ 1.11.0 Faster: the speech engine reports what it has heard every half second instead of every second (still under about a third of the computer's time), and the quote and story searches look every 0.45 s while the preacher speaks.

## "Do you think 50% should be the yardstick? I have seen right ones at 30%, making me confused too" · "Are the changes aesthetically, design and structurally pleasing and excellent? Can you also push"

- 💬 No yardstick at 50%: the number is how much of the verse's own wording was heard, not the chance it is right, so a right verse paraphrased or half quoted can honestly be 30%. Hiding those would hide right answers.
- ✅ 1.11.0 merged.
- ✅ 1.11.1 The suggestion bar and list say the strength in words ("Strong match" 90%+, "Likely" 60%+, "Possible" 35%+, "Faint match") and why it is offered, in plain words: "most of it quoted", "part of it quoted", "a few of its words said", "the story: Zacchaeus, sycamore", "told in his words, in Isaiah 53 he named", "in today's plan", "Romans was just mentioned", "the AI helper's answer". The ring keeps the number.
- 💬 Design: answered honestly with screenshots (what is strong, and the rough edges still to polish).

## "The input does not give me the computer's microphone, but DeckLink; even on Default I get no signal. And the screen options don't give me the DeckLink as an option to send the app's screens to"

(Two photos from the ProPresenter computer, 2 Nov 2026: Listening shows Default input and Blackmagic DeckLink Duo (1)–(4) (Virtual); Screens lists only "LG FHD — 1920×1080 (this computer's main screen)".)
- 💬 Not a fault in the app. That computer has no microphone of its own: its only sound inputs are the DeckLink's, which carry only the sound inside an SDI cable plugged into that port, so "Default input" (a DeckLink) is silent. And a DeckLink card is a video card, not a display, so macOS doesn't list it; displays appear only when something is plugged into a video output (nothing is on the eGPU's HDMI port yet).
- 💬 Ways forward: listen on the iMac (it has the desk and the APOSTLE channel) and show the screens on the ProPresenter computer over the network; or feed sound into this computer (USB interface, or SDI with embedded sound into a DeckLink input); for SDI out today, an HDMI-to-SDI converter on the eGPU's HDMI port.
- ✅ 1.11.2 Settings → Listening names the device behind "Default input" ("Default input (Blackmagic DeckLink Duo (1) (Virtual))"), and when the input is a video card, or the computer has no microphone at all, says so and lists the three ways to get the preacher's sound.
- ✅ 1.11.2 Settings → Screens, when only the computer's own screen is connected, says so at the top: other displays appear once plugged in, and a DeckLink isn't a display (use an HDMI-to-SDI converter for now).
- ✅ 1.12.0 Native DeckLink SDI output (see the next request).

## "The way we send ProPresenter to the switcher is through the DeckLink, why can't I do the same? I added an SDI line to one of the free SDI ports"

- ✅ 1.12.0 Settings → Screens lists the DeckLink's SDI ports with the displays ("DeckLink Duo (3) — SDI out"). Choose one for the projector, confidence monitor or lower third, and its video format (to match the switcher). It shows whether it is sending, why not if it can't (another app using that port, the port set to input, the wrong format), and "Show test colours" to find it on the switcher. Mac; needs Blackmagic Desktop Video, which ProPresenter already uses.
- ⏳ To be confirmed on the owner's ProPresenter computer with the real card (built and tested here with a pretend card).

## Settings → ProPresenter on the ProPresenter computer: "Connected to ProPresenter 21.4 on Mac-mini", then "TypeError: groups.forEach is not a function" and "No themes found"

(Photo, 2 Nov 2026.)
- ✅ 1.11.3 ProPresenter 21 answers the theme list as an object (system themes and theme groups) where 7.x answered with a list; Voice Verses now reads both, however the themes are nested, so the themes appear and "Create the Voice Verses message" works.

## The "Voice Verses" message made by hand in ProPresenter 21.4 (Verse and Reference tokens, theme chosen), yet Settings → ProPresenter still says it "needs both a {Verse} and a {Reference} token"

(Three photos, 2 Nov 2026.)
- ✅ 1.12.1 The message's tokens are read however ProPresenter reports them: from the list of messages, or from the message itself (ProPresenter 21 may leave them out of the list), with or without braces. If ProPresenter doesn't say at all, "Send a test verse" is offered anyway, with a note to check that it shows. When a token really is missing, the message lists the tokens ProPresenter reports and says how to add one (Add Token, then the tick).

## "I want most features configurable and optional; they shouldn't all be on by default. The connection to ProPresenter and other screens seems so cumbersome: no way to make it simpler? Are you building API first, decoupled modules, microservices if needed?"

(4 Nov 2026.)
- ✅ 1.13.0 **Settings → Features** (first in Settings): every smart feature has its own switch, grouped Scripture, Worship, The service and Safety, each saying what it does. Presets: **Essentials** (follow the reading, a chapter waits for its verse, part countdowns, booth check, warnings; nothing else happens by itself), **Recommended** (a new install), **Everything**. Bold new features (moment autopilot, sermon points) arrive switched off. A verse said outright always works.
- ✅ 1.13.0 **Booth check**: a light on the live top bar, "Ready" or "2 to check". Click it for microphone, speech, each screen and DeckLink port, ProPresenter, Bible and today's service, each with a Fix button that opens the right setting.
- ✅ 1.13.0 **Warnings during the service**: if the microphone goes silent for 20 seconds while listening, or a screen, DeckLink port or ProPresenter stops, a warning appears on the live screen with its Fix button.
- ✅ 1.13.0 **ProPresenter in one click**: "Find and set up ProPresenter" finds it on this computer (no port to type), connects, and creates the "Voice Verses" message with a suitable theme. Typing the address is still there for another computer.
- ✅ 1.13.0 **Screens as tiles**: Settings → Screens shows each display and DeckLink port as a tile, with one click for what it shows, and **Identify screens** puts a big number on every display.
- 💬 Architecture: no microservices. The app must work offline, install as one download and run on older Macs; separate services would add things to install, start and break during a service. Instead: separate modules with clear edges (detection gets plain flags and never reads settings; outputs, DeckLink and ProPresenter are each their own module), and next a **local control API** (1.15.0) so a Stream Deck, phone or another app can drive it. See D26 and D27.
- ✅ 1.16.0 Moment autopilot and sermon points on cue (off by default, Settings → Features): "let us pray" puts the Prayer part in Next; "point number two…" makes a point slide in Next; Take shows them, Undo puts things back. Then the local control API: see the roadmap.

## "Can't the ProPresenter search work if they are on the same network, even if not on the same computer? Is DeckLink and HDMI the only option, can't other churches use other methods? Is that tied in? I am very disappointed with the aesthetics… every part of the app must have that excellence."

(5 Nov 2026, after 1.13.0.)
- ✅ 1.14.0 ProPresenter is searched for on the whole local network too, not only this computer: Bonjour, and every address of the church network on ProPresenter's usual ports (plus the port saved last time), each confirmed by asking it for its version. `propresenter:search`.
- 💬 Ways out today: any display the computer sees (HDMI, DisplayPort, USB‑C, Thunderbolt, adapters such as HDMI‑to‑SDI, AirPlay to an Apple TV), a DeckLink port (SDI), any browser on the network (smart TV, tablet, OBS/vMix browser source), and ProPresenter. All are fed by the one renderer, so a new way is a new destination, not a new screen: NDI next, then Syphon/Spout.
- ✅ 1.14.0 Settings redesigned to the mock-up the owner approved (`docs/design/settings-redesign.html`): a sheet with coloured icons grouped This service / In the booth / This computer and the booth check at the top; every other Settings page (Bible as translation cards, Listening, Logo, Library, Desktop app) in the same look; Screens and outputs as a picture of the room with live previews, each output's destinations, and the ways to connect; ProPresenter with everything found on the network listed; Features with preset cards; the Booth check as a page.

- Owner's choices (5 Nov 2026): build the mock-up as drawn; Recommended leaves Predictive Next and "Singing something new" off until switched on (✅ 1.14.0); NDI output comes straight after.

## NDI output (owner's choice after the Settings redesign, 5 Nov 2026)

- Owner's choices: use the free NDI Runtime rather than bundling NDI's library (bundling would put NDI's SDK terms into Voice Verses' own licence); accept NDI's SDK licence only for testing in the build environment (nothing from the SDK is in the repository).
- ✅ 1.15.0 Each output (Projector, Lower third, Stage monitor) can be sent as an NDI® source, named "COMPUTER (Voice Verses Projector)" and so on, for vMix, OBS, TriCaster, NDI converters and NDI Studio Monitor. The lower third arrives see-through (nothing to key out). Settings → Screens and outputs: "NDI on the network" in the picture of the room, a switch per output with "Sending · n watching", NDI among each output's destinations, the NDI tile in Ways to connect; the booth check and the warnings watch NDI too. Without the NDI Runtime, it says to get NDI Tools (free) from ndi.video/tools.
- ⏳ To confirm in the owner's booth (for example into vMix or the switcher through an NDI converter).

## "Please resolve the next thing, moment… Will all these make the app slow and heavy?"

(5 Nov 2026.)
- ✅ 1.16.0 Moment autopilot and sermon points (see above).
- 💬 Measured in the desktop app (test computer without a graphics chip, so motion costs show high): idle 0.2% of one processor core with still backgrounds, 2% with the projector on, about 25% while listening (the speech engine); memory about 700 MB, 1.3–1.5 GB while listening (the speech model). Features that are switched off don't run; moments and points take about 4 µs a sentence. The real cost is moving backgrounds, drawn by the graphics chip: ✅ 1.16.0 the slide strip and grid and the Settings previews stand still (same picture, no drifting background); Live, Next and the real screens move. (The owner first read this as removing previews: nothing was removed, and Next keeps its motion so it is a true preview.), and the automatic speed guard already stills them on a slow computer.

## "Why are you removing preview? … What animation are you talking about removing? … For these cues, allow users to have a place to set them up or add them, as they might change from time to time. Give them the option to cut out certain scripts from the service and add them as cues"

(5 Nov 2026.)
- 💬 Nothing was removed: every preview stays. Only the drifting background inside small previews stood still. ✅ 1.16.0 Next keeps its motion (a true preview); the slide strip, grid and Settings previews keep a still background.
- ✅ 1.17.0 (as Settings → Cues, in Voice Verses spirit below) Cues set up by the church (first mock-up `docs/design/cues-setup.html`, replaced by `docs/design/spirit.html`): a Cues page in Settings (every moment's phrases, add and switch off, sermon point cues, try a sentence); a part's own cues in the service plan; and "make this a cue" from what was heard, during the service or from the last service's words afterwards.

## "Does the cue idea from transcript even make sense? … Make the cue set-up absolutely easy, intuitive and aesthetically stunning. Cues must first be on preview for approval before going live. It must learn from corrections … before the user becomes confident and allows it to go live directly. The end goal: the app learns from how users use it and can mostly run the whole service on an autopilot called VoiceVerses Spirit"

(5 Nov 2026.)
- 💬 Picking cues from a transcript is a chore, so it is only a fallback. Better: **spirit learns by watching**. The operator's own actions (going to Offering just after the pastor said "as the ushers make their way") show which words matter; spirit asks once to make it a cue.
- 💬 Trust ladder for every cue and kind of action: Learning (only notices) → Ready in Next (the operator Takes) → Hands-free (spirit takes it live, with a short countdown and Stop). Hands-free unlocks per cue only after a run of correct calls, and only when the church allows it. Scripture keeps its own rule (said outright or ≥99%).
- 💬 Corrections teach: Undo or "Not this" asks why in one tap (wrong part, not now, never for this phrase) and spirit doesn't repeat it.
- ✅ Mock-up `docs/design/spirit.html` approved ("Yes, build it"; Hands-free after **10 in a row**; learning **shared through the library folder**). Replaces `docs/design/cues-setup.html`.
- ✅ 1.17.0 Voice Verses spirit: Settings → spirit (how much spirit does, the last service, what it knows) and Settings → Cues ("When the preacher says ___ get ___ ready", words picked from what was said lately, what spirit noticed, every cue's record and trust). Every cue starts at Ready in Next: the operator Takes. "Not this" on Next asks why (wrong part, not now, never for these words) and spirit remembers. Hands-free unlocks per cue after 10 right in a row, only when chosen, with a 3-second countdown and Stop; a correction sends it back to Ready in Next. Learning is shared through the library folder.
- ⏳ 1.18.0 Hands-free polish and spirit's summary after a service. 1.19.0 spirit runs the order of service (a part's time up, a song ended).

## "Also call it Voices spirit (with lower case “s”) not Spirit. I meant Voice Verses spirit" … "Actually call it spirit, with small “s”. This is for the intelligence part of what we are building, not the bible or scriptures. Do not change Spirit in scriptures or bible!!"

(5 Nov 2026.)
- ✅ 1.17.0 The intelligence (the learning autopilot) is called **spirit**, always with a small "s", in the app, its messages and the docs, even at the start of a sentence ("spirit will remember").
- ✅ Scripture is never touched: the Bibles, sample hymns, test sentences and sermon keep "Spirit" exactly as written. Renames must never run over `src/data/`, `src/lib/samples/` or test sentences (see LESSONS).
- Code names (`lib/spirit.ts`, `SpiritOrb`) are not shown to anyone and stay as they are.

## "I want a demo for all features and setup in a way that users will see how to do everything that might need to be done in the app, maybe under something called training, which will show what to click where and steps using the actual interface. What do you think?"

(5 Nov 2026.)
- 💬 Proposed: **Training**, lessons that run on the real interface. A spotlight on the real control, one short step at a time, waiting for the volunteer to do it themselves. Lessons happen in a **practice room** (the sample service, a recorded sermon, the screens shown only on this computer) so nothing reaches the room by mistake. Lessons are grouped by role (First Sunday, Setting up the booth, Songs and slides, Teaching spirit), with progress ticks, and a "Show me" link from any Settings page or warning.
- ⏳ Mock-up first, for the owner's yes.

"I am also worried about the demo, and how users will know what to do." … "So you're using links not a demo showing what to do or click?" … "What of the ProPresenter part?" … "Proceed"

(13 Nov 2026.)
- 💬 Agreed approach, all on the real screens in practice mode (nothing reaches the projector, stream, stage or ProPresenter):
  - **Set up your booth**: Voice Verses finds the sound input (and hears speech on it), the screens, ProPresenter on the network and the church's types of service; the volunteer confirms or changes each, then tries a short demo sermon.
  - **Your first Sunday**: a practice run of a service for a new volunteer.
  - Every lesson in two modes: **Show me** (a spotlight and a moving pointer really do each step while a caption explains) and **Let me try** (the volunteer clicks; the app waits, undoes a wrong click with a hint, and checks the result itself, such as "John 3:16 is on Live").
  - A **Training** page by role with progress per person, "Show me" buttons on Settings pages and warnings, and a picture guide made from any lesson to send to the team.
  - **ProPresenter lesson**: Voice Verses' own steps get the spotlight; ProPresenter's steps are pictured beside it (it runs on another computer) and each is checked through ProPresenter's network connection where possible: connected, the presentation found, linked text proved by writing "Voice Verses test" and reading the slide back, Looks read from ProPresenter then confirmed by eye. Done before the service, because ProPresenter is live.
  - Tried with Billie before it ships.
- ✅ Mock-up `docs/design/training/` (Training page, Show me, Let me try, Set up your booth, the ProPresenter lesson, Show me the fix), approved with the changes below.

"What do you think?" … "Proceed and do not mess up design, functionality or aesthetics"

(13 Nov 2026.) Changes to the mock-up, agreed:
- ✅ Set up your booth opens by itself the first time Voice Verses starts ("Finish later" to skip).
- ✅ One short line per step; the explanation is behind "Why?".
- ✅ The ProPresenter lesson has a red band ("uses ProPresenter for real; do it before the service"); every other lesson the purple practice band.
- ✅ The three ways into ProPresenter look equal until Billie's test; none is marked Recommended.
- ✅ New: **Show me the fix** on every warning during a service: one thing lit up, seconds, back to the service.
- Later: picture guides to share and progress by person.
- Each lesson gets its own automatic test so a change to the screens can't break it unnoticed.
- Build order: Set up your booth on first launch; Your first Sunday (Show me, Let me try); Show me the fix; the ProPresenter lesson after Billie's test; the other lessons; then guides and progress by person.

"Proceed" (build it; 13 Nov 2026):
- ✅ 1.19.0 **Set up your booth** opens by itself the first time Voice Verses starts on a computer (never for a church already using it), and from Settings → Booth check any time. It listens to every input and finds the one with sound (the loudest channel on a desk feed), suggests the projector on a second screen, looks for ProPresenter on this computer and the network ("Yes, that's it" only remembers where it is; it never switches sending on), and keeps the church's types of service (listed first in Services). Each is confirmed or changed.
- ✅ 1.19.0 **Practice mode** (D31): the demo after set-up runs on the real live screen, but nothing reaches the projector, stream, stage, DeckLink, NDI, network screens or ProPresenter, and spirit learns nothing. A violet band says so, with End practice; ending it puts this screen back as it was, so nothing from practice waits in Next. Checked by `tools/e2e/booth-setup.cjs`.
- ⏳ Next: the Training page with Your first Sunday (Show me and Let me try), then Show me the fix on warnings.
- ✅ 1.19.14 More lessons: **Screens and outputs**, **Plan a service from a template** and **Teach spirit a cue**, each with Show me and Let me try, in practice, in the guide's recorded voice, checked by `tools/e2e/lessons.cjs`. Still to come: the ProPresenter lesson (after Billie's test).
- ✅ 1.19.17 Lesson **Songs and slides** (Before Sunday): where songs come from (Media, Add files for SongSelect), a song from the Library slide by slide with Take, Quick edit with the pencil (now always shown on the Live slide), its look, See all slides, and Looks. Show me changes no song.
- ✅ 1.19.11 **Show me the fix** on every warning, the booth check light and the Booth check page: the right Settings page with the one control lit up and one line said aloud, **Do it for me** for the microphone (finds the input with the preacher's sound), a tick when it is fixed and back to the live screen 2 seconds later. Listening carries on; Esc goes back. Checked by `tools/e2e/show-me-the-fix.cjs` (a projector screen unplugged and plugged back in; an input that isn't connected).

"The demo does not look good without an explanatory voice, and a visible mouse arrow or pointer clicking and navigating the screen. It looks confusing and no one can understand what is happening. Also I did not see the training tab, or is it not supposed to be part of it?"

(13 Nov 2026.) The Training tab was not in 1.19.0 (only Set up your booth and practice); that should have been said plainly.
- ✅ 1.19.1 **The guide** (`components/guide/GuideHost.tsx`, `lib/guide.ts`): a pointer that glides to the real control and clicks it, a spotlight on it, and one short line on a card that is also **said aloud** in the computer's own voice (works offline on Mac and Windows; a speaker button turns it off).
- ✅ 1.19.1 **The demo is narrated**: every step says what is happening while the pointer shows where (what is heard, Live, the words lighting up, Next, the suggestion it clicks, the hymn, the leader's cue, the new song). About two minutes.
- ✅ 1.19.1 **Training tab** on every page (and on the live screen's welcome and its menu): Your first Sunday (Show me, Let me try), Watch the demo, When something goes wrong, Set up your booth; the rest shown as coming soon. Show me does every step; Let me try waits, stops and names a wrong click, and checks what the app really did. All in practice. Checked by `tools/e2e/training.cjs`.

## "Did you hear what I said about the goal of spirit running the whole service?" … "Do you think that is the best order?" … "Start please. Also, I want the option, if the user has an AI key, to add it and enhance the experience in a way that the app can learn better, perform more proficiently, and run spirit better. Is that even reasonable??"

(5 Nov 2026.)
- 💬 1.17.0 covers two kinds of move (moments on cue, sermon points). Running the whole service needs: one trust ladder for **every** move (getting the service ready, countdown into the welcome, following songs, next song, moments, moving on when time is up, clearing after a reading, the logo between parts, the end); the order of service as spirit's backbone; learning from every move the operator makes; a "What spirit will do next" strip with one Pause; a score after each service.
- 💬 Order agreed: one real Sunday with 1.17.0 first (spirit learns from real services), the design meanwhile; then spirit for the whole service (1.18.0, 1.19.0); then Training (once the live screen settles). The owner also needs to try DeckLink, NDI and ProPresenter on the real hardware, and to sign the installers.
- 💬 An AI key is reasonable and optional: spirit works fully without it; with Claude, OpenAI, an OpenAI-compatible server or Ollama on the computer (rule 3), spirit understands meaning not only phrases (asked only when unsure, on finished sentences), learns after each service (suggests cues and habits for a yes), prepares before Sunday (plan, songs, sermon notes), and can say why it got something wrong. AI never puts a verse up (rule 1); its ideas climb the same ladder; only written words, the plan and song titles are sent, never sound; offline, spirit carries on.
- ⏳ Mock-up: `docs/design/spirit-whole-service/` (Sunday with spirit running it, everything spirit can learn to do, How Sunday went, Help from AI), waiting for the owner's yes.

## "Proceed, but do you know there are different types of services with different order of service? Also, this AI might include the local LLM like Ollama and the like. Also, I want Voice Verses to be able to make a scheduled API call or update call to our church management app … ingestion of songs from choir, announcements from announcement team, images and media from creative team, so that spirit can add them to the order of each service, and prepare it for the user to approve and make adjustment before the service if needed, with spirit noting adjustment or correction and why so as to ensure that is in place subsequently if the reason serves the instance"

(5 Nov 2026.) The church uses **its own church management app**. Its service types: Sunday services (e.g. Communion Sunday, Thanksgiving Sunday), Midweek, Special events, Life events (weddings, funerals, dedications), Christmas, New Year, Easter, Friday Night Prayers, Prayer and Fasting, Youth Day.
- ✅ 1.18.0 **Service types**: every service has a type (Plan services → Type of service; guessed from the name and day when not chosen); spirit learns each type's order, timings and habits separately (a Friday Night Prayers is not run like a Sunday service). Cues can be for every type or only some.
- ✅ 1.18.0 spirit for every move: Settings → What spirit does (every move on its own ladder; the countdown into the next part and the next song work now, the rest in 1.20.0), "What spirit will do next" under the order of service with Pause (P), and How it went when listening stops (score, the service start to end, corrections with "Just this once", what has earned Hands-free).
- ⏳ 1.21.0 Help from AI includes models on the church's own computers: Ollama, LM Studio, llama.cpp and any OpenAI-compatible server, as well as Claude and OpenAI.
- ⏳ 1.22.0 **The church's app feeds each service**: Voice Verses checks the church app on a schedule (and on demand) for each upcoming service's songs (choir), announcements (announcement team), and pictures and media (creative team). spirit drafts the order of service from them for that service's type; the operator approves or adjusts before the service; spirit notes each adjustment and the reason, and applies it next time when the reason holds (e.g. "announcements go after the offering on Communion Sundays"). Works offline from the last copy.
- ✅ The feed the church's developers build: `docs/integrations/church-app-feed.md` (written now so they can start).

## "The voice detection is very bad!!! The detection of what the speaker is saying is now very bad, other version was way better, what have you done."

(6 Nov 2026.)
- 💬 Measured with the same spoken sermon on 1.15.0 and 1.18.0, with a service loaded and a week of what spirit learned: the words heard were the same, but 1.18.0 gave 28% fewer live results while words were spoken (31 against 43), the window worked 60% harder (11.6% against 7.1%) and was busy almost twice as often. On a busy booth computer (Logic running too) that holds back the sound on its way to the speech engine, which then skips its live results: words show late and verses go up late.
- The causes:
  - The live screen redrew on every sliver of sound (125 times a second).
  - Each redraw read all of spirit's saved learning several times.
  - spirit saved everything after every sentence.
  - spirit's orb kept the window drawing 60 times a second.
- ✅ 1.18.2 Fixed:
  - The meter updates 15 times a second.
  - spirit's strip is worked out only when something changes, from what is already loaded.
  - Sentences heard are saved together every 20 s.
  - The orb is still on the live screen.
  
  Measured again: 44 live results, the window at 4.2% (less than 1.15.0), graphics back to 1.15.0's. `tools/e2e/listening-load.cjs` now checks this for every change.
## "Users should be able to create service templates for more service types, and even use existing service types to create templates. There is also a children Sunday school type."

(5 Nov 2026.)
- ✅ 1.18.3 **Children's Sunday school** is a type of service (and "Sunday school" in a name means it).
- ✅ 1.18.3 A **ready-made order for every type of service** (18): Sunday service, Communion Sunday, Thanksgiving Sunday, Midweek service, Bible study, Friday Night Prayers, Prayer and Fasting, Youth Day, Children's Sunday school, Children's service, Special event, Conference, Christmas, New Year (Crossover), Easter, Wedding, Funeral, Dedication.
- ✅ 1.18.3 **Service templates** in Plan services: New template (any type, the app's or the church's own; start from the ready-made order for that type, from a service or template the church has, with or without its slides, or from nothing), "Make it a template" on any ready-made order, "Use for <day>", Edit, Delete (with Undo). "Save as a template" in the editor asks for the name and type. A template opens in the editor as a template (no date).

## "For the ProPresenter, it sent, but show didn't send it to the screens!!" … "Are you blind?" (screenshots: ProPresenter 21 Messages: "Service Countdown" and "Voice Verses", Voice Verses lit green with its Verse token filled; the audience output shows no verse)

(6 Nov 2026.)
- 💬 **I first misread the screenshot** and told the owner Voice Verses had changed their "Service Countdown" message. It hadn't: the Voice Verses message is its own message, and it was the one showing (green). Service Countdown was only selected in the first picture. Read every screenshot fully before diagnosing.
- So ProPresenter takes the verse and shows the Voice Verses message, but the verse doesn't reach its screens. The cause is between the message and ProPresenter's outputs (the Look's Messages layer per screen, the message's theme, a screen switched off), and not yet known.
- ✅ 1.18.4: **Why isn't it on the screens?** in Settings → ProPresenter (also after Send a test verse). It shows what ProPresenter itself says:
  - the message's text, tokens and their values, and its theme
  - whether its Messages layer is on
  - whether the audience and stage screens are on
  - whether the current Look shows messages on each screen
  
  Each answer comes with what to change. A warning appears when ProPresenter takes a verse but its Messages layer shows nothing.
- ✅ 1.18.4, hardening (not the cause here):
  - The message is addressed by its own ProPresenter id, never by name.
  - A new message is posted without an index.
  - Making the message stops if another message changed.
  
  Checked by `tools/checks/propresenter-trigger.mjs` (in CI).
- ⏳ The owner runs "Why isn't it on the screens?" on 1.18.4 and sends what it says.

## "The message has taken over all the screens … what do I do?" · from the booth operator: "Earlier when I clicked Hide it didn't hide it … even when it came up it was in this tiny box (stage message) … I'll give it its own layout … maybe you can give me a breakdown of everything in there"

(8 Nov 2026, a Sunday.)
- 💬 Steps sent with pictures: Hide in ProPresenter's Messages (or clear only the Messages layer, not the big X), and switch off Send verses in Voice Verses; after the service, a lower-third theme for the Voice Verses message.
- Causes:
  - Every verse that goes live in Voice Verses was sent again, including each next verse while following a reading. So Hide in ProPresenter only lasted until the next verse.
  - Clearing in Voice Verses (Esc), or a song or slide going up, didn't take the verse off ProPresenter; only Logo did.
  - Set-up preferred a "Scripture" theme, which is usually full screen.
  - The stage copy (Also on ProPresenter's stage screens) shows in the Stage Message box of each stage layout, which in the church's layout is small.
- ✅ 1.18.5:
  - **Hide in ProPresenter is respected.** Voice Verses notices it, stops sending, and says so with **Send again**.
  - **Clear (Esc), and a song or slide going up, take the verse off ProPresenter.** That covers the message, and the stage message if Voice Verses sent one. Voice Verses only clears what it put there, so a stage message typed in ProPresenter is never cleared.
  - **Set-up picks a lower-third theme first.**
  
  Checked by `tools/checks/propresenter-trigger.mjs`.
- ✅ A breakdown for the booth of everything Voice Verses does in ProPresenter (shared as a page).

## "I saw someone send into ProPresenter and it came into a slide in a slide deck … why is the message route you are giving me so complex?" … "Our ProPresenter is set up so that when a slide is sent, it goes to our projector, lower third and confidence monitor all at once" … "Linked text seems to be the most flexible and non-disruptive?" … "Before you build, can't you check if people have tested this anywhere?"

(12 Nov 2026.)
- 💬 Three ways for verses to reach ProPresenter, chosen in Settings → ProPresenter:
  - **A slide with linked text** (recommended): Voice Verses writes the verse to a file; a text box on the church's own "Voice Verses" slide is linked to it (ProPresenter 7.6+, Format → Linked Text → File). The team puts the slide up and clears it like any other; each screen keeps its own look.
  - **A slide with Voice Verses' picture (NDI)**, as Pewbeam does: works today with 1.15.0 NDI output, but the same look on every screen.
  - **A message**, kept as the quickest fallback.
- ⏳ Billie's 10-minute test of linked text (speed, a different look per screen, the file in a shared folder from the iMac), then build: the NDI slide setting and guide first, linked text after the test.

## "Is it possible you create a comprehensive document and html/MD with screenshots with step numbers describing how to use all features in the app in a very intuitive and understandable way?"

(17 Nov 2026.)
- ✅ 1.19.2 **The user guide** (`docs/user-guide/`): 42 screenshots of the real app with numbered markers on each control, and numbered steps under each picture, from first set-up to settings, spirit, planning, Training and what the room sees, plus the keyboard and what to do when something goes wrong. As Markdown (`README.md`, on GitHub) and a page to open or share (`index.html`, also published as a private page the owner can share).
- Made by `tools/guide/capture.cjs` (drives the real app and marks the controls) and `tools/guide/build.py` (the words, in `tools/guide/content.py`). Run both again when the app changes so the guide never goes stale.
- ✅ 1.19.2 Found while taking the pictures and fixed: on a smaller screen (1440×900) the welcome text slid up under the order of service; the demo's card covered the suggestion bar.

## "Did you miss out how to edit the detailed looks of slides and other presentation format? Also, I thought connection to ProPresenter and its connection options has a couple of options we agreed on, I see nothing in the app or in the material teaching users to connect in the various ways. Also I still think a number of features are missing. Did you do a thorough check?"

(17 Nov 2026.) No: the guide was written from the main screens, not checked against the spec, and the three ProPresenter ways agreed earlier had not been built.
- ✅ 1.19.3 **ProPresenter's three ways** in Settings → ProPresenter (D32): a slide with linked text (files in a folder, shareable with another computer; Write a test verse; also song words), a slide with Voice Verses' picture over NDI, and the message. Each with its steps in ProPresenter, and checked by the booth check. Checked by `tools/e2e/propresenter-routes.cjs`.
- ✅ The guide checked against every feature in the spec: 17 sections and 68 numbered pictures, with new sections for **designing looks** (the designer, backgrounds, transitions, starter looks, which screen uses what, colour teams and themes, a slide's own look), **screens** (network, NDI, DeckLink, screen shapes, stage layouts) and **ProPresenter's three ways**, plus the library, Move on by time, Not this, the speech engines, test with a recording, the AI assistant, AI slides, import and export, lyrics and the desktop app. The guide ends with **Every feature, and where to find it**; `tools/guide/build.py` stops if a feature in that list has no section.

## "Does the app now have the clicking and voice demo for all features and setup of the app? Also, are the 3 ways we have listed to connect to ProPresenter the only best way we can come up with? Also how do we add the other versions of the Bible …? I also want features that can allow a part of the app to be used by the preacher to prepare for sermons with scriptures, texts, presentations, images with a lot of AI help and suggestions … automatically co-opted into the service depending on which service it is (churches can have multiple services per day) so that the app and service already knows the scriptures that will likely be called, the slides that should be displayed, and presentation that should come up. If it is also done outside the app … accept that in many formats … connect to the CCCGHQ dashboard if used and pull choir lyrics for services, announcement slides, order of service, sermon artifacts etc. Remember the goal is API first because every aspect of the app should be a decoupled module able to be communicated and interacted with to get and send data."

(17 Nov 2026.)
- 💬 **Click-and-voice lessons:** not for every feature yet. In the app: Your first Sunday, When something goes wrong, the narrated demo, and Set up your booth (not narrated). The written guide covers every feature. Proposed: a narrated Show me / Let me try lesson for every section of the guide, each with its own test.
- 💬 **ProPresenter:** more ways exist beyond the three: linked text read over the network (an RSS feed served by Voice Verses, no shared folder), the NDI picture as a Prop instead of a slide (over ProPresenter's slides on chosen screens only), and Voice Verses straight into the switcher with key and fill, without ProPresenter. Proposed for a decision.
- 💬 **More Bibles:** today KJV, ASV, WEB on the computer; ESV and NLT with a free key; API.Bible for licensed translations (NKJV, NIV…); "Your own" only reads Voice Verses' own JSON. Proposed: read the common Bible file formats (OSIS, USFX, USFM, Zefania) and bundle more public-domain translations (e.g. the Berean Standard Bible, and older Bibles in other languages).
- 💬 **Sermon preparation and service packages (API first):** proposed as one plan: a service package per service (scripture expected, slides, presentations, songs, announcements, media, notes); a local API v1 for every module (D27); importers for PowerPoint, Keynote/PDF, Word and text sermon notes, pictures; a connector to the CCCGHQ dashboard (choir lyrics, announcements, order of service, sermon artifacts); a sermon preparation space with optional AI (scriptures, cross-references, points, slides, pictures); and each package placed in the right service of the day, so detection already expects its scriptures (still rule 1: a verse goes up by itself only when said outright or 99% sure). Waiting for the owner's answers on CCCGHQ's API and the order.

## "I want this app to be sitting on the most modern and elegant architecture; the service architecture should be such that when updates are needed or packages are added, it just advertises and other services that need it subscribe… Does this make sense? Also is it okay to give the CCCG Dashboard our documentation or collect their own? Also I want other churches to be able to use this if they are not using the CCCG Dashboard."

(17 Nov 2026.)
- 💬 Yes: proposed as an event-driven design inside the one app (D27 stays: one download, works offline, no separate services to install): every module publishes what it offers and the events it sends on one event bus; others subscribe. The same bus is reachable from outside through the local API (commands and questions over HTTP, live events over WebSocket or SSE, webhooks out), described in OpenAPI and AsyncAPI, versioned, and found on the church network by Bonjour/mDNS. Connectors and importers are add-on packages that register themselves.
- 💬 CCCG Dashboard: both. Give them our open feed and service-package spec (`docs/integrations/`), and collect their API documentation if they already have one, so a CCCG connector can be written either way.
- 💬 Other churches: CCCG is one connector among several. Everything works without it: planning in the app, imports (PowerPoint, PDF, Word, SongSelect), a Planning Center connector, and the open feed any church's own app can implement.
- ✅ **Approved** (17 Nov 2026, "Approved."): the design page (event bus, module registry, local API, service package, pairing with scoped keys, the build order, CCCG both ways). Recorded as D33 and `docs/architecture/README.md`.
- ✅ 1.19.4 **Step 2.1, the bus and the registry:** nine modules register with manifests; what the screens show, Next, listening, what was heard, verses found, suggestions, services, songs and media and the Bible translation are announced as events; ProPresenter now follows the bus instead of being called by the live screen (so it also follows Presenter and the playlist). Nothing changes on screen. Checked by `tools/checks/bus-check.ts` (CI) and `tools/e2e/event-bus.cjs`.
- ✅ 1.19.5 **Step 2.2, the local API v1** ("Start"): Settings → Other apps and devices turns it on; a device pairs once with a six-digit code and gets its own key (see only, or see and control); paired devices show a verse, put one in Next, Take, go forward or back, Clear and show the logo; they follow every event as it happens (Server-Sent Events, WebSocket or signed webhooks); Voice Verses announces itself on the network (Bonjour); removing a device ends its key at once. For developers: `docs/api/README.md`, OpenAPI and AsyncAPI. Checked by `tools/checks/api-check.mjs` (CI) and `tools/e2e/local-api.cjs`.
- ✅ Step 2.3 done: the service package (1.19.6) and Add from a file (1.19.7), below.

## "Please continue with 2.3"

(18 Nov 2026.)
- ✅ 1.19.6 **The service package** (D35, `docs/api/service-package.md`): one document per service (order and lengths, songs with words and credits, the scriptures expected, announcements, pictures, notes). It arrives from another app over the network (an app paired with **Send in services**) or as a file (**Services → Import**), and becomes a service on its day, marked "From …"; sending it again updates that service. The scriptures expected become scripture slides in the sermon: detection finds them more easily (never enough to go up by itself), and loading them puts the first in Next. Songs go into the song library too. Any service goes back out as a package. Checked by `tools/checks/package-check.ts` (CI) and `tools/e2e/service-package.cjs`.
- ✅ Mock-up **Add from a file** (four screens, design canvas) approved: "Build it" (18 Nov 2026).
- ✅ 1.19.7 **Add from a file** (D36): in the service editor, **From a file** (or drop a file on a section) adds a presentation or the sermon notes.
  - **PDF:** each page as a picture, exactly as made, or as words in the church's look. This is also the way in for Keynote and Google Slides.
  - **PowerPoint:** words and pictures in the church's look, with speaker notes for the stage.
  - **Word or text notes:** the scriptures written in them (each with its words; a chapter mentioned in passing starts unticked), the points (each a slide), and the rest for the stage monitor.
  - A review screen lets the operator untick anything first. Older files are refused with how to save them again.
  - Notes now show on the stage monitor under the live slide, which they never did before.
  - Checked by `tools/checks/import-check.ts` (CI) and `tools/e2e/add-from-file.cjs` (a real PDF, PowerPoint and Word file).
- ⏳ Next: step 2.4, connectors (CCCG Dashboard once its documentation is in hand, or it builds to ours; Planning Center).

## "When I publish new releases, the users having previous versions do not get a notification and a place to update from their app."

(18 Nov 2026.) Right: the app checked once, as its window was opening, and the notice was often lost; Windows showed nothing (it only updated on quit); there was no place to check.
- ✅ 1.19.9 **Updates that people see** (`electron/updates.js`):
  - The app looks for a new version when it opens and every 4 hours.
  - **Settings → Desktop app → Updates** shows the version and **Check now**, and the new version appears beside Desktop app in the Settings list, with a message.
  - **Windows:** it downloads by itself, then **Restart to update** (or installs on quit).
  - **Mac** (not yet signed by Apple): **Download** gets the right installer for that Mac (Apple chip or Intel), checks it, then **Open the installer** with the steps.
  - Checked by `tools/e2e/updates.cjs` against a pretend update server.
- ⚠ Copies older than 1.19.9 can't be fixed from here: each needs 1.19.9 (or later) downloaded once by hand. After that, updates show up by themselves.
- ⏳ Signing (Apple Developer account, Windows certificate) would let Macs install updates by themselves too.

## "We are running ProPresenter in parallel on the Mac computer, and all we want is run Voice Verses on that computer too, but select its projector output as the Decimator, as the DeckLink Duo card has only 3 outputs that have been exhausted."

(25 Nov 2026.) Yes, this works with what is built: Settings → Screens and outputs → Projector on the eGPU's HDMI display (extended, 1920×1080), into a Decimator set to the switcher's format, down the balcony SDI cable to the switcher input that was Camera 1.
- ✅ Sound (26 Nov): the ProPresenter computer has its own Focusrite (the iMac got a spare), so Voice Verses listens there: Settings → Listening → the Focusrite, the channel carrying APOSTLE. ProPresenter and Voice Verses can share it.
- The DeckLink Duo's three outputs stay with ProPresenter (projector, lower third, confidence); in Voice Verses choose the eGPU HDMI screen, never a DeckLink port.
- ⚠ ProPresenter must not use the eGPU display.
- ⏳ The owner's team re-patches the switcher input and tests.

## "Also the demo voice is crazy robotic"

(26 Nov 2026.) The guide spoke with the computer's built-in voice (speechSynthesis), which on many computers is an old robotic one.
- A natural voice that works offline (Kokoro or Pocket through sherpa-onnx). The computer's own voice stays as the fallback for a line with no recording.
- Samples (26 Nov): Kokoro (4 voices) and Pocket. "Pocket would have been my pick." Pocket copies a voice from a short recording, so only recordings anyone may use: Kyutai's CC0 voices (donated voices, their own recordings, LibriVox readers) or CC BY with credit (Alba MacKenna). Seven sent; Caro (CC0, LibriVox) was heard word for word by Voice Verses' own recognition.
- "The C-developer voice sounds good, but you said it will add additional 100mb, how slow will that make the app?" Measured: about 600 MB of memory and the processor each time it spoke. "What is the best approach?" Recording every line ahead.
- "Are the commas, full stop and breaks used well." Not quite in the samples: colons muddled the words. Spoken lines now use full stops and commas only, with a pause between sentences.
- "Recorded voice should only come out during training, never when a service is ongoing. There should be a default request to allow audio play when a demo or training is played or selected before users can hear."
- ✅ 1.19.13 (D37): every line of the lessons and the demo recorded ahead in voice C (Kyutai Pocket TTS, CC0 voice "developer-1"), each heard word for word by Voice Verses' own speech recognition before it was kept; 42 sentences, about 0.6 MB; CI fails if a line has no recording.
- ✅ 1.19.13: heard only in a lesson or the demo, after **Hear the guide?** (Play the voice | Words only; Esc is Words only), every time; never while listening to a real microphone; Show me the fix is words only. Checked by `tools/e2e/guide-voice.cjs`.

## "The part of the preview and live is great, but some could want the 3 screens rather than just one live. Is there a way to add a toggle to switch it from 1 live screen to the 3 screens or as many as added? And still look very aesthetically beautiful and awesome."

(26 Nov 2026.)
- ✅ Mock-up (`docs/design/all-screens.html`), approved: "The screen design is great".
- ✅ 1.19.12 **One screen | Every screen**, a switch beside Live. Every screen shows each output that is on (projector, stream lower third, stage monitor), live and in its own shape, with where it goes; one is big and a click makes another big; on a wide monitor they sit like a switcher's multiview. An output on no screen says so, with Choose where it goes. Kept for next time. Checked by `tools/e2e/every-screen.cjs`.

## "I want all my exotic design principles, security, test, architecture principles and others that has gone into this app to be used in all projects in my Claude as the foundation for all my work and app design and development. I also want a comprehensive documentation, maybe an md file that I can download and give other projects and they will lay all the foundation needed and that has been used in this project."

(26 Nov 2026.)
- ✅ `docs/FOUNDATION.md`: every principle in a form any project can use (working with the owner, product, design, writing, accessibility, architecture, security and licensing, testing, documentation, shipping, performance, AI, teaching, lessons), with Voice Verses as worked examples, a short version for places where only a short text fits, and a starter kit (CLAUDE.md, OWNER_REQUESTS, DECISIONS, LESSONS, DESIGN_SYSTEM, CI, skills). Also packaged as a Skill (`foundation`).
- ⚠ A session can't change the owner's Claude settings: the owner adds it (Claude Code: `~/.claude/CLAUDE.md` on each computer; Claude.ai: project knowledge, personal preferences with the short version, or the Skill).
- ~~Keep it current: when a rule here changes or a lesson applies beyond this app, update FOUNDATION.md too.~~ Replaced on 27 Nov 2026: the master copy is the owner's `Foundation` repository; this project keeps a synced copy and never edits it (D38).

## "Give me a file or instruction to give voice verse that will let it know what to do"

(26 Nov 2026, in the `Foundation` repository's `VOICE-VERSES.md`.) Three parts, in order:
- ✅ 1.19.18 Part 1: move onto the master copy. `docs/FOUNDATION.md`, `docs/foundation/design/` (kit, fonts, contrast checker) and `.claude/skills/foundation/` synced from the master (version in `docs/foundation/VERSION`); the old kit removed; CLAUDE.md says never edit it here; Voice Verses keeps its own look (D38).
- ✅ 1.19.19 Part 2: every word readable. Measured on the real pixels on 56 screens (every page, every Settings page, the palette, a dialog, a lesson; 1440 and 2560 wide; the app has one theme, dark, until light mode ships): 3775 of 4020 pieces of text passed before (93.9%), 4020 of 4020 after. Fixed at the colours (Settings' quiet grey, the muted grey, white on the Live badge, nothing faded with opacity). `tools/e2e/contrast.cjs`, CI check 14, `docs/readability.md`.
- ⏳ Part 3: a better look, mock-up first.

## "Add the repository Foundation… Bring it up to date with this project's foundation and design kit" / "Merge it and start the switch"

(26–27 Nov 2026.) ✅ The master already had every rule and every part of the kit from this project; Foundation PR #1 added the lessons since the merge (a platform can choose your licence; a generated file edited by hand; the hidden copy of a control; a scripted click a control ignores; CORS; speech checks). Merged.

## "I do not understand this companion rubbish, and how it even got in to the development discussion we are having"

(27 Nov 2026.) 💬 It came from "Stream Deck and remote control" in the list of what other presentation apps have (above), which Claude picked when told "You decide where it is best to start" because it needed nothing from the owner, without asking whether the booth has a Stream Deck or explaining it first. It is an optional add-on (1.19.16, `tools/companion-module/`) that changes nothing in the app unless a church installs it in Bitfocus Companion. Offered to remove it. The owner: "Just leave it in it, I thought it has requirements affecting the app" (27 Nov 2026). ✅ Kept: the MIT licence covers only `tools/companion-module/`; nothing in the app depends on it or changes because of it. Lesson recorded: ask whether an add-on matters to the owner before building it.

## "Do you know it is safe to clear to logo first when spirit or any automation is running the service until they are sure the next segment has actually kicked off, as sometimes it might not follow the time schedule accurately. If unsure, actual user/pilot engagement should be requested."

(26 Nov 2026.) ✅ 1.19.22 Built to the approved mock-up (`docs/design/moving-on-safely.html`; "Yes to all three, build them", 29 Nov 2026; D40): time up or a countdown ended (Hands-free) shows the logo, puts the next part in Next and asks "Has … started?" (Not yet / Show it); hearing the part begin asks again, or shows it with Undo when that cue is at Hands-free. Checked by `tools/e2e/live-slides.cjs`. Before: today Move on by time puts the next part's first slide straight on the screens (when picking a slide goes live), and spirit at Hands-free puts the next part live 3 seconds after a countdown or cue, without clearing to the logo first.
- ⏳ Every move the app makes by itself from one part of the service to the next: when not sure the next part has begun (the time is up, a countdown ended, the last slide of a song), the screens go to the logo, the next part waits in Next, and the operator is asked "Has <part> started?" (Show it, Space | Not yet: what was on screen comes back). Sure only when it hears the part begin (its cue, its song's words, its scripture read); only then may a move that earned Hands-free go straight to the screens. The clock alone never puts anything on the screens. Mock-up first.

## Bible files and more free translations (from "What are the items that involves development that can be done right now?", 26 Nov 2026)

- ✅ 1.19.16 **Stream Deck buttons**: a Bitfocus Companion module (attached to each release as voice-verses-companion.tgz) pairs with the code from Settings → Other apps and devices; Take, Clear, Logo, Back, Forward, show a verse or put one in Next, with Take lit green while something waits in Next and Clear lit red while something is on the screens. Companion requires the module's source to be MIT, so that one folder is MIT; the rest of the app is unchanged.
- ✅ 1.19.24 **The Bible page** (approved mock-up `docs/design/bible-page.html`, "Yes to all three, build them", 29 Nov 2026; D41): several Bibles at once; six free public-domain translations from eBible.org added in one click (BSB, YLT, Geneva 1599, WEB British, Douay-Rheims, Revised Version), checked for every book, then offline; Your Bibles with Remove; the one Bible file added before moves into the list. Checked by `tools/e2e/bible-page.cjs`.
- ✅ 1.19.15 **Add a Bible file**: Settings → Bible → Your own reads OSIS, USFX, Zefania, USFM (a file, or eBible.org's .zip) and JSON on the computer, names it from the file, keeps it in the database (a whole Bible no longer fits the old place), and shows it by its short name on the screens and the live screen's translation switch. Tested on eBible.org's WEB and KJV files.
- ⏳ Several Bibles side by side (more than one of your own), and a list of free translations to add with one click: needs a mock-up of the Bible page first.

## Process

- "Can you push and update the app?" / "I want the current app to be pushed": merge to `main` after CI passes; the owner publishes the release (lowercase `vX.Y.Z` tag). ✅ always
- "Are all of the decisions and steps being added and created as skills, rules, etc. that can be used to recreate this app… without repeating mistakes?" ✅ 1.3.8
- Apple Developer account: recommended (organisation) before signing and notarising. 💬 waiting on the owner

## Part 3 of the foundation's instructions: "a better look" (cards and states)

(26–29 Nov 2026.) The owner said "Yes, add part 3", then "Yes to all three, build them" to the mock-up (`docs/design/cards-and-states.html`).
- ✅ 1.19.23 Cards: the dark theme stays as it is (its cards already stand apart); the gold-tinted edge is the rule for light mode when it is built.
- ✅ 1.19.23 Every state in words: the library's songs and services, Media and Services show the shape of what is loading (never "empty" while it loads), say what went wrong with Try again, and say what will be there with the one button that fills it (No songs yet: Add a song, From SongSelect). A file that can't be added stays on the page with what to do. ProPresenter's address says what is wrong under it. Long service names get two lines. Checked by `tools/e2e/states.cjs`.
- Found while building it: a failed read of the services or media came back as an empty list, and the next save would have replaced every service (or every song) with the one being saved. A failed read now says so and nothing is saved over it.

## "I want the best for the stage monitor. Anyone on stage should see clearly… they should be able to see the current displayed item, and what is next if there is a next item on queue like scriptures, announcements, songs etc. … How does it manage these different media and show them the way it should and very quality?"

(27 Nov 2026.) How it works today (screenshots taken 27 Nov): a verse shows its reference and the verse, fitted large; a song or announcement shows its words large and plain, white on black (not the projector's background), under its title; a picture or video shows the picture; Coming up next (gold, right) shows the next slide of the part loaded, or the next verse in the Bible; plus the clock, stage countdowns, stage messages and notes.
- ✅ 1.19.19: every header line readable (70%, was 44%) and kinds in plain words (Song, Scripture, Picture, Video; no "Media slide").
- 💬 "Our announcements most times are image slides or presentation slides. How will that look?" (27 Nov 2026): they were cut off wherever their shape differed from the box (always on the stage monitor; on the projector when the screen's shape differs, e.g. a 4:3 PDF page on a 16:9 projector lost its title and bottom line). ✅ 1.19.20: shown whole, on black.
- 💬 "Why does it write picture in the coming next area instead of showing what is next?" ✅ 1.19.20: Coming up next shows the next picture itself.
- 💬 "Do you think [the yellow Coming up next] will be visible?" Readable in colour (black on gold) but too small for the platform (20–24 px on 1080: about 1 cm on a 55" TV, readable to about 1 m; people stand 3–5 m away) and the bright panel glares in a dark room. Goes into the mock-up.
- ✅ The owner said yes (27 Nov 2026) to: merge the readability change, ship the picture fix, and make the stage monitor mock-up.
- ✅ 1.19.21 The stage monitor as approved ("Yes", 27 Nov 2026; mock-up `docs/design/stage-monitor.html`): the name once (NOW · what · its part), the words as large as they fit, Next along the bottom on dark, named by its part and readable from the platform, carrying on into the next part of the service, scaled to any TV (D39). Checked by `tools/e2e/stage-monitor.cjs`.
- (Was proposed:) the name shown once, not three times, so the words can be larger; Next named by its part (Verse 2, Chorus) and in larger type, the gold panel used fully; Next that carries on into the next part of the order of service (the next song, reading or announcement) when a part ends; sizes checked for reading from the platform.

## "Are you saying all is done?" / "I think you should start from 3"

(29 Nov 2026.) After 1.19.22–1.19.24 were merged, the owner asked whether everything was done, and chose to start with item 3 of what remained: the three spoken tests that fail (listening-load, moments, worship).
- ✅ 1.19.25 Found first, while looking into them: the 1.19.24 change had committed a link to one computer's speech-model folder (`resources/models`), which would have stopped every installer build at the model download. Removed; `.gitignore` covers it; CHECK 15 refuses links and downloaded models.
- ✅ 1.19.26 The three spoken tests pass, and every other spoken test with them (spirit, sermon auto and preview, chapter, spirit-moves, booth-setup). The recordings are made with the test's own voice (Piper), the worship test switches on the two features it checks, and a real weakness the right recording showed is fixed: a cue the speech engine heard right while the preacher was speaking ("as the ushers make their way") but misheard in the finished sentence ("users") is no longer missed.

## "Would you need anything from me to start these 2?" / "Let's wait on the cccg dashboard, and go for the planing centre now"

(29 Nov 2026.) Asked what was needed for the connectors and sermon preparation, the owner chose to wait on the CCCG Dashboard (its documentation, or its developers building to `docs/integrations/church-app-feed.md`) and to do the Planning Center connector now.
- ⏳ CCCG Dashboard connector: waiting on the owner (who builds it; their API documentation or the feed).
- Planning Center connector: mock-up first (`docs/design/planning-center.html`), then build after the owner's yes.
- ✅ **Approved** (30 Nov 2026, "Build it"): the mock-up as shown, with its proposals: changes come in by themselves until an hour before the service and then wait for "Bring them in"; plans come in by themselves (the next 2 weeks, checked every 30 minutes) unless the church chooses "When I choose". Whether the owner's church uses Planning Center is not yet known: without an account it is built from Planning Center's public documentation and tested against a stand-in.
- ✅ 1.19.27 Planning Center connector, as approved: Settings → Planning Center (connect with a Personal Access Token, which services come in and as which type, By themselves or When I choose), plans as services (parts, songs with words and credits, readings, notes, times, pictures and videos downloaded), changes by themselves until an hour before and then waiting for Bring them in, what was changed here kept, Add its words for a song without words. Checked against a stand-in that answers like Planning Center (`tools/e2e/planning-center.cjs`); not yet with a real account.

## "If a song comes empty if it is already in voice verses as a song or song select, the app should be able to add it as options, and the user selects the options which automatically adds it in."

(30 Nov 2026.) About Planning Center (1.19.27): a song that comes with no words, when Voice Verses already has it (in the song library, or imported from SongSelect), should be offered as options; choosing one puts its words in by itself.
- Today: a library song with exactly the same title or CCLI number is used by itself; anything else says "has no words" with Add its words.
- ⏳ Mock-up first (`docs/design/song-choices.html`): the songs that may be it, each with Use these words; the choice remembered for that song.
- ✅ **Approved** (30 Nov 2026, "All"): build it as shown.
- ✅ 1.19.28 Built as approved: up to 3 songs that may be it (nearly the same title, or the same writers; SongSelect's first), Use these words puts its words in every service that sings it (offline) and is remembered; Change; None of these? Add from SongSelect or Type its words. Checked by CHECK 16 and `tools/e2e/planning-center.cjs`.

## "How will we add control to the devices that can connect and control what is seen on screen and what is next and other functions, so unauthorized people don't get to use it?"

(30 Nov 2026.) 💬 Answered from how it works today (1.19.5, D34): off until turned on in the booth; a device pairs only with a six-digit code shown on the booth screen (one use, five minutes, five tries, an address that guesses wrong waits); each device gets its own key (only a hash is kept); the operator chooses per device whether it may only see, or also control the screens, or send in services; Remove stops a key at once; nothing from a device works while practising. Gaps named: the live screen doesn't show which device did something; no one-touch way to stop all remote control during a service; keys never expire; plain HTTP on the church network (someone on the same Wi-Fi could copy a key). Proposed improvements: (1) the live screen shows which device did what; (2) one switch on the live screen pauses all remote control; (3) a device's key stops after a long time unused; (4) an encrypted connection.
- ✅ **Chosen** (30 Nov 2026, "All"): all four. Mock-up first (`docs/design/device-control.html`), then build.
- ✅ **Approved** (1 Dec 2026, "Yes, go ahead with device control").
- ✅ 1.19.29 Built as approved: the secure connection (its own certificate, the fingerprint in Settings, keys only over it; the Stream Deck module checks the fingerprint before sending anything), "Put on by <device>" under Live, the devices button with Let devices control the screens and today's actions, What devices did in Settings (7 days), keys that stop when unused (1/3/6 months or never). Devices paired before pair again once. Checked by CHECK 11 (`tools/checks/api-check.mjs`), `tools/e2e/local-api.cjs` and `tools/e2e/companion.cjs`.

## "If the preacher or the pastor has his Voice Verse preparatory note … on presentation mode during service, he can click it and if the option is allowed, the scripture he clicked will display on the output screens or if he calls it, the microphone on his own device picks it too and displays it on all screens, instead of waiting for the person in charge on the main app?" / "Has the preparatory feature been created? Where are we?"

(1 Dec 2026.) 💬 Answered: it makes sense, and it belongs in sermon preparation (2.5, not built yet; the mock-up comes first). Proposed: the pastor's notes on their own laptop or tablet, opened in "Presentation mode" during the service; a tap on a scripture puts it on the screens when the booth allows that device to (else it waits in Next with "Pastor asked for John 3:16"); the device's own microphone can listen too, as a second ear that the booth sees, with the same rule as the booth's (said outright or 99% sure). The booth stays in charge: it sees which device did what and can pause all devices (device control, mock-up `docs/design/device-control.html`). A tablet's browser only lets a page use the microphone over an encrypted connection, so this needs device control's secure connection first.
- ⏳ Sermon preparation mock-up, with Presentation mode on the pastor's device.
- ⏳ (1 Dec 2026, "Proceed") Mock-up made: `docs/design/sermon-preparation.html` (iPad first: connect once, My sermons, writing with verses that go with a passage and optional Ideas from AI, In the pulpit with Show, Listen with this iPad, the booth paused). Approved (1 Dec 2026, "Yes"), with what it shows: the pastor's taps go straight to the screens (the booth can pause devices); one person prepares a sermon for now; Ideas from AI optional, with 1.21.0 Help from AI.
- ⏳ Built in parts: (1) the pulpit role and sermons on a laptop (write, points, scriptures, verses that go with a passage, In the pulpit); (2) connected to the booth (pair, send to its service, Show and Clear from the pulpit); (3) the iPad app, once the owner's Apple Developer membership exists (with Listen with this iPad).
- ✅ Parts 1 and 2 built together in 1.19.30 (D44): Preparing and preaching on a laptop (Set up your booth's link, or Settings → What this computer is for); connect once (found on the Wi-Fi, or its address typed, the fingerprint checked, the code); My sermons; writing with points, words to say, scriptures shown as typed, pictures, and verses that go with a passage; sent to its service by itself as it changes, replacing only its own slides; In the pulpit with Show, Take it off the screens, and "Your taps wait in Next for the booth" while the booth has paused devices; the booth sees "Put on by Pastor’s laptop". Still to come: part 3, the iPad app with Listen with this iPad (needs the Apple Developer membership), and Ideas from AI with 1.21.0.

## "Determine the best approach. I also think the preparation app should be downloadable on its own and connected to the app when it connects to the network or anyway you deem fit for the live presentation and control, so that it won't be an ordinary fragile network address connection … What do you think?"

(1 Dec 2026.) 💬 Recommended: one Voice Verses download with two roles chosen at first start, "In the booth" and "Preparing and preaching" (the pulpit role shows only sermon preparation and Presentation mode, no outputs), rather than a second app to keep in step. The pulpit pairs once with a code from the booth, then finds the booth by itself on the church network (Bonjour, already built), over the encrypted connection with the booth's fingerprint remembered, and reconnects by itself; it shows plainly whether it is connected, and never pretends a tap reached the screens. Preparation works anywhere, offline; it reaches the booth ahead of the service (over the connection when both are on the church network, or the shared library folder from anywhere). Tablets: a Mac or Windows laptop first; an iPad needs a proper iPad app later (the owner's Apple Developer account, the same one signed installers need), because an iPad browser can't reliably reach the booth securely. Asked: what the pastor uses in the pulpit.
- ⏳ Waiting for the owner: go ahead (device control first, as its foundation), and the pastor's device.
- 💬 (1 Dec 2026) "Mostly an iPad." So the pulpit needs an iPad app. Recommended: the preparation and Presentation mode built once in Voice Verses' own code, and packaged as an iPad app (the same screens, made into an app with Capacitor), given to the pastor through TestFlight first and later the App Store for other churches. It pairs once with the booth and finds it by itself, encrypted; its microphone sends sound to the booth computer, which does the listening (no speech models on the iPad). Needs from the owner: an Apple Developer Program membership (the same one signed Mac installers need). Order: device control (the foundation, no account needed), the sermon preparation mock-up for the iPad, preparation built in Voice Verses, then the iPad app once the account exists.

## "Can we also have training for the preachers app? Also is it possible the preacher attaches a microphone to himself and the tablet uses it to capture the sound from the preacher? The tablet's connection to the booth should also not be clunky, difficult or unstable"

(1 Dec 2026, after 1.19.30.)
- ✅ 1.19.31 **Training for the preacher:** Training on a computer for Preparing and preaching, with its own lessons (write a sermon, preach from the pulpit, connect to the booth), in practice so nothing reaches the booth or the screens, and practice at home with no booth at all. Built: three lessons (Write a sermon, Preach from the pulpit, Connect to the booth) with Show me and Let me try and the guide's recorded voice, and **Practise** in the pulpit to rehearse any sermon.
- 💬 **A microphone on the preacher, heard by the tablet:** yes. It is "Listen with this iPad" in the approved mock-up (part 3): a clip-on (lavalier) microphone plugged into the iPad, or a small wireless kit whose receiver plugs into the iPad's USB-C port; the iPad sends the sound to the booth, which does the listening with the same rule (said outright or 99% sure). Where the preacher's microphone already reaches the desk, the booth's own feed (the APOSTLE channel) stays the first choice: fewer things to fail. The same works on a laptop before the iPad app. Mock-up made: `docs/design/pulpit-connection.html` (screens 4 and 5). Approved (2 Dec 2026, "Yes"). ✅ 1.19.32 on a laptop: Listen with this computer (choose the microphone, its level), the booth chooses the desk, the device, or the desk then the device, says "Listening to Pastor’s laptop", and warns when its sound stops. The iPad gets the same with the iPad app.
- ✅/⏳ **A steady connection:** built in 1.19.31: notices a dropped connection within seconds, finds the booth again as soon as the Wi-Fi or the computer wakes, keeps the screen awake in the pulpit, and a Show that can't reach the booth fails fast and says so. Proposed, mock-up `docs/design/pulpit-connection.html` (screens 1 to 3): pairing by scanning a QR code the booth shows (no typing, no comparing fingerprints), and the connection's health in words. Approved (2 Dec 2026, "Yes"). ✅ 1.19.32: scan the booth's QR code to connect; Connected / Reconnecting… / Not connected with why, and the details (last heard, how fast a tap goes).

## After the service (podcast, transcript, notes), the first of the coming features after the run sheet

(3 Dec 2026, the owner's yes to building the coming features in order; the requests themselves and the mock-up come in with the mock-up branch.)
- ✅ 1.19.34 **Part A, the sermon kept:** while Voice Verses listens, the booth keeps the sound it hears on the computer, with every sentence and its time, and when each part, verse, song, slide and sermon point went up (Settings → Features → Keep the sermon for After the service; never in practice; kept 30 days unless kept on purpose).
- ✅ 1.19.35 **Part B, the review page** (After the service, in the top bar): the recording trimmed to the sermon by itself with two gold handles to drag, played back, the podcast episode (its sound, title, description and chapters by the points), the notes with every scripture, the transcript (text or subtitles), each saved as a file where the church chooses. The devotional, small-group questions and clips come with writing by AI (part C).
- 💬 (3 Dec 2026) "What is write with AI on the review page?" Answered: not built yet; it would draft the episode's title and summary, key quotes, small-group questions and the week's devotional from the sermon's own words and scriptures, with the church's chosen AI (Claude, OpenAI or a model on its own computer), the pastor checking every word before any of it is used.
- ✅ (3 Dec 2026, "Proceed") 1.19.36 **Write with AI** built as described (D48): the summary, key quotes (only the preacher's exact words), five small-group questions and a seven-day devotional (each day's scripture one the sermon used, in the words that were on the screens), each marked as checked before it is used or saved; the page says where the sermon's words go. Settings → Listening → AI now lets a church choose its AI without switching on the verse assistant.
- ✅/⏳ Part C, where sermons go: see the three requests below. ✅ 1.19.37 the finished episode (an MP3 with its title, church and chapters), the welcome and closing, saved to a folder, and made ready for Spotify for Creators or any other host. ✅ 1.19.40 (D52) sent straight to Buzzsprout, Transistor, Podbean, Podigee and Captivate, as a draft or published. ⏳ Our own podcast and branches with Voice Verses Online.


## "1. Churches must be able to send to any podcast of their choice, use our platform or download, A church with many branches might need one of these only or multiple per branches. 2. I am still contemplating 3. What do you think about this? Think critically. 4. Why does this matter, I want this available to many countries. 5. Sure, but how do we manage the free version and basic version after bundling everything into 1? 6. Still working on this."

(3 Dec 2026, answering: which podcast host, the name, the price, the owner's country, a release, signing. The full answers on price, country and plans are on the branch `feature/after-the-service-mockup`, waiting for the owner.)
- ✅/⏳ **Where sermons go:** any podcast the church chooses, our own podcast (kept by Voice Verses Online), or saved as a file; per branch, one or several of these, or none. Mock-up: `docs/design/where-sermons-go.html`. Checked from the hosts' own developer pages: Buzzsprout, Transistor, Podbean and Podigee let other apps send episodes; Captivate and Spreaker to confirm before building; Spotify for Creators has no public way to send episodes (made ready instead: the file saved, the words copied, its upload page opened). ✅ 1.19.37 (D49): **Send the episode** on After the service makes the finished MP3 on the computer and sends it to every ticked place: this computer's folder (Music › Sermons first, or any folder), Spotify for Creators or any other host made ready (**Get it ready**: the file, the title, the description with its chapters, the upload page, "I've put it up"); Settings → Podcast lists the places. ✅ 1.19.40 (D52): straight to Buzzsprout, Transistor, Podbean, Podigee and Captivate once connected in Settings → Podcast (the key from the church's own account, checked, kept on the computer and only sent there), each place to its podcast as a draft to check or published; Spreaker only takes episodes from apps it has registered (a browser sign-in), so it stays made ready, like Spotify for Creators. ⏳ Our podcast and branches with Voice Verses Online.
- ⏳ **The name:** the owner is still deciding.
- 💬 **Price, the owner's country, free and paid in one download:** answered (see the branch above). Waiting for the owner.
- ⏳ **Signing (Apple Developer, Windows certificate):** the owner is still working on it.

## "Some churches might want to attach a recording to the beginning and or at the end of every teaching before it is a final for the podcast or download. Remember the podcast is mostly the sermon, not anything else."

(3 Dec 2026.)
- ✅ 1.19.37 **A welcome before and a closing after every sermon:** Settings → Podcast → Before and after every sermon: a short recording chosen from a file (MP3, M4A, WAV…) or recorded at the booth, silence at its ends trimmed; each place chooses its own welcome and closing; added to the podcast and the saved file alike, so the download is the finished episode; the chapters move on by the welcome's length; one switch on After the service leaves them off one sermon.
- ✅ **The podcast is the sermon:** already so since 1.19.35: the recording is trimmed to the preaching alone, with the handles to adjust; only the welcome and closing the church chose are added around it.

## "1. Yes, but also the number of branches is limited to license right. Besides the admin environment for the churches, members should be able to access the church app through our online, save it as a web app or if we get it into AppStore or google play, and have access to the podcast, devotional and other things that have been said to be added now or in future. Is this how the admin listed for choir announcements etc also submit their artifacts or I am mixing it up?"

(3 Dec 2026.)
- ✅ **Where sermons go approved** (`docs/design/where-sermons-go.html`, screens 1 to 6, the welcome and closing included). Then "Proceed": building started (1.19.37).
- ⏳ **Branches come with the licence:** the plan says how many branches a church has; the admin sees "3 of 3 branches" and adds one by changing the plan; a branch beyond the licence can't send or sync until added. With Voice Verses Online.
- ✅/⏳ **Members' church app through Voice Verses Online:** installed from the browser as a web app now, from the App Store and Google Play later; the podcast, the week's devotionals, sermon notes and whatever is added later, all in it. ✅ 1.19.48 (D60): the church's own page added to the home screen with no account, this week's devotional and sermons by their points. ⏳ The App Store and Google Play (with the iPad app), and the church's own podcast in it (with our podcast).
- 💬 **Members and teams, answered:** the same app and the same online home. A member opens it with no account and reads and listens. Someone the admin invited with a role (choir, announcements, media, ushers, preacher) signs in in the same app and gets one more tab, "My team" (add songs, slides, videos before the deadline); it arrives in the booth to accept. The admin's area (branches, people and roles, the podcast, the plan) is a third door, on a computer.

## "Can we have Role based assignable control to admin that are added by the super admin (Who can be up to 2) or who runs the presentation so that people won't touch and mess up what they have no business with? Why am I seeing only Spotify as option?"

(3 Dec 2026, after 1.19.37's PR.)
- ✅ **Roles in the app** (approved 5 Dec 2026, shipped at the booth in 1.19.38, D50): up to 2 super admins add admins and give each person a role, and each role can touch only its own parts (the person running the presentation runs Live and nothing else they shouldn't). Proposed in the answer (one sign-in per person at the booth by name and a short code, working offline; what each role can change; a locked part says who can change it and lets a super admin open it once; the live controls never lock during a service; the same roles online with Voice Verses Online). Mock-up made: `docs/design/roles.html` (1 Who is at the booth, 2 People and roles, 3 What a person can change, 4 A part someone else looks after, 5 Who changed what). Built as approved, with two small changes: Live and Alerts and countdowns read **Always** instead of See/Change (the mock-up's own rule that they are never locked), and a tenth part, **This computer** (what it is for, the library folder and updates), so Admin can be "everything except people and roles". Online on every booth computer comes with Voice Verses Online.
- ✅ **Only Spotify as an option:** a fault in 1.19.37 before it merged. The approved mock-up's "Add a place" named eight hosts, but only Spotify for Creators and "Another host" had been built, because sending straight to the six that allow it (Buzzsprout, Transistor, Podbean, Captivate, Spreaker, Podigee) is the next part. Fixed in the same PR: **Add where your podcast is** names all eight, plus another folder; the six are made ready until they are sent straight (C2). The page also says Apple Podcasts, Spotify, YouTube Music and Amazon Music list a podcast from its host's feed, so a church that uses Buzzsprout is already on Spotify and needs no Spotify place.

## "They should be able to add admin/s for different teams in the app and use it for team serving scheduling, communication and every need for service teams in churches and events."

(4 Dec 2026, after the roles mock-up.)
- ✅ **Team admins** (1.19.42, D54): the super admins add one or more admins (leaders) for each team (media, choir, ushers, sound, children, hospitality…); a team's leaders run only their team.
- ✅ **Serving schedules** (1.19.42–1.19.44; WhatsApp waits for WhatsApp Business): who serves which service or event in which position; asked by app, email or WhatsApp, accepted or declined; away dates; swaps; filled fairly; reminders; for Sundays and every other event (midweek, conferences, weddings, funerals).
- ✅ **Team communication** (1.19.43): messages to a team, a position or the people serving on a date; what was read; rehearsal notes, the set list and the run sheet with it.
- ✅ **Every need for service teams** (1.19.45): checking in on the day, who is missing and a stand-in, and the booth knowing who is serving today (Who is at the booth? shows them first).
- Mock-up made: `docs/design/serving-teams.html`, with the roles mock-up (`docs/design/roles.html`). Needs Voice Verses Online (D46) for phones; the booth keeps a copy for working offline. Waiting for the owner's yes.

## "They should be able to block out days etc... think hard how this should work"

(4 Dec 2026.)
- ✅ **Away days, thought through** (1.19.42 and 1.19.44): added to `docs/design/serving-teams.html` as screens 6 (a volunteer's away days) and 7 (a leader planning a month).
  - Four kinds: days (a range), part of a day ("not evenings"), repeats (the first Sunday of every month, every other Sunday, every Wednesday evening, until a date), and for a while (exams, a new baby, rest from serving, with a date to check back).
  - For all of a person's teams, or one. The reason is private unless they share it; leaders see "Away".
  - Their own limits: the most they'll serve a month; with their household at the same service, or never at the same time (childcare).
  - Never asked: away, already serving in another team at that time, or resting. Asked only if needed, with the reason shown: over their monthly most, not their usual service, apart from their household.
  - Away after saying yes is never dropped quietly: the person is asked to find a swap first; if none by a set day, the place opens for the leader.
  - Each team plans on a set day; a week before, everyone is asked to check the next month, and the leader sees who has; a leader adds away days for someone without a phone.
  - Their serving days in their own phone's calendar by a link that keeps up with changes.
  Waiting for the owner's yes.

## "Yes and you chooses what is best to come first. You deceive the best booth codes. Also there should be a general team that admins can create with members of all teams Addable because the church management might want to connect or pass a message to all team members. Something like that, workers can also transfer from one team to another, or be in more than 1 team at once, do you understand? Also there are preparatory checklists that must be completed by volunteers before services start. Admin should be able to add this and assign to a group e.g camera, or sound so that they can mark it completed before services begin. What do you think?"

(5 Dec 2026.)
- ✅ **Approved:** the roles mock-up (`docs/design/roles.html`), serving teams and away days (`docs/design/serving-teams.html` screens 1 to 7).
- ✅ **Order, Claude's choice:** roles at the booth first (works offline, protects Sunday now), then the booth's own checklists, then sending straight to podcast hosts (C2), then Voice Verses Online with serving teams, away days, groups and checklists on phones.
- ✅ **Booth codes, Claude's choice:** 4 digits (quick in a dark booth; the codes stop mistakes, not thieves; 5 wrong tries wait a minute). Shipped with roles in 1.19.38.
- ✅ **Groups across teams** (1.19.46, D58): "All workers" made by itself (everyone on any team), and groups the admins make from people of any team or whole teams (heads of department, ministers, new workers), to message and to share checklists; a group has no schedule of its own.
- ✅ **More than one team, and moving between teams** (1.19.46, D58): a person can be on several teams at once (a different position in each); moving keeps what they served; their dates already planned in the old team are handed back or kept until done, and both leaders are told.
- ✅ **Checklists before the service:** admins and leaders make a checklist for a team, a position (Camera, Sound) or a group, for a type of service, due a set time before it starts; volunteers tick it on their phone or at the booth; a problem is sent to the leader at once; the booth shows who is ready; what the app can check itself (the projector showing, the microphone heard) ticks itself. A checklist never stops the service.
  - ✅ **At the booth, shipped in 1.19.39** (D51, Services → Checklists): lists for positions (Presentation, Sound, Stream, Camera 1, …), for every service or chosen types, due a set time before the start; ready-made ones to start from; ticked at the booth with notes; "Can't do this one" with why shows on the live screen at once, in the booth check, in Who changed what, and as an event a paired app or webhook can pass to the leader; what the app can see ticks itself; making lists is part of Services in People and roles, ticking is open to all; nothing blocks Live.
  - ✅ **With Voice Verses Online, shipped in 1.19.47** (D59): lists for a team or a group, ticked on phones, and the leaders emailed when a step can't be done.
- Mock-up: `docs/design/serving-teams.html` screens 8 (groups and moving between teams) and 9 (ready before the service).

## "WHAT NEXT?" … "proceed!!"

(6 Dec 2026, after checklists shipped in 1.19.39; Claude proposed part C2, sending sermons straight to podcast hosts.)
- ✅ **Sent straight to the podcast host, shipped in 1.19.40** (D52, approved mock-up `docs/design/where-sermons-go.html` screens 1 and 3): Buzzsprout, Transistor, Podbean, Podigee and Captivate connected in Settings → Podcast with the key from the church's own account (checked with the host first, kept on this computer and only ever sent there), a podcast chosen for each place, as a draft to check or published; Send the episode on After the service sends it with how far it has got, keeps a copy on the computer, and says why in words if a host refuses, with Get it ready still there. The mock-up's "Connect and send a test" became **Connect and check**, so no test episode lands in the church's real feed.
- ⏳ **Spreaker:** it only takes episodes from apps registered with it, through a browser sign-in. It needs a Spreaker developer app in the owner's name (spreaker.com, account, developer); until then it is made ready, like Spotify for Creators.

## "Proceed" … Voice Verses Online on Supabase

(6 Dec 2026, after 1.19.40 merged.) Asked where Voice Verses Online should run, the owner chose **Supabase** (recommended: sign-in by email code, a database that keeps each church's data apart, live updates to phones). The owner makes the Supabase project; its keys come through the secure form, never in chat or the repository. Until then it is built and tested here against a local copy.
- ⏳ **Voice Verses Online, first part:** serving teams, schedules and away days on phones (approved `docs/design/serving-teams.html` screens 1 to 7), synced with the booth, which keeps working offline.

  - Mock-up for putting the church online, people and joining: `docs/design/online-start.html` (sent 6 Dec 2026, ⏳ waiting for approval).
  - ✅ The database (D53, `supabase/migrations/`, CI CHECK 26): churches, people, invitations and asking to join, teams, positions and leaders, services and who serves when, answers, away days with private reasons, booths; every rule about who sees what tested as each kind of person. ⏳ The pages, the booth's connection and the phones, after the mock-up is approved and the project exists.

## "Complete the online"

(6 Dec 2026, after the database for part 1 and the mock-up `docs/design/online-start.html` were sent, and asked whether every feature was complete.) Taken as the go-ahead for the mock-up and for building all of Voice Verses Online, in parts, each shipped and tested against a local copy of Supabase until the owner's project exists:
- ✅ Part 1: sign-in by email code, putting the church online, people and invitations, joining on a phone, the booth connected (`online-start.html`). Shipped in 1.19.41, tested against a local copy of Supabase; it opens for churches once the owner's project and its keys exist.
- ✅ Part 2: teams and leaders, who serves when, the volunteer's phone, away days (`serving-teams.html` 1, 2, 3, 6). Shipped in 1.19.42 (D54), tested against a local copy of Supabase. Requests are seen in the app; emailing and WhatsApp reminders come with messages (part 3).
- ✅ Part 3: planning a month, messages, on the day (7, 4, 5), in three:
  - ✅ 3a: messages to a team (who read it, who is coming, replies, the run sheet), swaps, and email for requests, messages and swaps (`serving-teams.html` 2, 3, 4). Shipped in 1.19.43 (D55). Email needs the church's email service key (Resend or the same API) as a Supabase secret; WhatsApp needs a WhatsApp Business account. Both are the owner's to set up.
  - ✅ 3b: planning a month (who has checked their away days, asking and reminding, household together or apart, resting from serving, each person's calendar link) (7). Shipped in 1.19.44 (D56). "Their usual service" waits for a church with more than one Sunday service to say how they'd mark it.
  - ✅ 3c: on the day (checking in on the phone or ticked by a leader, who isn't here yet, Message and Ask a stand-in, the booth keeping today's schedule without internet, today's serving people first at the booth's sign-in, the run sheet showing who serves) (5). Shipped in 1.19.45 (D57). The run sheet shows who serves by team; "who leads each part" waits for parts to have owners.
- ✅ Part 4: groups and moving, checklists on phones (8, 9), and the members' app (the podcast and the week's devotionals).
  - ✅ 4a: groups (All workers and Heads of department keeping up by themselves, groups made by name or whole teams, written to once) and moving between teams (dates handed back or kept until done, what was served kept, both leaders told) (8). Shipped in 1.19.46 (D58). Sharing a checklist with a group comes with 4b.
  - ✅ 4b: checklists on phones (made once by a team's leaders or for a group, ticked on the day on the phone or by a leader, can't do this one telling the leaders, who is ready) (9). Shipped in 1.19.47 (D59). The booth's own checklists stay at the booth.
  - ✅ 4c: the members' app (the podcast and the week's devotionals): mock-ups `docs/design/members-app.html` and `docs/design/sunday-week.html`, "Approved" 7 Dec 2026. Shipped in 1.19.48 (D60): the church's own page with no account (added to the home screen), this week's devotional each morning with Hear Pastor say it, sermons by their points; published from After the service once each day is checked. Live notes, WhatsApp and other languages (the mock-up's "Later") wait.

## "Proceed by the other things"

(7 Dec 2026, after the members' app, 1.19.48, merged.) Taken as: carry on with what comes next in the order approved on 5 Dec, after the members' week of devotionals: our podcast and branches, then teams from home.
- ⏳ **Our podcast and branches** (approved 3 Dec in `docs/design/where-sermons-go.html`, screens 2 and 4), built in three parts with Voice Verses Online:
  - ✅ C3a, our podcast: kept by Voice Verses Online for a church with no podcast, its feed for Apple Podcasts, Spotify, YouTube Music and Amazon Music (each added once, with its steps), its cover and words, sent from After the service like any other place. Shipped in 1.19.49 (D61): Settings → Podcast → Our podcast (screen 4), published at once or waiting for an admin to approve, Take it off. Needs the owner to deploy the `feed` function (`supabase/README.md` step 10). Bring my old episodes (screen 4) comes with C3c.
  - ✅ C3b, branches: where each branch's sermons go (one podcast for the whole church, each its own, or some of each), a branch's sermon waiting for the main church to approve, and as many branches as the licence allows. Shipped in 1.19.50 (D62): the branches and This booth is at in Settings → Voice Verses Online, Where each branch’s sermons go in Settings → Podcast (screen 2), each booth following its branch by itself, the licence's limit set by the owner (`supabase/README.md` step 11).
  - ⏳ C3c, bringing a podcast's old episodes over from another host. Mock-up `docs/design/bring-old-episodes.html` (7 Dec 2026: the link, which ones and their sound, bringing them over, moving the listeners) waiting for the owner's yes.
- ⏳ **Teams from home** ("My team"): a team that sends things to the booth (the choir its songs, announcements their slides and videos) sends them from the phone before a deadline; the booth accepts each one, or says why not. Mock-up made: `docs/design/teams-from-home.html` (1 My team on the phone, 2 At the booth, 3 What and by when). Waiting for the owner's yes.

