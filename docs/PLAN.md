# The plan: every feature, in the order we build it (3 Dec 2026)

The owner's own requests are marked ★. Each release gets a mock-up first, the owner's yes, then it ships with its checks and tests. Things only the owner can do run alongside (bottom of the page). Requests found in earlier messages that were never written down are added here as they are recovered.

## Stage 1: ready to sell (first)
1. ★ **After the service, part 1.** The sermon recorded from the booth's own sound, trimmed from the first words to the closing prayer; the transcript with times; the notes (points, every verse used, key quotes); the podcast episode and its feed. No AI needed. Mock-up made: `docs/design/after-the-service.html`.
2. ★ **After the service, part 2, with Help from AI.** The 7-day devotional for members, the summary, small-group questions, quote cards and short clips; the pastor checks every word before it goes out. Help from AI: Claude, OpenAI, or a model on the church's own computer (Ollama, LM Studio), every one optional; the same Help from AI gives the preacher Ideas while writing (scriptures, points, slides, pictures), and the preacher's sermons take presentations made elsewhere (PowerPoint, PDF, Word). The podcast goes to the church's own podcast host (Buzzsprout for CCCG).
3. ★ **The run sheet on any screen** (in the building): ON AIR on the part now with its countdown, parts burned off when done, what's next and who's on, the service clock, ahead or behind; on a TV's browser by QR code or address, a screen plugged into a computer, or team members' phones ("You're on next"). Mock-up made: `docs/design/church-online.html`.
4. **Never lose a service.** Autosave, back on the same slide within seconds after a crash, and undo everywhere.
5. **Switching made easy.** Open ProPresenter and EasyWorship libraries and files (songs, services, media).
6. ★ **Plans, the download page and the private code.** Basic free and Church paid yearly, unlocked in the app and checked offline, a month's grace, a set number of computers per church, gift a plan to another church; the public download page; updates for everyone. Mock-up made: `docs/design/plans-and-downloads.html`.

## Stage 2: every member, every team
7. ★ **Voice Verses Online and teams from anywhere.** One small online service the booth syncs with when it has internet (never needed to run a service). The admin invites people by WhatsApp or email and gives each a role (choir, announcements, media, preacher, booth); each adds their part to a service from their own phone or laptop at home, before the deadline, with a reminder; it arrives in the booth's inbox to accept and is kept on the booth computer. The preacher's sermons sync from home the same way. The run sheet from home through the church's link. Mock-up made: `docs/design/church-online.html`.
8. ★ **Members' phones during the service.** A QR code on the screen: the verse in each member's own Bible and language, the song words in large print, the points, their notes and highlights, giving and the connect card at the right moment. On the church Wi-Fi with no internet.
9. ★ **Members' phones all week, with or without a church app.** The sermon, its podcast, the notes and their highlights, and the devotional one day each morning: sent into the church's own app (the CCCG Dashboard both ways: services in, sermons out); for churches with no app or podcast, Voice Verses keeps the church's own page that installs on any phone like an app, the podcast feed (Apple Podcasts, Spotify), and the devotional by WhatsApp, email or a phone notification (part of the paid plan).
10. **CCLI reporting done for the church.** Every song shown counted; the report ready to send.

## Stage 3: around the world
11. **Captions and translation** on the stream and on members' phones.
12. **Many languages.** Listening and Bibles in Yoruba, Igbo, Hausa, Pidgin, French, Spanish, Portuguese and more.
13. **Bilingual and interpreted services**, side by side, never shown twice.

## Stage 4: the service runs itself
14. ★ **spirit runs the order of service** (mock-up waiting: `docs/design/spirit-whole-service/`): gets the service ready, moves on when a part's time is up, the next song when the singing ends, the logo when unsure ("Has … started?").
15. **The second service on autopilot**, from what the first one learned.
16. **A phone remote for the operator**, and voice commands ("show the logo", "clear", "next song").

## Stage 5: on the screens
17. **Layers and props**: the speaker's name, a logo bug, each cleared on its own; a count-up timer and a service clock.
18. **The stage monitor**: a layout editor and the preacher's pace ("Point 3 of 4, on track to finish 12:14").
19. **Slides and media**: announcement and walk-in loops, video controls, audio playlists, a reflow editor, long verses split by themselves.
20. **Light mode**, and the designer restyled.

## Stage 6: more
21. ★ **The iPad app** for the preacher, with Listen with this iPad (needs the Apple Developer membership).
22. **Bible maps, word studies and family trees** on cue; a record of everything shown and why; practice with scores; the ProPresenter lesson.
23. **Several operators and campuses** sharing libraries.

## Not building
Streaming, cameras and NDI input (OBS, vMix and the switcher do these well); MIDI and OSC; overlays timed to the stream delay.

## Built already (for the record)
Listening and verse detection offline with the 99% rule, following a reading, quotes, paraphrases and stories; songs that follow the singers; services, songs, slides, media, Bibles (several, free ones in one click, Bible files); projector, stream lower third and stage monitor, NDI, DeckLink, ProPresenter three ways; spirit with cues and the trust ladder; Planning Center; Stream Deck and the open API; device control; the preacher's app (sermons, the pulpit, their microphone, QR pairing); Training with a spoken guide; the booth check; Set up your booth; updates in the app.

## Only the owner can do (alongside)
- Publish a release (none since 1.19.13).
- Say yes (or changes) to the mock-ups: after the service, plans and downloads, spirit's whole service.
- The CCCG Dashboard: its developers or documentation (for stage 2).
- The selling checklist (below).
- When ready: the Apple Developer membership (the iPad app, signed Mac installers) and a Windows signing certificate.

## Getting ready to sell on a page (owner's checklist)
1. **Decide who sells it**: the church, or a company set up for it (ask the church's accountant; a company keeps the church's accounts simple). Open a business bank account in its name.
2. **The name**: check nobody owns "Voice Verses" (a trademark search in your country, and the US, UK and EU), and buy the web address (for example voiceverses.app or voiceverses.com) before telling anyone.
3. **An email for support**: for example support@ the web address.
4. **Prices**: confirm the plans (Basic free with limited listening; Church yearly, with a number of computers) and the price, with lower prices for poorer countries.
5. **Words for the page** (Claude can draft them; a lawyer should read the legal ones): terms of use, a privacy policy (the sound stays on the church's computer; what members' phones keep), a refund policy. Payment companies require all three, and prices, on the page before they approve a seller.
6. **Proof**: three to five churches using it to say a sentence each, with their name; a two-minute film of a real Sunday (with the preacher's permission); the user guide's pictures already exist.
7. **Accounts**, in this order: a GitHub public repository for the downloads (Claude makes the page and sets the build to publish there); the payment company (Paddle: it checks the business, the page and the policies, which can take days); a free Cloudflare account for the licence service.
8. **Later, for trust**: signed installers (the Apple Developer membership as an organisation needs a D-U-N-S number, free, which takes a week or two to get; and a Windows signing certificate).
