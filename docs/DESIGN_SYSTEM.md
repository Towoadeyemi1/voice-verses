# Design system (design 3)

**Latest: design 4** ([`design/live-redesign-v4.html`](design/live-redesign-v4.html)) refines design 3 after the owner said it "can be better aesthetically and looking very clean, intuitive and very easy to use". The changes:
- One pattern everywhere: the current item large, with the next one faded below it.
- A tinted timeline, with only the current part solid.
- A single status capsule in place of six toolbar buttons.
- One suggestion at a time.
- Take as a quiet raised graphite button, with a green arrow when Next is ready. The owner rejected it in the team colour (yellow).
- The other screens shown as chips.
- The layout follows the window size by itself, with no Laptop or 45″ switch.

Where design 4 differs from the rules below, design 4 wins. The owner approved it ("Proceed"), and it is built into the live screen in 1.4.0; `PRODUCT_SPEC.md` §8 lists the components.

The earlier reference mock-up is [`design/live-redesign-v3.html`](design/live-redesign-v3.html). It is interactive and covers before the service, worship, preaching, light, dark, colour teams and an ultrawide monitor. Designs 1 and 2 were rejected. They are not kept in the repository, because they quoted copyrighted worship lyrics and the repository is public (churches can of course use those songs in the app under their CCLI licence); their lessons are in `LESSONS.md` → Design.

## What the owner asked for (non-negotiable)

- It must look like an Apple-designed app and be far easier than ProPresenter.
- **Colourful, never monochrome. Never stark white.**
- Fills the whole window and any monitor, including 45″ ultrawide.
- The order of service scrolls horizontally.
- One obvious way to do the main job.

## Research behind it (October 2026)

| Source | Finding | Rule it gave us |
| --- | --- | --- |
| ProPresenter | Mode toolbar (Show, Edit, Reflow, Bible, and more), 7 separate Clear buttons; reviewers report a steep curve for volunteers and most features unused | One screen, no modes. One Clear (Esc), with the layers behind a menu |
| ATEM, vMix tally | Red = on air (program), green = next (preview). Operators misread when only a header is coloured | Full red and green **frames** plus the words ON AIR and NEXT. One **Take** between them |
| Linear 2026 refresh | "Don't compete for attention you haven't earned"; "structure should be felt, not seen"; warmer greys; dimmed sidebar | Few borders. Separate areas by space and light. Warm graphite greys, and the library as a quiet rail |
| Final Cut Pro, Logic | Fixed regions on one screen; the viewer is the hero; areas are shown or hidden, never floating | Fixed layout, the same every Sunday. On wide monitors the library opens as a column |
| Liquid Glass (macOS Tahoe) | Content-first material, but readability suffers over busy content | Glass only on the toolbar and the ⌘K palette. Reading surfaces are solid |
| FreeShow, EasyWorship | Clean but "less guided" | Next is always filled with the app's best guess, so the only decision is Take or not |

## Layout of the live screen (1600×1000 at its base size)

1. **Toolbar (52px, glass):**
   - Window controls, then the service name and date.
   - A centred ⌘K command field.
   - Mic status with a live level meter.
   - Auto / Ask, ♪ Song, and screens status.
2. **Timeline (96px):**
   - The order of service, with width proportional to minutes.
   - Each part is a solid colour by kind. Past parts are desaturated; the current part has a white ring and a progress fill.
   - A red playhead with the time.
   - On the right: the clock and status, with "ends 11:41" in orange when running over.
   - Scrolls sideways.
3. **Body**, three columns:
   - **Library rail:** 60px of icons on a laptop, or a 320px column on an ultrawide.
   - **Now pane:**
     - Scripture: the passage header, verse chips, and the verse in a large serif (52px) with the current word lit; Next appears below it in italics.
     - Song: the song's sections as tiles, with On Air framed red, Next framed green, and the sung line lit.
   - **Screens column** (532px; 640px on an ultrawide):
     - ON AIR monitor (red frame and glow).
     - **Take next** (Space): full width, 54px, ink on paper.
     - NEXT monitor (green frame).
     - A row of small outputs (stream lower third composited over a camera, stage monitor, lobby), each with a tally dot.
4. **Assistant lane**, at the bottom of the Now pane:
   - "Heard" with the words heard and any reference recognised as a chip.
   - Three suggestion cards, each with a **confidence ring**: green ≥ 90%, accent ≥ 60%, grey below. Click a card to put it in Next.

