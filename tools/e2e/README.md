# Desktop end-to-end checks

These scripts drive the real Electron app with Playwright. Build the renderer first, then run each script under Xvfb on Linux (on a Mac, run with `node` directly).

```sh
ELECTRON_BUILD=true npx vite build
xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/smoke.cjs     # outputs, screen shapes, settings (~30 s)
xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/screens.cjs   # Settings → Screens with a faked second display
xvfb-run -a node tools/e2e/transitions.cjs   # moving backgrounds, transitions, the designer and the backgrounds gallery
xvfb-run -a node tools/e2e/starters.cjs      # starter looks, themes, colour teams, orders of service, countdowns
xvfb-run -a node tools/e2e/microphone.cjs [/tmp/vv-e2e/worship.wav]   # Settings → Listening: sound check, channel, input found again by name
xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/booth-setup.cjs [/tmp/vv-e2e/moments.wav]   # Set up your booth on a new computer, and the demo in practice (nothing reaches the room)
xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/training.cjs   # Training: Show me / Let me try Your first Sunday, the booth check lesson, the narrated demo
xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/propresenter-routes.cjs   # ProPresenter's three ways: linked-text files, NDI, message; nothing in practice
xvfb-run -a node tools/e2e/samples.cjs        # fresh install: samples, welcome view, the demo, every page photographed
xvfb-run -a node tools/e2e/alerts.cjs         # alerts: projector, stage only, clearing, hiding by itself
xvfb-run -a node tools/e2e/pages.cjs         # every page renders without errors (screenshots)
xvfb-run -a node tools/e2e/planning-center.cjs # Planning Center against a stand-in: connect, plans as services, a change by itself, waiting in the last hour, Add its words, When I choose
# Spoken sermon through the built-in engine (needs `npm run models` and Piper TTS):
#   pip install piper-tts, and the voice en_US-lessac-medium (.onnx and .onnx.json) from huggingface.co/rhasspy/piper-voices
#   Make every recording with that voice: another voice is misheard ("go to the bridge" → "over the bridge"),
#   and the spoken tests then fail for the recording, not the app (LESSONS "The spoken tests failed").
python3 tools/e2e/make-sermon-audio.py path/to/en_US-lessac-medium.onnx /tmp/vv-e2e/sermon.wav
xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/sermon.cjs auto     # or: preview
python3 tools/e2e/make-worship-audio.py path/to/en_US-lessac-medium.onnx /tmp/vv-e2e/worship.wav
xvfb-run -a node tools/e2e/worship.cjs     # Predictive Next, the leader's cues, spontaneous worship (~2 min)
xvfb-run -a node tools/e2e/live-slides.cjs # slides strip and grid, Goes live / Waits in Next, Quick edit, part countdowns, translation switch, two services, Move on by time
python tools/e2e/make-sermon-audio.py /path/to/en_US-lessac-medium.onnx /tmp/vv-e2e/chapter.wav chapter
xvfb-run -a node tools/e2e/chapter.cjs     # a chapter alone waits for its verse, "verse 6", a story offered, the suggestion list
xvfb-run -a node tools/e2e/decklink.cjs    # DeckLink SDI out with a pretend card, through the picture of the room: frames reach the port, formats, where each output goes, test colours
python tools/e2e/make-sermon-audio.py /path/to/en_US-lessac-medium.onnx /tmp/vv-e2e/moments.wav moments
xvfb-run -a node tools/e2e/moments.cjs     # "let us pray" puts Prayer in Next, sermon points become slides in Next, nothing on screen by itself; off: nothing moves
python tools/e2e/make-sermon-audio.py /path/to/en_US-lessac-medium.onnx /tmp/vv-e2e/spirit.wav spirit
xvfb-run -a node tools/e2e/spirit.cjs      # spirit: a taught cue gets its part ready in Next, Not this → Wrong part remembered, a Hands-free cue goes live after its countdown, a manual pick observed, spirit noticed → Make it a cue
xvfb-run -a node tools/e2e/spirit-moves.cjs # spirit for the whole service: the strip, the countdown into Welcome, the next song and Not this, Pause, a Hands-free move, What spirit does, How it went and Just this once
xvfb-run -a node tools/e2e/listening-load.cjs # listening stays light with a week of spirit's learning: few saves, live results keep coming, the window rarely busy; prints CPU to compare versions
xvfb-run -a node tools/e2e/templates.cjs    # service templates: a ready-made order per type, Make it a template, Use for a day, a template for the church's own type from a service, Save as a template
xvfb-run -a node tools/e2e/ndi.cjs         # NDI® out: a receiver gets the projector (full HD) and the lower third (see-through); needs VOICE_VERSES_NDI_LIB=/path/to/libndi (from NDI's SDK, never committed), else checks the runtime message
xvfb-run -a node tools/e2e/features-booth.cjs # Settings: Features presets and switches, the booth check light, page and Fix buttons, a screen chosen in the room, ProPresenter searched for, a warning when a screen is unplugged
node tools/e2e/mock-ollama.cjs &                                           # fake Ollama for AI slide tests
```

Each script prints a `PASS` or `FAIL` line for each check and exits non-zero on failure. Screenshots and profiles go to `$E2E_OUT` (default `/tmp/vv-e2e`).

`lib.cjs` has the helpers:
- `launch(name, { audio, firstRun })` starts the app with a fresh profile and, optionally, a fake microphone playing a WAV. A fresh profile is a new booth, where Set up your booth opens by itself; `launch` closes it (marked "Finish later") unless `firstRun: true`.
- `plugInSecondDisplay(app)` fakes a second display, because Xvfb can't.
- `showVerse(win, verse)` puts a verse on screen without speech.
- `seedMedia(win, items)` adds songs or pictures to IndexedDB.
- `stageSize(page)` reads an output's stage size.

Add a script, or a check to an existing one, for every user-visible feature.