Monitors take the projector's shape (`usePreviewStage('projection')`). The output windows themselves follow the screen shape (`docs/PRODUCT_SPEC.md` §5).

## Tokens

```css
/* Light ("warm paper") */
--page: #efebe5; --win: #f7f4ef; --surface: #ffffff; --sunken: #ebe6de;
--ink: #1d1b20; --ink-2: #5d5862; --ink-3: #96909b; --line: rgba(40,30,50,.08);
--glass: rgba(250,247,242,.72);
/* Dark ("warm graphite"), the default in the booth */
--page: #0e0d10; --win: #161518; --surface: #1f1d22; --sunken: #121114;
--ink: #f4f1f6; --ink-2: #b2abb7; --ink-3: #9d97a3; --line: rgba(255,245,255,.07); /* ink-3 was #78727e (3.6:1), 1.19.19 */
--glass: rgba(30,28,34,.7);
/* Meaning (both themes) */
--air: #ff3b30 / #ff453a (dark);   /* ON AIR */
--next: #1fb954 / #30d158 (dark);  /* NEXT */
--accent: the colour team's main colour; --accent-soft: the same at about 16% alpha
/* Words on a meaning colour get their own value, separate from the fill (1.19.19) */
--live-fill: hsl(3 80% 48%);       /* white words on red ("Live · V1"): 4.9:1; --live stays for frames and dots */
/* Next badges carry black words on --next (7:1 and more) */
/* The app's shadcn greys: --muted-foreground hsl(270 5% 66%) (was 62%), 4.5:1 on every surface */
```

- **Parts of the service** (gradient `c1 → c2` at 135°):
  - Before: slate `#64748b → #334155`
  - Welcome: orange `#fb923c → #ea580c`
  - Worship: violet `#a78bfa → #7c3aed`
  - Prayer: teal `#2dd4bf → #0d9488`
  - Notices: amber `#fbbf24 → #d97706`
  - Word: blue `#60a5fa → #2563eb`
  - Response: rose `#fb7185 → #e11d48`
  - Giving: green `#4ade80 → #16a34a`
  - Close: indigo `#818cf8 → #4f46e5`
- **Ambient light:** two large radial gradients use the live slide's two main colours behind the whole window. Opacity is 0.14 in light and 0.32 in dark, with a 1.2 s transition when the slide changes. This is where the app gets its colour.
- **Type:**
  - UI: `-apple-system, "SF Pro Text", Figtree, "Segoe UI Variable", system-ui`. Bundle Figtree for Windows.
  - Display: SF Pro Display or Figtree, at weight 700 with -0.02em tracking.
  - Scripture and lyrics: `Newsreader, "New York", "Iowan Old Style", Georgia`.
  - Use tabular numbers for times.
- **Radius:** 16 for the window, 14 for cards and Take, 12 for monitors, 9–10 for controls, and pills fully round.
- **Shadow:** only on what floats (the window, the palette, a card on hover) and the ON AIR glow.

## Rules

1. Colour means something:
   - Red and green are only ever On Air and Next.
   - The accent (colour team) marks selection and the app's actions.
   - Service-part colours appear only on the timeline and its chips.
2. Every state shows its words too (ON AIR, NEXT, "Following the reader", "waiting for Take"), not just colour.
3. One primary action is visible: **Take**. Clear is secondary. Everything else is in ⌘K or a menu.
4. The same thing stays in the same place every Sunday. Nothing floats or rearranges itself.
5. Text sizes: at least 13px for UI, 14px for body text, 52px for scripture in the Now pane, and 11px uppercase with letter spacing for small labels.
6. Click targets are at least 36px tall. Keyboard: Space = Take, Esc = Clear, ⌘K = command, ←/→ = previous/next, number keys pick a verse chip.
7. Light mode is warm paper, not white. The monitors always stay dark, because they show screens.
8. **Wide screens:** extra width goes to the library column and bigger monitors, never to longer lines of reading text (cap at 36ch).
9. Motion is short (150–300 ms) and meaningful: the word highlight, a crossfade on Take, the playhead. Respect `prefers-reduced-motion`.
10. Glass only on the toolbar and the palette.
11. **On the screens (outputs), motion serves the words.** Moving backgrounds are slow (cycles of 12–90 s), soft and dark enough under text, with a vignette; speed 0 makes them still. Transitions are short (0.5 s by default). Small thumbnails stand still, and so do the slide strip and grid and the Settings previews (`<StillMotion>`, 1.16.0). Live and Next always move, so the operator sees what the room will see (the owner: Next must stay a true preview). The operator's UI rule 9 (150–300 ms) is for the app itself, not the projector.
12. **Every word readable (1.19.19, FOUNDATION §5).** Every piece of text reaches 4.5:1 against the real pixels behind it (3:1 for text 24px and up, or 18.66px bold, and for a lone symbol), measured on every screen at 1440 × 900 and 2560 × 1440 by `tools/e2e/contrast.cjs`; `tools/checks/contrast-tokens.mjs` (CI check 14) stops the fixed colours from going back. So:
    - A colour that carries words has its own value, separate from the fill it is named after (`--live-fill` for white words on red).
    - Things that are past, off or coming later are **quieter by colour, never by fading**: grey words (`--s-ink-3`, `--muted-foreground`) and a fainter tint, not `opacity` on the words. Past parts on the timeline keep readable times.
    - Words on a picture of a screen (the monitors, the screen tiles) are at least 70% white.
    - Disabled controls are exempt; past or secondary information is not.
13. **The stage monitor is read from the platform (1.19.21, D39, `docs/design/stage-monitor.html`).** What is on is named once, at the top (red NOW, what it is, its part); the words fill the rest; Next runs along the bottom on a faint band (never a bright panel), named by its part (Verse 2, the next reading) in 46–56 px with its first two lines, and carries on into the next part of the service. Red NOW and green NEXT keep their words, as on the live screen. It is designed at 1920 × 1080 and scaled to the TV; sizes follow about 1 cm of letter height per 1.5 m of distance.
14. **Cards never blend into the page (1.19.23, approved mock-up `docs/design/cards-and-states.html`).** In the dark theme cards already stand apart (their own surface and a hairline), so they stay as they are. In the light theme (warm paper, when it is built), every card or grouped list that holds content gets a 1.5 px edge of the accent at about 30% and a soft layered shadow; inside a card there are still no borders and no boxes in boxes.
15. **Every state in words (1.19.23, same mock-up; parts in `src/components/states.tsx`).** Whatever loads, can be empty or can go wrong shows it, in plain words:
    - **Loading** (`Loading`): the shape of what is coming, announced as busy, still under reduced motion. Never "empty" or "Nothing planned" while it loads.
    - **Empty** (`Empty`): one line on what will be here, and the one action that fills it ("No songs yet", Add a song).
    - **A problem** (`Problem` in place of what didn't load; `ProblemBanner` above what did): what went wrong, what to do, and the button that does it (Try again, Add another file). A problem stays on the page until it is dealt with or closed; a message in the corner is only for things that went right.
    - **A field that's wrong**: the problem in words right under it, once the field is left or the form is sent, not while typing (`lib/addressCheck.ts` for addresses and ports).
    - **Long names**: two lines before they are shortened, the whole name when pointed at.
    - A storage read that fails says so: it is never shown, or saved over, as an empty list.

## Settings and other settings-like pages (1.14.0)

Approved mock-up: [`design/settings-redesign.html`](design/settings-redesign.html). Built from `src/components/settings/kit.tsx` and `settings.css` (scoped to `.vvs`); use these parts for any new setting.
- A large sheet over the live screen (not a small dialog). Sidebar of 28px icon squares, each a two-colour gradient, grouped with 11px uppercase labels; the selected item is tinted in the team colour.
- The booth check sits at the top of the sidebar as a ring and a sentence.
- Each page opens with a picture of the real thing when there is one: the room of screens with live previews, ProPresenter's status card, the preset cards.
- Settings are **grouped rows** on one soft surface: an icon square or status mark, a bold title, one plain sentence, the control on the right. Hairlines start after the icon. No cards inside cards, no borders.
- Switches are the team colour when on. Choices of 2–4 are a segmented control; choices that need a sentence each are cards with a 2px team-colour ring when chosen.
- Buttons: quiet fill by default; `soft` (team tint) for a row's fix or main action; `primary` (solid team colour) only for the one confirming action in a small form. **Never a full-width stark white button.**
- Status: a grey tick when fine, amber when it needs looking at, with words. Red and green stay reserved for On Air and Next.
- Older components shown inside a page are brought into line by `settings.css` (fields fill, cards become surfaces, the white default button becomes quiet); rewrite them with the kit when touched.

## spirit (1.17.0)

Approved mock-up: [`design/spirit.html`](design/spirit.html). Parts: `components/spirit/SpiritOrb.tsx`, `settings/SpiritPage.tsx`, `settings/CuesPage.tsx`, `sp-` classes in `settings.css`.
- spirit has one sign: a small warm orb (gold to rose) that breathes slowly (still with reduced motion). It marks everything spirit did or suggests: the sidebar group, the "Not this" button beside Next, the noticed cards, toasts. It never uses red or green.
- "How much spirit does" is three cards (Off, Ready in Next, Hands-free) with a row of steps; a cue's trust is a small segmented control, with Hands-free locked ("6 of 10") until earned.
- Teaching is a sentence with slots to fill ("When the preacher says ___ get ___ ready."), not a form.
- A cue's record is 10 small dots: filled right, amber-striped corrected, empty not yet. The last service is one bar of the service from start to end, with a legend in words.
- Corrections are one tap, in the volunteer's words: Wrong part, Not now, Never for these words.

- "What spirit will do next" (1.18.0) is one quiet row under the order of service: the orb pill with the type of service, up to three soft chips ("Welcome · when the countdown ends · Ready in Next"; Hands-free in the gold), and Pause on the right. Paused, it says so in words. It never uses red or green.
- How it went is a dialog, not a page: a ring with spirit's moves of all, one sentence, the run bar with its legend, corrections with Just this once, and the gold Make it Hands-free.

## Set up your booth and practice (1.19.0)

Approved mock-up: [`design/training/`](design/training/) (`SetUp.dc.html`). Parts: `components/booth-setup/BoothSetup.tsx`, `bs-` classes in `settings.css`.
- A sheet over the live screen in the Settings look: a small uppercase kicker in the team colour ("Set up your booth · 2 of 4 confirmed"), a large title, one short line, a row of four progress bars, "Finish later" as a quiet button.
- One card per thing found, two by two. The card to check now has a 2px team-colour ring and the pill "Check this one"; confirmed cards say "✓ Confirmed" in grey; the rest "To check". Each card says what was found in one sentence, then Looks right (solid team colour: the one confirming action), then quieter choices.
- Screens are tiles with the number Identify screens shows; sound has a meter in the team colour (green stays for Next).
- **Practice** is a violet striped band along the bottom of the live screen with its words ("Practice: nothing goes to the projector, stream, stage or ProPresenter") and End practice; Live is titled "Live in practice". The ProPresenter lesson (Training, later) has a red band instead, because it uses ProPresenter for real.

## Training and the guide (1.19.1)

Approved mock-up: [`design/training/`](design/training/) (`Main`, `ShowMe`, `TryIt`). Parts: `pages/Training.tsx` (`tr-` classes in `settings.css`), `components/guide/` (`guide.css`).
- The guide never moves the app around: it dims everything but one control, rings it in the team colour, and a white arrow pointer glides to it and taps (an accent ripple). Motion is still with reduced motion.
- The card says one short line in 19px bold; the reason is behind "Why?"; what happened is a ✓ line in the team colour (not green: green is Next); a wrong click is an amber note that names what was clicked, never a telling-off.
- The card sits beside what it is about, never over it.
- The voice is on by default with a speaker button to turn it off; the words are always on the card too.

## Building it into the app

- Put the tokens in `src/index.css` as CSS variables, keeping shadcn's names mapped: `--background` = `--win`, `--card` = `--surface`, `--primary` = `--accent`. Dark should be the default, with a light option.
- Live screen components (replace `LiveWorkspace` panels):
  - `ServiceTimeline`, `ToolbarStatus`, `NowPane` (`ReadingNow` and `SongNow`).
  - `AssistantLane` (Heard plus `SuggestionCard` with `ConfidenceRing`).
  - `ScreensColumn` (`MonitorFrame`, `TakeButton`, `OutputTally`).
  - `CommandPalette` (⌘K).
- Reuse the existing logic: `useLive`, the detection controller callbacks, `OutputContent` and `ScaledStage` for the monitors, `usePreviewStage`, and colour teams for the accent.
- Then restyle the Service, Media, Templates and Settings pages with the same tokens. Those pages are documents, so use the paper and graphite surfaces with section headers, not dashboards.
