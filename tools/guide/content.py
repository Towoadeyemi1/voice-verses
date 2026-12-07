import re
# The user guide's words. build.py turns them into docs/user-guide/README.md and index.html.
# Each figure's numbered steps match the numbered markers in its picture (tools/guide/capture.cjs).
# Plain words, from the volunteer's side of the screen. "spirit" always has a small s.

TITLE = "Voice Verses Guide"
SUBTITLE = "How to use every part of Voice Verses, step by step. The numbers in each picture match the numbered steps under it."
VERSION = "1.19.3"

SECTIONS = [
    {
        "id": "start",
        "title": "Before you start",
        "intro": "Voice Verses listens to the preacher and puts the right Bible verse on your screens by itself. It also runs songs, slides, pictures, videos, countdowns and the order of service.",
        "points": [
            "Use the **desktop app** in church (Mac or Windows). It is one download: listening, the Bibles (KJV, WEB, ASV) and the screens all work without the internet.",
            "**Red always means Live** (what the room sees now). **Green always means Next** (what goes up when you press Take).",
            "Not sure? Nothing you try in **Training** reaches the room. See [Training](#training).",
        ],
    },
    {
        "id": "setup",
        "title": "1. Set up your booth (the first time)",
        "intro": "The first time Voice Verses opens on a computer, it looks for your microphone, screens and ProPresenter, and asks you to check each one. It takes about five minutes.",
        "figures": [
            {
                "img": "setup-1-found",
                "caption": "Set up your booth: what Voice Verses found",
                "steps": [
                    "**The preacher’s microphone.** Voice Verses listens to every input and picks the one with sound. Ask someone to speak into the pulpit microphone; the bar moves.",
                    "Press **Looks right** if it found the right one. Press **Listen again** to look again, or **Change** to pick the input and the desk channel yourself (for example the channel called APOSTLE).",
                    "**Screens.** Each output (projector, stream lower third, stage) shows the number of the screen it goes to. Press **Identify screens** to put a big number on every screen in the room, then **Looks right**.",
                    "**ProPresenter.** If you use it, Voice Verses finds it on this computer or the network: press **Yes, that’s it**. This only remembers where it is; it does not start sending anything. If you don’t use ProPresenter, press **We don’t use ProPresenter**.",
                    "**Your services.** Tick the services your church holds (Sunday service, Midweek, Friday Night Prayers…). Each one gets a ready-made order of service. Press **Looks right**.",
                    "**Try the demo** plays a two-minute practice sermon, explained step by step. Nothing reaches the room.",
                    "**Finish later** closes it. You can open it again any time from Settings → Booth check → **Set up your booth**.",
                    "Is this the preacher’s own laptop, for writing and preaching sermons? Choose **Preparing and preaching instead?** under the heading. See [Sermons and the pulpit](#sermons).",
                ],
            },
            {
                "img": "setup-2-confirmed",
                "caption": "All four confirmed",
                "steps": ["**Try the demo** to see Voice Verses at work.", "**Done** takes you to the live screen."],
            },
        ],
    },
    {
        "id": "live",
        "title": "2. The live screen at a glance",
        "intro": "Everything for the service happens on this one screen. It is the same every Sunday.",
        "figures": [
            {
                "img": "live-1-tour",
                "caption": "The live screen",
                "steps": [
                    "**The service.** Click its name for the other pages (Plan services, Media, Looks, Screens, Training, Settings).",
                    "**Start listening.** Voice Verses starts hearing the preacher. While it listens, a level meter moves and **Mute** stops it hearing for a moment.",
                    "**Auto / Ask first.** *Auto*: a verse the preacher says outright goes straight up. *Ask first*: it waits in Next until you press Take.",
                    "**Booth check.** *Ready* (grey tick) or *n to check* (amber). Click it to see what needs a look.",
                    "**Search** (⌘K on a Mac, Ctrl+K on Windows): a verse, a song, a part of the service or an action.",
                    "**Settings** (the gear).",
                    "**The order of service.** Each part is as wide as its time. Click a part to load it.",
                    "**spirit** shows what it will get ready next. **Pause** (or the P key) stops it doing anything by itself.",
                    "**When I pick a slide:** *Goes live* shows it at once; *Waits in Next* (the usual choice) puts it in Next first.",
                    "**Live** (red): what the room sees now. The switch beside it shows the projector only, or **every screen** (projector, stream lower third, stage monitor) at once; click a small one to make it big.",
                    "**Take** (Space bar): puts Next on the screens.",
                    "**Next** (green): what goes up when you press Take.",
                ],
            },
            {
                "img": "live-2-welcome",
                "caption": "Before anything is on the screens",
                "steps": [
                    "**Start listening** when the service begins.",
                    "**Watch the demo**: a two-minute sermon and hymn, explained aloud with a pointer.",
                    "**Find a verse, song or item** opens Search.",
                    "**Training**: short lessons on these real screens.",
                    "**Today’s order**: click any part to load its slides.",
                    "**Show a verse**: quick buttons for well-known verses.",
                ],
            },
        ],
    },
    {
        "id": "demo",
        "title": "3. Watch the demo",
        "intro": "The demo plays a short sermon and a hymn through the real listening engine. A voice says what is happening, and a pointer shows where.",
        "figures": [
            {
                "img": "demo-1-heard",
                "caption": "The demo explains each step",
                "steps": [
                    "**The card** says what is happening; the same words are spoken. The speaker button turns the voice off.",
                    "**Stop the demo** ends it at any time.",
                ],
            },
            {
                "img": "demo-2-reading",
                "caption": "Following the reading",
                "steps": [
                    "**The verse being read**, large, with the word being read underlined.",
                    "**Heard**: the last words Voice Verses heard.",
                    "**Live**: the verse went up because the preacher said “John chapter 3 verse 16”.",
                    "**Next**: the following verse is ready, in case the preacher reads on. It goes up when this verse ends.",
                ],
            },
        ],
    },
    {
        "id": "verse",
        "title": "4. Put a verse on the screens yourself",
        "intro": "Three steps: find it, check it in Next, press Take.",
        "figures": [
            {
                "img": "verse-1-search",
                "caption": "Search",
                "steps": [
                    "Press **⌘K** (Ctrl+K on Windows), or click the magnifying glass. Type the verse: *John 3:16*, *Psalm 23*, *Romans 8:28-39*.",
                    "Press **Return**, or click **Show John 3:16**.",
                ],
            },
            {
                "img": "verse-2-next",
                "caption": "The verse waits in Next",
                "steps": [
                    "**Next** shows exactly how it will look on the projector.",
                    "Press **Take** (or the Space bar) to put it on the screens.",
                    "**When I pick a slide** decides whether picking goes straight to the screens (*Goes live*) or waits in Next (*Waits in Next*).",
                    "The verse also shows large here, with the rest of the chapter underneath to pick from.",
                ],
            },
            {
                "img": "verse-3-live",
                "caption": "On the screens",
                "steps": [
                    "**Live** (red) now shows John 3:16, and so does the room.",
                    "**Clear** (Esc) takes the words off the screens.",
                    "**Logo** shows the church logo on every screen.",
                    "**KJV ▾** changes the translation of everything on screen and in Next.",
                ],
            },
        ],
        "points": ["Press **→** for the next verse and **←** for the one before."],
    },
    {
        "id": "listening",
        "title": "5. Let it listen",
        "intro": "Press Start listening and the preacher does the work.",
        "points": [
            "**Said outright** (“John 3:16”, “John chapter 3 verse 16”, “Romans 8 from verse 28”): in *Auto* it goes straight up; in *Ask first* it waits in Next.",
            "**Read aloud**: each verse goes up as the reader gets to it, and the next one waits in Next.",
            "**Named without a verse** (“turn to Isaiah 53”): the chapter loads and waits until the preacher reads or names a verse.",
            "**Quoted or told in their own words**: offered as a **suggestion**. It never goes up by itself unless it is word for word (99% sure).",
            "**During songs**, press **♪ Song** so verses stay off the screen unless a reference is said outright.",
        ],
        "figures": [
            {
                "img": "demo-3-suggestion",
                "caption": "A suggestion",
                "steps": [
                    "**The ring** shows how much of the verse’s wording was heard.",
                    "**Why** it was suggested, in plain words (most of it quoted, in today’s plan, the book was mentioned…).",
                    "**Show now** puts it straight on the screens.",
                    "**Use** puts it in Next, to check first. The × dismisses it. Click the bar to see every suggestion of the last few minutes.",
                ],
            }
        ],
    },
    {
        "id": "songs",
        "title": "6. Songs and slides",
        "intro": "Songs, announcements and pictures come from the order of service.",
        "figures": [
            {
                "img": "song-1-strip",
                "caption": "Load a part of the service",
                "steps": [
                    "Click the part in the **order of service** (here, the hymn *Holy, Holy, Holy*).",
                    "Its **slides** appear along the bottom. Click one to pick it; double-click to show it at once.",
                    "The first slide waits in **Next**.",
                    "Press **Take** (Space) to show it, then Space again for each slide.",
                    "**See all slides** shows them as a grid.",
                ],
            },
            {
                "img": "song-2-live",
                "caption": "A song on the screens",
                "steps": [
                    "**Live · V1.1**: the slide on the screens, framed red.",
                    "**Next · V1.2**: the slide that comes next, framed green.",
                    "**The pencil** (Quick edit) fixes a word or changes the look, even during the service.",
                    "**♪ Song**: while the church sings, the words follow the singers, and verses stay off the screen.",
                ],
            },
            {
                "img": "song-3-quick-edit",
                "caption": "Quick edit",
                "steps": ["Change the section name, the words or the **look**, and see how the room will see it. Press **Save**. For the full designer, press **Open the full designer**."],
            },
            {
                "img": "song-4-grid",
                "caption": "Every slide as a grid",
                "steps": ["**Show the words large** goes back to the normal view."],
            },
        ],
        "points": [
            "The worship leader can call parts of the song out loud: “Verse two!”, “Back to the chorus”. Voice Verses goes there.",
            "New words that are in no song are offered as a new song, and kept as a draft afterwards.",
        ],
    },
    {
        "id": "countdowns",
        "title": "7. Countdowns and alerts",
        "intro": "Both buttons are at the top of the live screen and every other page.",
        "figures": [
            {
                "img": "tools-1-countdown",
                "caption": "Countdown",
                "steps": [
                    "**Quick start**: before the service, until the service starts, a sermon timer (stage only), and more.",
                    "**Length of time** (5 minutes) or **Until a time** (10:00).",
                    "**Message** above the numbers, such as “Service begins in”.",
                    "**Show it on**: all screens, the projector, the stage monitor or the stream; full screen or small in the corner.",
                    "**Turn yellow with** 1 minute left; **Blink** when yellow and red. It turns red at zero, and the stage shows how far over it is.",
                    "**Start**. Several countdowns can run at once, each on its own screens.",
                ],
            },
            {
                "img": "tools-2-alert",
                "caption": "Alert: a message over whatever is on screen",
                "steps": [
                    "**For the room**: nursery, children’s church, car lights, move a car, seats at the front.",
                    "**For the stage only**: five minutes, please wrap up, speak up, microphone.",
                    "Type the **child number** or number plate (or write any message).",
                    "**Show it on**: which screens.",
                    "**Hide it**: until you clear it, or after 15 seconds to 2 minutes.",
                    "**Amber** and **Blink** make it stand out. The preview shows how the projector will look; the button under it shows the alert. While one is up, the Alert button turns amber with an × to clear it.",
                ],
            },
        ],
    },
    {
        "id": "booth-check",
        "title": "8. Is everything ready?",
        "intro": "The booth check looks at the microphone, the screens, ProPresenter, the Bible and today’s service every minute.",
        "figures": [
            {
                "img": "tools-3-booth-check",
                "caption": "The booth check light",
                "steps": [
                    "**Ready** (grey tick) or **n to check** (amber). Click it.",
                    "Each check, with **Show me the fix**: the right Settings page opens with the one thing to change lit up and said in one line.",
                ],
            },
            {
                "img": "settings-1-booth",
                "caption": "Settings → Booth check",
                "steps": ["The **booth check** at the top of Settings.", "**Set up your booth** finds everything again."],
            },
            {
                "img": "tools-4-show-me-the-fix",
                "caption": "Show me the fix",
                "steps": ["The one thing to change, lit up on the right page.", "What to do, in one line (also said aloud). Listening carries on; **Esc** goes back."],
            },
        ],
        "points": [
            "During the service, a problem (a screen unplugged, no sound for 20 seconds) shows as an amber warning under the top bar, with **Show me the fix** and **Not now**.",
            "Listening carries on while you fix it. When the check passes you see a tick, and you are back on the live screen 2 seconds later. **Esc** goes back at any time.",
            "For the microphone, **Do it for me** listens to every input and chooses the one with the preacher’s sound.",
        ],
    },
    {
        "id": "settings",
        "title": "9. Settings, page by page",
        "intro": "Open Settings with the gear. Everything saves as you change it; there is no Save button to forget.",
        "figures": [
            {
                "img": "settings-2-features",
                "caption": "Features: what Voice Verses does by itself",
                "steps": [
                    "**Features** in the sidebar.",
                    "Choose **Essentials**, **Recommended** or **Everything**.",
                    "Or switch each feature on or off. A verse said outright always goes up, whatever is off.",
                ],
            },
            {
                "img": "settings-3-listening",
                "caption": "Listening: the microphone",
                "steps": [
                    "**Listening** in the sidebar.",
                    "**Input**: the microphone or the sound desk’s USB feed.",
                    "**Sound check**: speak and the bar moves. If the desk sends many channels, click the preacher’s channel (its meter moves when they speak).",
                ],
            },
            {
                "img": "settings-4-screens",
                "caption": "Screens and outputs",
                "steps": [
                    "**Screens and outputs** in the sidebar.",
                    "**Click a screen** in the picture of the room.",
                    "Choose what it **shows**: Projector, Lower third, Stage monitor or Nothing. It opens there by itself, every time.",
                    "**Identify screens** puts a big number on every screen.",
                ],
            },
            {
                "img": "settings-5-propresenter",
                "caption": "ProPresenter (optional)",
                "steps": [
                    "**ProPresenter** in the sidebar.",
                    "**ProPresenter on your network**: press **Connect** beside yours. The **Send verses** switch at the top turns sending on or off.",
                    "**What ProPresenter shows**: its look, also on its stage screens, **Send a test verse**, **Clear it** and **Why isn’t it on the screens?**",
                    "**Not in the list?** Three steps to switch on ProPresenter’s network setting, or type its address yourself.",
                ],
            },
            {
                "img": "settings-6-bible",
                "caption": "Bible translations",
                "steps": [
                    "**Bible** in the sidebar.",
                    "**On this computer**: KJV, ASV, WEB and every Bible you added, marked Added. Always works, no internet needed.",
                    "**Free translations to add**: Berean Standard Bible, Young’s Literal, Geneva 1599, WEB British, Douay-Rheims and the Revised Version, public domain, added in one click (the desktop app downloads it once from eBible.org and checks every book is there). **Your Bibles** lists what you added, with **Remove**, and **Add a Bible file** takes a Bible in OSIS, USFX, Zefania or USFM (a file, or a .zip) or JSON. Only add a Bible your church may use: public domain, or licensed to you.",
                    "**Over the internet**: ESV, NLT and API.Bible translations (NKJV, NIV, CSB…), each with a free key from its publisher.",
                ],
            },
            {"img": "settings-7-songs", "caption": "Songs and CCLI", "steps": ["**Songs and CCLI** in the sidebar.", "Your **CCLI licence number**, shown small on each song’s first slide with its writers and copyright."]},
            {
                "img": "settings-7b-planning-center",
                "caption": "Planning Center",
                "steps": [
                    "**Planning Center** in the sidebar (desktop app). For churches that plan in Planning Center Services.",
                    "**Open the page**: Planning Center’s page for apps. Sign in, and under **Personal Access Tokens** choose **New**, called “Voice Verses”.",
                    "Paste the **Application ID** and the **Secret**.",
                    "**Connect**. Then choose which services come in (each as one of your types of service), and **By themselves** or **When I choose**. Plans come in as services with their order, songs and words, readings, notes and pictures. Changes come in by themselves until an hour before a service, then wait on the Services page for **Bring them in**. More: docs/integrations/planning-center.md.",
                ],
            },
            {"img": "settings-8-logo", "caption": "Logo", "steps": ["**Logo** in the sidebar. **Choose a picture**; a transparent PNG looks best. The Logo button shows it on every screen."]},
            {"img": "settings-9-library", "caption": "Library and backup", "steps": ["**Library and backup** in the sidebar. **Choose folder** inside iCloud Drive, Dropbox, OneDrive or Google Drive to back up your services and share them between computers."]},
        ],
    },
    {
        "id": "spirit",
        "title": "10. spirit: let it run the service",
        "intro": "spirit learns how your church runs its service, gets the next thing ready, and earns your trust one move at a time. It never puts a verse up that wasn’t said.",
        "figures": [
            {
                "img": "settings-10-spirit",
                "caption": "How spirit runs",
                "steps": [
                    "**How spirit runs** in the sidebar.",
                    "**How much spirit does**: *Off*; *Ready in Next* (it gets things ready and you press Take); *Hands-free* (only for moves that have been right 10 times in a row).",
                    "**Your last service**: what spirit got right, what you chose, what you corrected.",
                    "**What spirit knows**.",
                ],
            },
            {
                "img": "settings-11-moves",
                "caption": "What spirit does",
                "steps": ["**What spirit does** in the sidebar.", "**Spoken cues**: moments and sermon points.", "**Before and after the service**: the countdown into the next part, and more coming soon.", "**Songs**: the next song when one ends."],
            },
            {
                "img": "settings-12-cues",
                "caption": "Cues: teach spirit your church’s words",
                "steps": [
                    "**Cues** in the sidebar. At the top, fill in the sentence: *When the preacher says* “as the ushers make their way” *get* Offering *ready*, then press **Teach spirit**.",
                    "**Prayer**: the phrases spirit already knows for prayer (“let us pray”, “bow your heads”…).",
                    "**Giving**: “tithes and offerings”, “receive the offering”…",
                    "**Welcome**, and below it every other moment of the service, each with its phrases.",
                ],
            },
        ],
        "points": [
            "spirit also learns by watching: when the same words keep coming before the same part, it suggests them as a new cue.",
            "If spirit gets something wrong, press **Not this** beside Next and say why (wrong part, not now, never for these words). It remembers.",
            "**Pause** (P) on the live screen hands everything back to you at once.",
            "When listening stops, **How it went** shows spirit’s score, with **Just this once** to undo a correction.",
        ],
    },
    {
        "id": "planning",
        "title": "11. Plan your services",
        "intro": "Open **Services** from the page bar (or the service name on the live screen).",
        "figures": [
            {"img": "pages-1-services", "caption": "Services", "steps": ["The **page bar**: Live, Services, Media, Looks, Screens, Training, Settings. Pick a day in the calendar; its services show with **Edit** and **Present**. **New service** is at the top right."]},
            {
                "img": "pages-2-templates",
                "caption": "Templates and ready-made orders",
                "steps": [
                    "**New template**: your own order of service for a type of service, from a ready-made order, a service you have, or nothing.",
                    "**Ready-made orders**: one for every type of service. **Use for** the chosen day, or **Make it a template**.",
                ],
            },
            {
                "img": "pages-3-builder",
                "caption": "The service editor",
                "steps": [
                    "**Type of service** (Sunday service, Communion Sunday, Friday Night Prayers…). spirit learns each type separately.",
                    "**Save as a template** keeps this service as a starting point for next time.",
                ],
            },
        ],
        "points": [
            "Add parts with the tiles on the left: **Scripture**, **Song**, **Announcement**, **Picture**, **Video**, **Countdown**. Drag to reorder.",
            "**Copy for next Sunday** (on the Services page) makes a fresh copy of a service.",
            "**Present** opens the service as a list of slides, with Live and Next beside it.",
        ],
    },
    {
        "id": "pages",
        "title": "12. Media, Looks, Screens and Presenter",
        "figures": [
            {"img": "pages-4-media", "plain": True, "caption": "Media", "steps": ["Pictures, videos and songs. **Add files** takes pictures, videos and SongSelect song files (.usr or .txt) with their writers, copyright and CCLI number. Songs here are recognised when the church sings them."]},
            {"img": "pages-5-looks", "caption": "Looks", "steps": ["Three tabs: **Design a look** (the designer), **Which screen uses what**, and **Colour teams and themes**. **Backgrounds** has moving backgrounds and 40 samples; **Starter looks** has ready-made designs."]},
            {"img": "pages-6-screens", "plain": True, "caption": "Screens", "steps": ["**Right now**: what each screen shows. Below it, the same settings as Settings → Screens and outputs."]},
            {"img": "pages-7-presenter", "plain": True, "caption": "Presenter", "steps": ["Every slide of the service by section. Click one to show it; **Start presenting** and **Clear to Logo** at the top."]},
        ],
    },
    {
        "id": "training",
        "title": "13. Training",
        "intro": "Short lessons on the real screens, in practice: nothing reaches the projector, the stream, the stage or ProPresenter. Each lesson and the demo first asks whether to play the guide’s voice. During a service the guide is never heard.",
        "figures": [
            {
                "img": "training-1-page",
                "caption": "Training",
                "steps": [
                    "**Training** in the page bar (or the Training button on the live screen).",
                    "**Show me**: Voice Verses does each step, with a pointer and a voice.",
                    "**Let me try**: you do each step; it waits and checks.",
                    "**Watch**: the demo, explained aloud.",
                    "Lessons by who they are for: **Everyone** (your first Sunday, the demo, when something goes wrong), **Setting up** (set up your booth, screens and outputs) and **Before Sunday** (plan a service from a template, songs and slides, teach spirit a cue). On the preacher’s own computer (Preparing and preaching) Training has **For the preacher** instead: write a sermon, preach from the pulpit, and connect to the booth, all in practice, so nothing reaches the booth and the preacher can practise at home. Let me try in *Plan a service* plans a real service; delete it from the day if you don’t want it. In *Songs and slides*, Quick edit is opened and then cancelled, so no song changes unless you press Save yourself.",
                ],
            },
            {
                "img": "training-1b-hear-the-guide",
                "caption": "Hear the guide?",
                "steps": [
                    "**Words only**: the lesson shows each step on its card, silently. Choose it if this computer’s sound goes to the room. Esc does the same.",
                    "**Play the voice**: each step is also said aloud, in the guide’s recorded voice.",
                ],
            },
            {
                "img": "training-2-show-me",
                "caption": "Show me",
                "steps": [
                    "**The step**, on a card beside the control. **Back**, **Pause**, and **Let me try this step**.",
                    "**The speaker** turns the voice on or off. The × (or Esc) leaves the lesson.",
                    "**End practice** on the violet band stops the lesson.",
                ],
            },
            {
                "img": "training-3-let-me-try",
                "caption": "Let me try",
                "steps": ["**The lit control** is the one to click.", "Click somewhere else and it says what you clicked, and nothing changes. After two tries it offers **Show me this step**."],
            },
        ],
    },
    {
        "id": "room",
        "title": "14. What the room sees",
        "figures": [
            {"img": "outputs-1-projector", "plain": True, "caption": "The projector", "steps": ["Scripture, songs and slides in their look, with countdowns and alerts on top."]},
            {"img": "outputs-2-stage", "plain": True, "caption": "The stage monitor", "steps": ["**Now**, at the top: what is on the screens and its part (Romans 8:28 · Scripture, or a song and its verse), with the clock and any stage countdown. The words themselves fill the screen. **Next**, along the bottom: what comes next, named by its part (Verse 2, the next reading), large enough to read from the platform. On the last slide of a song, Next is the next part of the service."]},
            {"img": "outputs-3-lower-third", "plain": True, "caption": "The stream lower third", "steps": ["The verse on a green key colour for the stream switcher. Over NDI it goes see-through."]},
        ],
    },
]

KEYS = [
    ("Space or Return", "Take: put Next on the screens"),
    ("Esc", "Clear the words off the screens"),
    ("→ and ←", "Next or previous verse or slide"),
    ("⌘K (Mac), Ctrl+K (Windows)", "Search"),
    ("P", "Pause or resume spirit"),
    ("Double-click a slide", "Show it now"),
]

TROUBLE = [
    ("Nothing happens when the preacher speaks", "Look at the booth check light. In Settings → Listening, check the input and speak: the bar must move. With a desk feed, click the preacher’s channel."),
    ("A screen is black or on the wrong display", "Settings → Screens and outputs → Identify screens, then click the screen and choose what it shows."),
    ("A wrong verse was suggested", "Press × on the suggestion. Suggestions never go up by themselves. Switch to Ask first if you want every verse to wait in Next."),
    ("spirit got the wrong part ready", "Press Not this beside Next and say why. Press P to pause spirit."),
    ("ProPresenter’s message covers its screens", "In ProPresenter, Hide the “Voice Verses” message; Voice Verses stops sending until you choose Send again. To stop for good: Settings → ProPresenter → Send verses off."),
    ("Something went up by mistake", "Press Esc to clear, or the Logo button."),
    ("You want to practise", "Training → Your first Sunday → Let me try. Nothing reaches the room."),
]

# ---- Added after the owner's check (1.19.3): every feature, with ProPresenter's three ways and designing looks ----

def _sec(sid):
    return next(s for s in SECTIONS if s["id"] == sid)


def _drop(sid, img):
    sec = _sec(sid)
    sec["figures"] = [f for f in sec["figures"] if f["img"] != img]


def _insert_after(sid, section):
    SECTIONS.insert(SECTIONS.index(_sec(sid)) + 1, section)


_sec("live")["figures"] += [
    {
        "img": "live-3-more",
        "caption": "The library, moving on by time, and spirit",
        "steps": [
            "**Library** (top left): the Bible, your songs and your services, to pick from during the service.",
            "**Move on by time**: when a part’s time is up, the next part loads by itself (into Next, or on screen if picking a slide goes live). The sermon, a verse on screen and a song being sung never move on by themselves.",
            "**Pause** (or the P key): spirit stops getting things ready by itself until you press it again.",
        ],
    },
    {
        "img": "live-4-library",
        "caption": "The library",
        "steps": ["Three tabs: **Bible** (type a reference; *History* shows what was on screen), **Songs** (your song library) and **Service** (today’s services, coming up and earlier, each part with its slides). Click anything to pick it."],
    },
]
_sec("live")["points"] = [
    "**Several services on the same day** sit side by side before the order of service; one click switches between them.",
    "The window can be any size: on a wide monitor the library stays open as a column on the left.",
]

_sec("spirit")["figures"].insert(0, {
    "img": "live-5-not-this",
    "caption": "When spirit gets something wrong",
    "steps": [
        "spirit put **Blessed Assurance** in Next because the last slide of the song before it went up. Next says why.",
        "**Not this** tells spirit it was wrong.",
        "Say why in one tap: **Wrong part**, **Not now** or **Never for these words**. spirit remembers.",
    ],
})

LOOKS = {
    "id": "looks",
    "title": "Design how things look",
    "intro": "A **look** is the design for one kind of thing on one screen: scripture on the projector, songs on the stream, and so on. Change a look and every slide that uses it changes, on the screens straight away. Open **Looks** from the page bar.",
    "figures": [
        {
            "img": "pages-5-looks",
            "caption": "Looks",
            "steps": [
                "Three tabs: **Design a look**, **Which screen uses what**, and **Colour teams and themes**. Click a look in the row to design it.",
                "**Backgrounds**: moving backgrounds made by the app, and 40 ready-made samples.",
                "**Starter looks**: ready-made designs to add and change.",
                "**New look** starts one from nothing.",
            ],
        },
        {
            "img": "looks-1-designer",
            "caption": "The designer",
            "steps": [
                "**On this slide**: click the part to change (Background, Main text, Reference / title, Logo, Transition). **Text**, **Shape** and **Picture** at the bottom add your own layers.",
                "Try it with a **short verse**, a **long verse**, a **song** or an **announcement**, so it works for all of them.",
                "**Undo** and **Redo** (⌘Z and ⇧⌘Z).",
                "**Duplicate** makes a copy to change. **Reset** puts a built-in look back as it came.",
            ],
        },
        {
            "img": "looks-2-background",
            "caption": "Change the background",
            "steps": [
                "Click **Background**.",
                "Choose **Colour**, **Gradient**, **Moving**, **Picture** or **Video**. Moving backgrounds are drawn by the app in your team’s colours, with a speed (0 is still). A picture or video can be dimmed and blurred so the words stay readable.",
            ],
        },
        {
            "img": "looks-3-backgrounds",
            "caption": "Backgrounds",
            "steps": ["**In your colours** (they follow your colour team) or **Samples (40)**. Pick one, choose what it goes behind on the projector (**Scripture**, **Songs**, **Announcements**, **Countdowns**), then press **Use**."],
        },
        {
            "img": "looks-4-starters",
            "caption": "Starter looks",
            "steps": ["Tabs for Scripture, Songs, Announcements, Countdowns and Lower thirds. **Add** copies one into your looks; **Use on projector** puts it to work straight away."],
        },
        {
            "img": "looks-5-assign",
            "caption": "Which screen uses what",
            "steps": ["For each screen (the projector, the lower third for the stream, the stage), choose the look for **Scripture**, **Songs**, **Announcements** and **Countdowns**."],
        },
        {
            "img": "looks-6-teams",
            "caption": "Colour teams and themes",
            "steps": ["**Colour team**: five colours every look can use. Change the team and every look changes with it. **Change with the month** picks the team for the season (Advent purple in December, Easter in April). **More colour teams** adds Christmas, Lent, Youth and others; **New team** makes your own. **Themes** set every look and a colour team in one click (**Use this theme**)."],
        },
        {
            "img": "pages-3b-slide-menu",
            "caption": "One slide, its own look",
            "steps": ["In the service editor, open a slide’s **⋮** menu and choose **Design…**"],
        },
        {
            "img": "pages-3c-slide-design",
            "caption": "Designing one slide",
            "steps": ["The same designer, for this slide. At the bottom, choose where it applies: **This slide**, or every slide of that kind (for example **Every announcements slide**)."],
        },
    ],
    "points": [
        "**Move and resize**: drag the text box to move it, and its corners to resize it. Pink guide lines show when things line up.",
        "**The text panel** on the right: font, largest size (long verses shrink to fit), bold, italic, underline and highlight, colours (the team’s colours or any), alignment, up or down, line and letter spacing, shadow and outline, a box behind the text, and where it sits.",
        "**Single words**: select words in the text and use the bold, italic, underline, highlight or colour buttons.",
        "**Transitions**: click *Transition* in the list: dissolve, through black, lift, zoom, push or cut, from 0.2 to 3 seconds. A slide in a service can have its own.",
        "**During the service**: Quick edit (the pencil on a slide, or Edit above Live) changes a slide’s words or look on the spot.",
        "Slow computer? Settings → Screens and outputs → *Moving backgrounds on this computer* can keep them still.",
    ],
}
_insert_after("booth-check", LOOKS)

SCREENS = {
    "id": "screens",
    "title": "Screens: projector, stream and stage",
    "intro": "Voice Verses puts each output on its screen by itself, every time. Open Settings → **Screens and outputs** (or the **Screens** page).",
    "figures": [
        next(f for f in _sec("settings")["figures"] if f["img"] == "settings-4-screens"),
        {
            "img": "settings-4b-network",
            "caption": "Screens on the network",
            "steps": ["Click **On the network** in the picture of the room and switch **Share** on. Any browser on the church network can then show an output: a smart TV, a tablet on stage, another computer, or OBS and vMix as a browser source. The addresses it shows can be copied; the port is 47100."],
        },
        {
            "img": "settings-4c-ndi",
            "caption": "NDI® on the network",
            "steps": ["Click **NDI on the network**. Each output can be an NDI source for vMix, OBS, TriCaster, NDI converters and ProPresenter; the lower third goes see-through. It needs the free **NDI Runtime** on this computer (NDI Tools, from ndi.video/tools)."],
        },
        {
            "img": "settings-4d-outputs",
            "caption": "Each output, and where it goes",
            "steps": ["Every output with its picture, where it is shown, its **screen shape** (match the screen, 16:9, 16:10, 4:3, ultrawide or your own size) and **Send it somewhere else too**: one output can go to a screen and a DeckLink port and the network at once."],
        },
        {
            "img": "settings-4e-ways",
            "caption": "Ways to connect a screen",
            "steps": ["**Ways to connect a screen**: a display cable (HDMI, DisplayPort, USB‑C, AirPlay), **Blackmagic DeckLink** (SDI straight into the switcher; choose the video format your switcher uses and press *Show test colours*), the network, ProPresenter and NDI. Each says whether it is ready."],
        },
        {
            "img": "outputs-2b-stage-settings",
            "caption": "The stage monitor’s own settings",
            "steps": ["On the stage monitor, move the mouse and click the gear. **Start from a layout** (Classic, Large words, Preacher, Singers or High contrast), then change colours and sizes. **Show what comes next** at Off shows only what is on. Sizes are for a 1920 × 1080 screen: the stage monitor scales to any TV."],
        },
    ],
    "points": [
        "Esc on an output that sits on your own screen turns it off.",
        "If a screen is unplugged, its output comes back by itself when it is plugged in again, and the booth check says so meanwhile.",
        "An HDMI-to-SDI converter on a spare video output works too, like any other screen.",
    ],
}
_drop("settings", "settings-4-screens")
_insert_after("looks", SCREENS)

PROPRESENTER = {
    "id": "propresenter",
    "title": "ProPresenter: three ways to connect",
    "intro": "ProPresenter is optional: Voice Verses’ own screens keep working whichever way you choose, and nothing is sent while you practise. Open Settings → **ProPresenter** and choose how the words get there.",
    "figures": [
        {
            "img": "pp-1-linked",
            "caption": "Way 1: a slide with linked text (recommended for most churches)",
            "steps": [
                "Choose **A slide with linked text**. Your team keeps control: they put the slide up and take it down, and each screen keeps its own look.",
                "**Send the words to ProPresenter**: on for the service.",
                "**Also song words**: song slides go there too, if you want.",
                "**The folder** where Voice Verses writes the words. **Show the files** opens it. If ProPresenter is on another computer, press **Choose another folder** and pick a folder both computers can see (a shared folder, or a Dropbox, iCloud or OneDrive folder).",
                "**Write a test verse** writes John 3:16 now (even with sending off), so you can link the text box and see it. **Clear it** empties it.",
            ],
        },
        {
            "img": "pp-2-linked-steps",
            "caption": "Way 1, in ProPresenter (once)",
            "steps": ["The page lists the six steps: **make a slide** called “Voice Verses” with a text box; select the text box → **Format → Linked Text → File** → choose **verse.txt** (or *verse-and-reference.txt*; a second box can show *reference.txt*); press **Write a test verse** here and the box shows John 3:16; give it the look you want on each screen; in the service, **put the slide up** when the reading starts, and its words follow Voice Verses."],
        },
        {
            "img": "pp-3-ndi",
            "caption": "Way 2: a slide with Voice Verses’ picture",
            "steps": [
                "Choose **A slide with Voice Verses’ picture**. ProPresenter shows exactly what Voice Verses draws: verses, songs, slides and countdowns, with the same look on every screen.",
                "Switch on **Send the projector over NDI**. This computer needs the free NDI Runtime (NDI Tools, from ndi.video/tools).",
                "In ProPresenter, once: **Settings → Inputs**, add an NDI input and choose “… (Voice Verses Projector)”; then make a slide whose background is that input, and put it up when the reading starts.",
            ],
        },
        {
            "img": "pp-4-message",
            "caption": "Way 3: a message over everything",
            "steps": [
                "Choose **A message over everything**. It is the quickest to set up, but the message shows over every screen whose Look has Messages on.",
                "Switch **Send verses** on. Under it, **ProPresenter on your network** lists every ProPresenter found; press **Connect** beside yours. Voice Verses makes the “Voice Verses” message with a lower-third theme.",
            ],
        },
        {
            "img": "pp-5-message-more",
            "caption": "Way 3: what ProPresenter shows",
            "steps": [
                "**Also on ProPresenter’s stage screens** sends a stage message as well.",
                "**Send a test verse**, then **Clear it**.",
                "**Why isn’t it on the screens?** lists what ProPresenter says (the message, its layers and the Look on each screen) and what to change.",
            ],
        },
    ],
    "points": [
        "**Which way?** Linked text if your team runs ProPresenter and wants its own looks and control. The NDI picture if you want Voice Verses’ look (and songs and slides) inside ProPresenter. The message only for a quick start.",
        "**Clear** (Esc), the **Logo**, or a song or slide going up takes Voice Verses’ verse off ProPresenter (linked text: the files are emptied).",
        "With the message: if someone presses **Hide** in ProPresenter, Voice Verses stops sending and offers **Send again**.",
        "**ProPresenter not found?** In ProPresenter: Settings → Network → Enable Network, on the same network. Or type its address (Not in the list? → Type the address yourself).",
        "The booth check checks the way you chose: the folder, the NDI picture, or the message.",
    ],
}
_drop("settings", "settings-5-propresenter")
_insert_after("screens", PROPRESENTER)

DEVICES = {
    "id": "devices",
    "title": "Other apps and devices",
    "intro": "A Stream Deck, a phone, or your church’s own apps (a dashboard, Planning Center, a captioning tool) can use Voice Verses over the church network. Each one is paired once, with a code shown on this computer, so only devices someone in the booth paired can use it. It needs the desktop app, and it works without the internet.",
    "figures": [
        {
            "img": "devices-1-on",
            "caption": "Turn it on",
            "steps": [
                "Settings → **Other apps and devices**: switch it on. Switch it off and no other app can use Voice Verses (the network screens have their own switch).",
                "**The address** other apps use, over a secure connection, and **This computer’s fingerprint**: type it in the other app when you pair it, so it only ever talks to this computer. Most apps find Voice Verses on the network by themselves.",
                "**Control the screens**: on, the device you pair next can show verses, Take, go forward or back, Clear and show the logo. Off, it can only see what’s on and follow what happens.",
                "**Send in services**: on for an app that plans your services (the CCCG Dashboard, Planning Center, your church’s own app), and for the preacher’s laptop (see [Sermons and the pulpit](#sermons)). It can send a whole service for any day: the order, songs with their credits, the scriptures expected and announcements.",
                "**Show a pairing code**.",
            ],
        },
        {
            "img": "devices-2-code",
            "caption": "Pair a device",
            "steps": [
                "Type these six digits in the other app. The code works once, for five minutes.",
                "**Stop** if you change your mind.",
            ],
        },
        {
            "img": "devices-3-paired",
            "caption": "What is paired",
            "steps": [
                "Each paired device, what it may do, when it last used Voice Verses and what it did. A key stops working when it goes unused for the time you choose (3 months unless you change it). Places it sends events to are listed under it, with **Stop sending**.",
                "**Remove** ends that device’s access at once. To pair it again, show a new code.",
            ],
        },
    ],
    "points": [
        "**A Stream Deck:** add the Voice Verses module to Bitfocus Companion (the file **voice-verses-companion.tgz** comes with each release) and type the pairing code in its connection. Its ready-made buttons Take, Clear, show the logo, go back and forward and show a verse; Take lights green while something waits in Next, Clear red while something is on the screens. Step by step: [Stream Deck buttons](../integrations/stream-deck.md).",
        "A remote **Take** does exactly what the Take button does. While you practise in Training, other apps can’t change the screens.",
        "A service sent in appears in **Services** on its day, marked **From** and the app’s name, and you see a message when it arrives. Sending it again updates it. Its scriptures expected are in the sermon, so detection finds them more easily, and loading them puts the first verse in Next.",
        "A service saved as a file by another app (a **service package**, .json) imports with **Services → Import**.",
        "For the people who make the apps: the page links to **the guide for developers** (the API, its events, webhooks and the service package).",
    ],
}
_insert_after("propresenter", DEVICES)

SERMONS = {
    "id": "sermons",
    "title": "Sermons and the pulpit",
    "intro": "The preacher can write the sermon in Voice Verses on their own laptop: its points, the words to say, scriptures and pictures. It reaches its service in the booth before Sunday, and as it changes. In the pulpit, **Show** beside a scripture or point puts it on the screens, if the booth allows it. It is the same download, used as **Preparing and preaching**. (An iPad app with the same screens comes later.)",
    "figures": [
        {
            "img": "sermons-1-booth-pair",
            "caption": "In the booth: let the preacher’s laptop in",
            "steps": [
                "In the booth, Settings → **Other apps and devices** (switched on). **Control the screens**: on, so Show in the pulpit can change the screens.",
                "**Send in services**: on, so the sermon can reach its service.",
                "**Show a pairing code**, and read it to the preacher. It works once, for five minutes.",
            ],
        },
        {
            "img": "sermons-1b-booth-qr",
            "caption": "In the booth: the code to scan",
            "steps": [
                "The QR code: the preacher’s laptop or iPad scans it with its camera and is connected, with nothing to type. It holds this booth’s address and fingerprint, so it only ever connects to this booth.",
                "The same code to type, for a computer without a camera. It works once, for five minutes.",
            ],
        },
        {
            "img": "sermons-2-role",
            "caption": "On the preacher’s laptop: the first time",
            "steps": [
                "On a new computer, Voice Verses opens Set up your booth. Choose **Preparing and preaching instead? Use this computer for sermons**. (Later: Settings → **What this computer is for**.) The laptop then has only **My sermons**, **In the pulpit** and **Settings**.",
            ],
        },
        {
            "img": "sermons-3-connect",
            "caption": "Connect to the booth, once",
            "steps": [
                "With a camera, Connect starts by scanning: hold the camera up to the QR code on the booth’s screen, and it connects by itself. **Type the code instead** gives this way. The booth, found on the church Wi-Fi by itself.",
                "Its fingerprint: check it is the same as on the booth’s screen (Settings → Other apps and devices). Then the laptop only ever talks to that booth.",
                "Not in the list? Some church Wi-Fi keeps computers from finding each other: **Type its address**, as the booth shows it (like 192.168.1.20:47101).",
                "The pairing code from the booth.",
                "This laptop’s name, as the booth will see it (“Put on by Pastor’s laptop”).",
                "**Connect**. From now on the laptop finds the booth by itself, even when its address changes.",
            ],
        },
        {
            "img": "sermons-4-write",
            "caption": "Write the sermon",
            "steps": [
                "Its title.",
                "Its day.",
                "**For**: the booth’s services that day. Choose one, or both services. Its slides go to each.",
                "The points, as an outline. Click one to go to it.",
                "A scripture shows its words as you type the reference, and how many slides it makes (a slide per verse).",
                "Help beside it. **Verses**: verses that go with the scripture you are on (from OpenBible.info’s cross references, on this computer), each with **Add**. **Slides**: what the booth gets. **Ideas** (help from AI) comes later, and only if your church switches it on.",
            ],
        },
        {
            "img": "sermons-5-add",
            "caption": "Add to it",
            "steps": [
                "**Add point** (a slide of its words), **Add words to say** (only you and the stage monitor see them), **Add scripture** and **Add picture** (up to 6 MB). Each goes after the one you are on; the arrows move it, the bin removes it.",
                "It is saved on this computer as you type, and sent to the booth as it changes while connected. Not connected? It goes when the booth is there again. It never says sent unless the booth has it.",
            ],
        },
        {
            "img": "sermons-6-list",
            "caption": "My sermons",
            "steps": [
                "**New sermon** (for next Sunday; change its day as you write).",
                "Each sermon: its day, its services, and what it holds.",
                "Whether the booth has it: **✓ Sent to the booth**, or why not yet.",
                "**In the pulpit** opens it for preaching.",
                "Whether this laptop is connected to the booth. Click it to connect.",
            ],
        },
        {
            "img": "sermons-7-pulpit",
            "caption": "In the pulpit",
            "steps": [
                "The point you are on, large. The arrow keys move between points.",
                "The words you wrote to say.",
                "**Show** puts this verse (or point, or picture) on the screens: the sermon’s own slide, in the booth’s look.",
                "What the screens show now, and that you put it there.",
                "**Take it off the screens** clears them.",
                "The next point.",
            ],
        },
        {
            "img": "sermons-8-booth",
            "caption": "In the booth: who put it up",
            "steps": [
                "The live screen says **Put on by Pastor’s laptop** under Live. The sermon is already in the service, in its part for the Word (The Word, Sermon or Message), with the words on the stage monitor; listening expects its scriptures.",
                "The devices button: switch off **Let devices control the screens** to pause the pulpit (and every other device) at once.",
            ],
        },
        {
            "img": "sermons-10-listen",
            "caption": "Listen with this computer: a microphone on the preacher",
            "steps": [
                "**Listen with this computer**: your voice goes to the booth, which finds the verses as you read them, with the same rule as always.",
                "The microphone. Best: a clip-on microphone on the preacher, wired or wireless (a kit whose receiver plugs into the computer’s USB or USB-C port). The computer’s own microphone works, but hears the room too. **Hearing you** shows which one hears you.",
                "How loud you are: say a few words; the bar should reach the middle.",
                "The chip in the top bar says whether the booth is hearing you: Listening: <microphone>, reconnecting…, or Off. Keep the computer plugged in. Nothing is recorded or kept.",
            ],
        },
        {
            "img": "sermons-11-booth-source",
            "caption": "In the booth: where the preacher’s voice comes from",
            "steps": [
                "**The desk**: recommended when the preacher’s microphone goes to the desk (the fewest things to fail).",
                "**The preacher’s laptop or iPad**: for a preacher whose microphone isn’t on the desk. **Hearing the preacher** shows it is arriving. The live screen then says **Listening to Pastor’s laptop**.",
                "**The desk, and the device if the desk goes quiet**: switches by itself after 10 seconds of quiet on the desk, and back. If the device’s sound stops during the service, the booth check says so.",
            ],
        },
        {
            "img": "sermons-9-paused",
            "caption": "When the booth has paused devices",
            "steps": [
                "The pulpit says so: **Your taps wait in Next for the booth**.",
                "**Ask the booth** puts the verse in Next; the booth takes it when ready.",
                "What you asked for, and that it waits in Next.",
            ],
        },
    ],
    "points": [
        "Sermons are kept on the preacher’s laptop and work without the internet. Only the paired booth receives them, over an encrypted connection.",
        "Change a sermon after it was sent and it is sent again: it replaces its own slides in the service, where the booth has put them, and leaves everything else alone.",
        "A scripture the booth’s Bible doesn’t know is named under the sermon, so it can be fixed before Sunday.",
        "Not connected (no Wi-Fi, or the booth’s Voice Verses is closed)? The pulpit says so plainly and Show is off; your notes are all still there.",
        "**Practise** in the pulpit rehearses a sermon: Show works on this computer only, and nothing reaches the booth. Training has three lessons for the preacher: write a sermon, preach from the pulpit, connect to the booth.",
        "If the Wi-Fi drops, the laptop notices within seconds and reconnects by itself as soon as the booth answers, also when the laptop wakes. In the pulpit its screen stays on. The chip at the top says **Connected to the booth**, **Reconnecting…** or **Not connected** with why; click it when connected for when the booth was last heard and how fast a tap reaches the screens.",
        "Settings → **What this computer is for** switches between **In the booth** and **Preparing and preaching**, shows the booth this laptop is connected to with its fingerprint, and **Forget this booth**.",
    ],
}
_insert_after("devices", SERMONS)

AFTER = {
    "id": "after",
    "title": "After the service",
    "intro": "While Voice Verses listens, it keeps the sermon on this computer: the sound, every sentence it heard with its time, and when each part, verse, song and point went up. After the service, open **After the service** from the page bar to make the podcast episode, the notes and the transcript from it. Nothing leaves the computer until you save a copy. Recordings are kept 30 days. (Switch it off in Settings → Features → **Keep the sermon for After the service**. Nothing is kept while you practise.)",
    "figures": [
        {
            "img": "after-1-recording",
            "caption": "The sermon, trimmed by itself",
            "steps": [
                "**After the service** in the page bar.",
                "Each sermon kept, newest first, with its service, how long it is and how many days it is kept.",
                "The two gold handles mark the sermon: Voice Verses finds it from when the sermon’s part began to when the next part began, and says why above. Drag either end to change it (or click a handle and use the arrow keys: a second at a time, ten with Shift).",
                "**Find the sermon again** puts the handles back; **Use all of it** takes the whole recording.",
                "**Play** plays the sermon between the handles. Click anywhere on the recording to hear it from there.",
                "**Keep after 30 days** keeps this one for good. **Remove** asks once before it removes it.",
            ],
        },
        {
            "img": "after-2-episode",
            "caption": "The podcast episode and the notes",
            "steps": [
                "The episode’s **title** and **description**, written from what went on the screens. Change them as you like; they are kept with the recording.",
                "**Chapters** by the sermon’s points (or its scriptures), for podcast apps. Click one to hear it.",
                "**Save the sound as WAV** saves the sermon between the handles as it was recorded. For the podcast, use **Send the episode** below.",
                "**Save the notes** saves the points and every scripture with its words, for the bulletin, the church app or small groups.",
            ],
        },
        {
            "img": "after-5-send",
            "caption": "Send the episode",
            "steps": [
                "**Change where sermons go** opens Settings → Podcast.",
                "What the episode is made of: the church’s **welcome**, **the sermon** between the handles, and the **closing**.",
                "Switch off **Add the church’s welcome and closing to this one** to send this sermon alone.",
                "The places it goes, ticked as this computer usually does. Untick one to leave it out this time.",
                "**Send to … places** makes the episode (an MP3 with its title, the church’s name and its chapters inside) and sends it. **✓ Saved** shows where it went; the folder button shows the file.",
                "A host that takes no episodes from other apps, like Spotify for Creators, or one not connected yet, shows **Get it ready**. **Save it somewhere else…** saves one more copy where you choose.",
            ],
        },
        {
            "img": "after-10-sent",
            "caption": "Sent straight to your podcast host",
            "steps": [
                "A connected host (Buzzsprout, Transistor, Podbean, Captivate or Podigee) gets the episode straight away: **Sending · 45%** while it goes up, then **✓ Sent as a draft**, waiting there for someone to publish it.",
                "Or **✓ Published**, as chosen in Settings → Podcast. Podcast apps pick it up from your host.",
                "Open the episode’s page at the host, when the host gives one. A copy is always kept on this computer too.",
            ],
        },
        {
            "img": "after-6-ready",
            "caption": "Get it ready for Spotify for Creators, or any other host",
            "steps": [
                "The episode is already saved, ready to upload. **Show the file** finds it.",
                "**Copy** the title, then paste it into the host’s title box.",
                "**Copy** the description, with the chapters as the episode has them.",
                "**Open** goes to the host’s upload page in your browser.",
                "When it’s up, **I’ve put it up**. The page then says **✓ Put up**, kept with the sermon.",
            ],
        },
        {
            "img": "after-4-ai",
            "caption": "Written with AI from this sermon",
            "steps": [
                "**Write with AI** drafts the episode’s summary, key quotes, questions for small groups and a devotional for each day of the week, from what the preacher said and the scriptures shown. It uses the AI chosen in Settings → Listening → AI. With a model on this computer (Ollama) the sermon stays in the building; with Claude or OpenAI the page says its words are sent there.",
                "Read each draft, change what you like, then **Mark as checked**. Nothing can be used or saved until it is.",
                "**Use it as the episode’s description** puts the checked summary in the Podcast episode card, with the chapters.",
                "**Key quotes** are only ever the preacher’s own words: a quote the AI made up is left out.",
                "The devotional counts the days checked; **Save the devotional** works when all seven are. Each day’s scripture is one the sermon used, in the words that were on the screens.",
            ],
        },
        {
            "img": "after-3-transcript",
            "caption": "The transcript",
            "steps": [
                "Every sentence heard in the sermon, with its time from the start of the sermon. Click one to hear it.",
                "**Save as text**, or **Save as subtitles** (an SRT file) for a video of the sermon.",
            ],
        },
        {
            "img": "after-7-podcast",
            "caption": "Settings → Podcast: the welcome and closing",
            "steps": [
                "**Podcast**, under After the service in Settings.",
                "**Your church’s name**, written inside every episode so podcast apps show who it is from.",
                "The welcome and closing recordings. Play one, rename it, or **Take it off**.",
                "**Choose a file**: an MP3, M4A or WAV. Silence at either end is trimmed.",
                "**Record one here** records it with this computer’s microphone. **Stop and keep it** when you’re done.",
            ],
        },
        {
            "img": "after-8-places",
            "caption": "Settings → Podcast: where sermons go",
            "steps": [
                "**This computer**: the folder the episode is saved in (Music › Sermons first; **Change folder**).",
                "**At the start** and **At the end**: the welcome and closing this place puts around the sermon, or Nothing.",
                "A host made ready, with its own welcome and closing. **Ticked each time** decides whether it is ticked when you send.",
                "**Add where your podcast is**: Buzzsprout, Transistor, Podbean, Captivate, Spreaker, Podigee, Spotify for Creators, another host, or another folder. Apple Podcasts, Spotify and YouTube Music list your podcast from your host’s feed, so your host is enough.",
            ],
        },
        {
            "img": "after-9-connect",
            "caption": "Settings → Podcast: connect your podcast host",
            "steps": [
                "A connected host says where each sermon goes: **Sent straight to “…” on Buzzsprout, as a draft to check.**",
                "**Your podcast**: which of your podcasts there it goes to.",
                "**Send each sermon**: **As a draft to check** (someone publishes it there) or **Published**.",
                "**Disconnect** asks once, then removes the key from this computer. Nothing changes at the host.",
                "To connect, paste what the host gives you (the hint says where to find it in your account): a token or API key, or two parts for Podbean and Captivate. It is kept on this computer and only ever sent to that host.",
                "**Connect and check** asks the host before anything is kept. A wrong key is said under the field.",
            ],
        },
    ],
    "points": [
        "**Settings → Listening → AI** is where you choose the AI. Voice Verses uses it only for what you ask; recognising described verses during the service is a separate switch there.",
        "Buzzsprout, Transistor, Podbean, Captivate and Podigee are sent straight to once connected. Spreaker only takes episodes from apps it has registered, and Spotify for Creators from none: use **Get it ready** for those. If a host can’t take it (the key changed, the plan ran out), the page says why and **Get it ready** still works.",
        "Voice Verses keeps what it listens to: the desk, or the preacher’s laptop when the booth listens to it. With listening in the cloud, nothing is kept.",
        "A recording shorter than 20 seconds isn’t kept. If the computer stops in the middle, the recording is mended the next time you open this page.",
    ],
}
_insert_after("sermons", AFTER)

PEOPLE = {
    "id": "people",
    "title": "People and roles",
    "intro": "On a booth computer many people share, **People and roles** asks who is at the booth and lets each person change only what their role looks after. Everyone still sees every page. It is off until a church turns it on, works with no internet, and stays on this computer. **Live, Clear, Logo and alerts are never locked**, so the service never waits for a code, and **Show me the fix** always opens what it needs.",
    "figures": [
        {
            "img": "people-2-list",
            "caption": "Settings → People and roles",
            "steps": [
                "Turn on **Ask who is at the booth** at the bottom of the page (Settings → This computer → **People and roles**). You type your name and choose a 4-digit code, and you become the first **super admin**. Then type the name of someone who uses the booth.",
                "Choose their role (Runs the presentation, Plans services, Songs, Sound and listening, Podcast or Admin) and press **Add**. They choose their own code the first time they tap their name.",
                "**Super admins**: at most two. Only they add and remove people, choose roles and set new codes. Two, so one being away never locks the church out.",
                "Everyone else, with the parts they change.",
                "**Change** opens what that person can change.",
            ],
        },
        {
            "img": "people-3-person",
            "caption": "What one person can change",
            "steps": [
                "**Start from a role**: it sets the parts below.",
                "**Live** and **Alerts and countdowns** are always theirs: they are never locked.",
                "**See** or **Change** for each part: Screens and outputs, Services, Songs, Media and looks, Listening (with Bibles, spirit and cues), connections to other apps, After the service and the podcast, and This computer.",
                "**New code**: they choose another the next time they tap their name (for a forgotten code).",
                "**Make a super admin** (when there is room), or **Remove** them. The last super admin always stays.",
            ],
        },
        {
            "img": "people-1-who",
            "caption": "Who is at the booth?",
            "steps": [
                "Tap your name. The app opens here when nobody has signed in yet, and after **Switch**.",
                "Type your 4-digit code (the first time, choose one and type it again). Easy codes like 1234 or 1111 aren’t allowed.",
                "The keys, or the keyboard. After 5 wrong codes, the pad waits a minute.",
                "Forgot your code? A super admin presses **New code** for you.",
                "**Stay as …** goes back to whoever was signed in. What is on the screens stays on all the time.",
            ],
        },
        {
            "img": "people-4-locked",
            "caption": "A part someone else looks after",
            "steps": [
                "Who is at the booth, with **Switch**. It stays with the last person, even after a restart, until someone switches.",
                "Who looks after this part. You can see everything on the page, but not change it.",
                "**A super admin will type their code** opens it for you once, until you leave the page. It is written down.",
                "**Back to Live**.",
            ],
        },
        {
            "img": "people-4b-open-once",
            "caption": "Open it once",
            "steps": [
                "Which super admin is here.",
                "Their code. You stay signed in as yourself.",
            ],
        },
        {
            "img": "people-5-log",
            "caption": "Who changed what",
            "steps": [
                "**Who changed what**, from People and roles: the last 30 days on this computer. Show everything, settings only, or songs and services.",
                "Each change: who, what and when. Changes sent in by Planning Center or the pulpit are named as such.",
                "**Put it back** undoes that one change, only if nothing has changed it since.",
            ],
        },
    ],
    "points": [
        "It protects against mistakes and curious hands on a shared booth computer. Someone determined who owns the computer could still get round it.",
        "Each booth computer keeps its own list for now. With Voice Verses Online, the same people and roles will be on every booth computer and in every branch.",
        "Turning **Ask who is at the booth** off lets anyone change anything again. People and their codes are kept for when you turn it on again.",
    ],
}
_insert_after("after", PEOPLE)

CHECKLISTS = {
    "id": "checklists",
    "title": "Checklists before the service",
    "intro": "A leader makes a list once for each position at the booth (Presentation, Sound, Stream, Camera 1 and so on); the people serving tick it before every service it fits. **Services → Checklists** shows who is ready for today’s service. What Voice Verses can see for itself, such as the projector showing or the preacher’s microphone heard, ticks itself. A checklist never holds up the service: **Live works whatever the lists say.**",
    "figures": [
        {
            "img": "checklists-1-ready",
            "caption": "Who is ready, and ticking a list",
            "steps": [
                "**Who is ready**: one row for each position, with how far it has got. Tap a row to tick its list. A problem shows first in the words, with why.",
                "Steps Voice Verses ticked by itself are named, for example “the projector is showing”.",
                "**Who is doing this?** Your name (the person at the booth, if People and roles is on).",
                "Tap the box when a step is done; tap it again if it wasn’t.",
                "A note step: write the few words it asks for, and it counts as done.",
                "**Can’t do this one**: say why and press **Report it**. When it is sorted, **It’s fine now**.",
            ],
        },
        {
            "img": "checklists-3-live",
            "caption": "A step that can’t be done, on the live screen",
            "steps": [
                "The live screen says so at once: who, which step and why. It stays until it is fine again or the service has been going half an hour; **Not now** hides it.",
                "**Open the checklists** goes to the list.",
            ],
        },
        {
            "img": "checklists-4-check",
            "caption": "In the booth check",
            "steps": [
                "The booth check counts the checklists for today’s service.",
                "How many are ready, any problem, and any list not done by its time.",
                "**Open the checklists**.",
            ],
        },
        {
            "img": "checklists-2-make",
            "caption": "Making a list",
            "steps": [
                "**Make a checklist**, or start from a ready-made one (Presentation, Sound, Stream or Camera) and change it to fit. Give it a name.",
                "**For**: the positions that do it. Each ticks their own copy. Type another position if yours isn’t there.",
                "**Which services**: every service, or only the types you choose (a Christmas list for Christmas).",
                "**Done by**: the start, or up to two hours before.",
                "Each step is a **Tick** or **A note**. For a tick Voice Verses can check, choose **The app ticks it when …**. **Add a step** is below the steps.",
            ],
        },
    ],
    "points": [
        "Making and changing the lists is part of **Services** in People and roles; anyone at the booth can tick.",
        "A paired app or webhook hears each problem as `checklist.problem`, so it can pass it on to the leader (Settings → Other apps and devices).",
        "Ticks are kept for two weeks. On phones, and lists for whole teams, come with Voice Verses Online.",
    ],
}
_insert_after("people", CHECKLISTS)

ONLINE = {
    "id": "online",
    "title": "Voice Verses Online",
    "intro": "**Voice Verses Online** lets the people who serve see when they serve, answer, and add the days they’re away, on their phones. A church puts itself online from the booth (or from any browser), invites its people by email, and they join with one tap: there are no passwords anywhere. The booth sends its services online by itself and **never waits for the internet**. It is optional, and off until you turn it on.",
    "figures": [
        {
            "img": "online-1-put",
            "caption": "Settings → Voice Verses Online: put your church online",
            "steps": [
                "**Your email**, then **Send me a code**. There is no password.",
                "Type the **6 digits** from the email. The email also has a button that signs you in on the device you open it on.",
                "Your church’s name, and your name as your church knows you. You become its first **super admin**.",
                "**Put Grace Chapel online**. This booth connects to it at once.",
            ],
        },
        {
            "img": "online-2-connected",
            "caption": "The booth, connected",
            "steps": [
                "**In touch**, with the time. Without the internet it says when it last was, and catches up when it’s back.",
                "**Services go online by themselves**: the next 8 weeks, with their times and types, so leaders can plan who serves. The words of songs and scriptures stay at the booth.",
                "**Open** goes to People, and later teams and schedules. Leaders can open the same pages from home in a browser.",
                "**Sign out** asks once. The church stays online; this booth stops keeping in touch.",
            ],
        },
        {
            "img": "online-3-people",
            "caption": "People: invite, let in, and the join link",
            "steps": [
                "Everyone who serves: **Joined**, **Not joined yet** (with **Send again** and **Take back**), **Added by a leader**, or asked with the church’s link (**Let … in** or **No**).",
                "**Change** (super admins and admins): make someone an admin or a super admin (at most two), or take them off the church.",
                "**Invite people**: paste names and emails, one per line or from a spreadsheet. Lines it can’t read are said under the box. Each person gets an email from your church with **Join**.",
                "**Add someone without a phone**: you answer for them.",
                "**The church’s join link**, with its QR code, for the screen or the bulletin. Anyone can ask to join; a leader lets them in.",
            ],
        },
        {
            "img": "online-4-phone",
            "caption": "Joining on a phone",
            "steps": [
                "The **Join** button in the email signs them in on that phone, which remembers them.",
                "**Keep it on your home screen**: then it opens like an app.",
            ],
        },
    ],
    "points": [
        "Each church sees only its own people. Volunteers see their own teams and schedule; emails and phone numbers are seen by admins and their own leaders only; the reason for an away day only if they share it.",
        "Only an admin can connect a booth. The booth’s sign-in is kept locked on the computer, like the keys.",
        "**Me** on the phone: change your name, sign out, or **Leave** the church (it asks once; your name stays on what you served).",
    ],
}
_insert_after("checklists", ONLINE)

ONLINE_TEAMS = {
    "id": "online-teams",
    "title": "Teams and who serves when",
    "intro": "Once your church is online, **Teams** holds its serving teams, each with its own leaders. Leaders plan who serves at every service and event, people answer on their phones, and everyone adds the days they’re away, so they’re never asked then. **Nobody is told anything until a leader presses Send.**",
    "figures": [
        {
            "img": "online-5-teams",
            "caption": "Teams: every serving team, with its leaders",
            "steps": [
                "**Add a team** (admins): start from Media, Choir and band, Ushers and welcome and others, each with its usual positions, or type any team.",
                "Each team’s **leaders**, how many people, and its positions. Open a team to see who serves when, and its **People and positions**: add people from the church, tick each person’s positions, and (admins) **Make leader**.",
                "The next service: how many places are still open, or **All filled**.",
            ],
        },
        {
            "img": "online-6-schedule",
            "caption": "Who serves when: one team, one month",
            "steps": [
                "The month: every service from the booth, and any event an admin adds (**Add a service or event**).",
                "Each place: who, and **To ask**, **Asked · no answer yet**, **✓ Coming**, **Open** (with who can’t make it) or **Not needed**. Choose a place to change it.",
                "**Fill the open places** suggests people fairly: those in that position, not away, not on another team at that time, not already serving in that service, and under their most this month. You check before anything is sent.",
                "**Send N requests** asks everyone planned, by you, in one go.",
                "Choosing a place lists the team, with why someone may not be right (**Away**, **On Choir and band then**, **Already serving 2 times this month, their most**). Someone away or busy **can’t be asked**.",
            ],
        },
        {
            "img": "online-7-asked",
            "caption": "Asked on a phone",
            "steps": [
                "Who asked, the position and the day, the service and the team.",
                "**I’ll be there**: the leader sees ✓ Coming.",
                "**I can’t**, with why if they like: the place opens for the leader, with their name.",
                "Their away days, and **Add**.",
            ],
        },
        {
            "img": "online-8-away",
            "caption": "When I can serve",
            "steps": [
                "A day away (for every team, or one team only).",
                "A day they serve.",
                "Away days in words: days, part of a day (“Wednesday evenings”), repeats (the first Sunday of every month, every other Sunday, every Wednesday) until a date, or for a while. **Only they see why** unless they let their leaders see it.",
                "**Add away days**. Away on a day they already said yes to? It says so: **Save, and find a swap** asks everyone in that position, or **Save, and say I can’t** tells the leader.",
            ],
        },
    ],
    "points": [
        "**The most I’ll serve** (Away days): never asked more often than that, on any team. Each team also has its own rules (People and positions → Rules): the most each person serves a month, and how far ahead to ask.",
        "Someone without a phone: their leader adds their away days (**Away days** beside their name) and answers for them (**Coming** or **Can’t** on their place).",
        "Volunteers see their own teams’ schedules once sent, never a leader’s plan; leaders see the away days of their own team’s people, not why.",
    ],
}
_insert_after("online", ONLINE_TEAMS)

ONLINE_MESSAGES = {
    "id": "online-messages",
    "title": "Messages, swaps and email",
    "intro": "Leaders write once to the whole team, everyone serving at one service, one position, the leaders or one person. Everyone reads it in the app, and by email if they chose. Someone who can’t keep a place asks for a **swap**, and whoever takes it is in the place at once; the leader sees every change.",
    "figures": [
        {
            "img": "online-9-messages",
            "caption": "Messages to a team (Teams → a team → Messages, or the Messages tab)",
            "steps": [
                "Who wrote it, to whom (“to everyone serving Sun 13 Dec”) and when. Pinned messages stay at the top.",
                "Who has read it, and when you asked, who is coming. Only the writer and the team’s leaders see this.",
                "**Remind** emails those who haven’t read it yet.",
                "Replies go to everyone the message went to.",
                "**To**: the whole team, those serving on one service, one position, the leaders, or one person.",
                "**Attach the run sheet**: the service’s parts and times, sent by the booth. **Ask who is coming** adds I’m coming / I can’t.",
                "**Send to N people**. Afterwards it says who was emailed, and who sees it in the app only (they chose the app only, or have no email).",
            ],
        },
        {
            "img": "online-10-message-phone",
            "caption": "A message on a phone",
            "steps": [
                "Who wrote it and to whom; **New** until it has been seen.",
                "**Run sheet**: open it.",
                "Each part at its time.",
                "**Reply**, to everyone it went to.",
            ],
        },
        {
            "img": "online-11-swap",
            "caption": "A swap to take",
            "steps": [
                "Who asks. They asked everyone in that position who is free then, or just you.",
                "The place, the day, and why if they said.",
                "**I’ll take it**: the place is yours, you’re coming, and they and the leader are told.",
            ],
        },
        {
            "img": "online-12-swaps",
            "caption": "Swaps on Who serves when, for the leader",
            "steps": [
                "Who is looking for a swap, and when the place opens for you if nobody takes it (a week before). Nothing is taken off without you knowing.",
                "**Find someone now** ends the swap and opens that place, so you choose. Or **Wait for the swap**.",
                "The place says “looking for a swap”. A swap taken shows **Swapped**, with who took it.",
                "**Send** also emails each person asked, with **I’ll be there** and **I can’t** in it.",
            ],
        },
    ],
    "points": [
        "To ask for a swap: **Serving** → your place → **Find a swap**. Ask anyone in that position, or one person, and say why if you like. You stay on it until someone takes it; **I’ll keep it** if plans change.",
        "**Me → How you hear**: requests, messages and swaps are always in the app; **By email too** is on unless you turn it off.",
        "Email comes from your church’s own email service, set up once by whoever looks after Voice Verses Online (see `supabase/README.md`). Until then everything is in the app, and it says so.",
        "Someone without a phone isn’t sent messages; their leader tells them.",
    ],
}
_insert_after("online-teams", ONLINE_MESSAGES)

ONLINE_PLANNING = {
    "id": "online-planning",
    "title": "Planning a month",
    "intro": "Each team plans the next month on a set day (the 20th, say). A week before, everyone’s phone asks them to check their away days for that month, and the leader sees who has. People can **rest from serving** for a while, say who in their **household** serves too, and add their serving days to their own **calendar**.",
    "figures": [
        {
            "img": "online-13-planning",
            "caption": "Planning a month, for a team’s leaders (Teams → a team → Planning a month)",
            "steps": [
                "**Planning a month** shows the month the team is planning now; the arrows go to the month before or after.",
                "The day you plan (set it under **People and positions → Rules**), and when everyone was asked and reminded.",
                "How many have checked their away days for that month, and who hasn’t yet.",
                "**Ask everyone to check** (the first time) or **Remind** those who haven’t: their phones show it, and those who chose email get one.",
                "Someone without a phone: **Add for** them opens their away days at that month; or say they **aren’t away**.",
                "What Fill the open places keeps: someone on another team at the same time, a household kept together or apart, someone resting.",
                "**Plan** the month: Who serves when opens at that month, with everyone’s away days in.",
            ],
        },
        {
            "img": "online-14-check",
            "caption": "Checking a month, on a phone",
            "steps": [
                "The team that is planning, and on which day.",
                "Shown from a week before the plan day, or as soon as the leader asks.",
                "**Add away days** opens your away days at that month; then **I’ve checked**.",
                "**I’m not away**: one tap, and your leaders see you’ve checked.",
            ],
        },
        {
            "img": "online-15-resting",
            "caption": "Resting from serving (Serving → Away → Rest from serving)",
            "steps": [
                "Until the day you chose, no leader asks you, on any team. They see you’re resting and until when, never why.",
                "**Serve again now** whenever you like. A leader can do this only for someone without a phone.",
            ],
        },
        {
            "img": "online-16-me-calendar",
            "caption": "Your calendar and household (Me)",
            "steps": [
                "**Add to my calendar**: your serving days appear in your phone’s calendar and keep up when the schedule changes. Places you haven’t answered show as “Asked”.",
                "**Copy the link** for a calendar on a computer (add a calendar “from a link” or “by URL”).",
                "**Make a new link** if someone else has yours: the old one stops.",
                "Someone in your household who serves too.",
                "**Together** (at the same service where possible) or **Apart** (one of you stays with the children). Apart is asked only if needed, and the leader sees why.",
            ],
        },
    ],
    "points": [
        "**Never asked**: on an away day, on another team at the same time, or resting. **Asked only if needed**: over their most a month, or apart from their household; the leader can still ask, and is told why it may be a lot to ask.",
        "Away after saying yes is never dropped quietly: you look for a swap first, and the place opens for the leader a week before (see **Messages, swaps and email**).",
        "The calendar link is private: anyone with it sees your serving days, and nothing else.",
    ],
}
_insert_after("online-messages", ONLINE_PLANNING)

ONLINE_TODAY = {
    "id": "online-today",
    "title": "On the day",
    "intro": "From four hours before a service, people check in on their phone when they arrive, or a leader ticks them. Leaders see who isn’t here yet, with **Message** and **Ask a stand-in** in one press. The booth knows who is serving: they come first on **Who is at the booth?**, the run sheet shows them, and the booth keeps today’s list for a service without internet.",
    "figures": [
        {
            "img": "online-17-today",
            "caption": "Serving today, for a team’s leaders and admins (the Today tab, on the day of a service)",
            "steps": [
                "**Today** shows on the day of a service, for leaders and admins.",
                "How many of your teams’ people aren’t here yet.",
                "Here since when: they checked in on their phone.",
                "Ticked by a leader: it says who.",
                "Not here yet: when they said yes, or that they haven’t answered.",
                "**… is here**: tick them yourself. **Not here** takes a tick back.",
                "**Message** them: a message to that person alone opens under Messages.",
                "**Ask a stand-in**: everyone who serves in that position and is free then is asked, in the app and by email. The first to say yes is on, and checked in.",
            ],
        },
        {
            "img": "online-18-here",
            "caption": "I’m here, on a phone",
            "steps": [
                "From four hours before the service, until six hours after it starts.",
                "**I’m here**: your leaders see you’ve arrived. If you hadn’t answered, it says you’re serving. **Take it back** if you pressed it too soon.",
            ],
        },
        {
            "img": "online-19-stand-in",
            "caption": "Asked to stand in, on a phone",
            "steps": [
                "The leader asking.",
                "Who isn’t here, and the service.",
                "**I’ll stand in**: the place is yours, you’re checked in, and the leader and the person you stand in for are told.",
            ],
        },
    ],
    "points": [
        "**At the booth**: with the booth connected (Settings → Voice Verses Online), today’s serving people come first on **Who is at the booth?** (matched by name, with or without “Sister” or “Brother”), and the run sheet shows who serves, by team.",
        "**Without internet**: the booth keeps today’s list. Serving today says “As of 8:20 (no internet)”; ticks made then are kept and go online when the internet is back. Message and Ask a stand-in need the internet.",
        "A stand-in is never asked of someone already serving at that service, or of the person who isn’t here.",
    ],
}
_insert_after("online-planning", ONLINE_TODAY)

ONLINE_GROUPS = {
    "id": "online-groups",
    "title": "Groups and moving between teams",
    "intro": "Groups are people from any team, to write to together. **All workers** and **Heads of department** keep up by themselves; an admin makes others from people by name or whole teams. A group has no schedule of its own: who serves when stays with teams. Someone can be on several teams, and moving them to another team keeps everything they served.",
    "figures": [
        {
            "img": "online-20-groups",
            "caption": "Groups and people, for an admin (the Groups tab)",
            "steps": [
                "**Groups** shows for admins and team leaders. Leaders see the groups they are in.",
                "**All workers**: everyone on any team, kept up by itself.",
                "**Heads of department**: every team’s leaders, kept up by itself.",
                "**Change** a group you made: its name, whole teams (everyone on them now and later), and people by name. Remove it here too.",
                "**Message**: write once to everyone in the group who has joined. They read it in the app, by email if they chose, and can reply to all of them.",
                "**Make a group**: give it a name, then choose who is in it.",
            ],
        },
        {
            "img": "online-21-move",
            "caption": "Moving someone to another team",
            "steps": [
                "Choose someone to see their teams.",
                "**Move** them from one team. An admin, or someone who leads both teams, can.",
                "**Add to another team**: they stay on the teams they are on.",
                "The team they move to, and their position there.",
                "**Hand back** their dates still to come: the places open for that team’s leader now.",
                "**Keep them, then move**: they serve those dates, then leave the old team by themselves. They aren’t asked for new dates there.",
                "**Move**: both teams’ leaders are told by email. What they served stays with them.",
            ],
        },
    ],
    "points": [
        "A team’s list shows someone who is finishing their dates: “Moving to Protocol after Thu 24 Dec”.",
        "**Take off** a team keeps what someone served there; only their dates still to come open.",
        "A group’s messages say which group they went to, for example “to All workers”.",
    ],
}
_insert_after("online-today", ONLINE_GROUPS)

ONLINE_CHECKLISTS = {
    "id": "online-checklists",
    "title": "Checklists on phones",
    "intro": "A team’s leaders make a checklist once, for some or all of the team’s positions; an admin can make one for a group. Each time someone serves, their own copy is on their phone from 4 hours before. If a step can’t be done, they say why and the leaders are emailed at once. A checklist is a help, never a gate: nothing waits for it. The booth’s own checklists (Checklists before the service) stay at the booth.",
    "figures": [
        {
            "img": "online-22-checklist",
            "caption": "Making a checklist for a team (a leader, the Checklists tab of a team)",
            "steps": [
                "**Checklists**: the team’s lists. Leaders and admins make and change them.",
                "**Start from a ready-made list**, or from nothing. You can change every word.",
                "**For**: the positions it is for, or everyone serving on the team.",
                "**Services**: every service, or only the types you choose.",
                "**Done by**: how long before the start it should be finished.",
                "Each step is **a tick**, or **a note** they write (for example, who they handed over to).",
                "**Make it**. Changes later apply from the next time it is ticked.",
            ],
        },
        {
            "img": "online-23-tick",
            "caption": "Ticking it on the phone (Serving, on the day)",
            "steps": [
                "Whose it is, the position, and when it should be done.",
                "Tap a box to tick a step; tap again to take it back. The time it was ticked shows under it.",
                "**Can’t do this one**: the step shows why, and who was told.",
                "A note step: write it here, then **Done**.",
                "**Done** ticks the next step still to do.",
                "**Can’t do this one** asks why, then tells the team’s leaders by email.",
            ],
        },
        {
            "img": "online-24-ready",
            "caption": "Who is ready (Today, for leaders and admins)",
            "steps": [
                "**A problem**: someone said a step can’t be done, and why.",
                "How far someone is, for example **2 of 3**.",
                "**Not started**, and when it should be done.",
                "**Tick for them**: for someone without a phone, or who asks you to.",
            ],
        },
    ],
    "points": [
        "A group’s checklist (for example Ministers before the service) is for the people in the group who serve that day.",
        "Only the person serving, someone who answers for them, or the leaders can tick a step, and only on the day.",
        "Who is ready shows only when there is internet; the booth’s own checklists work without it.",
    ],
}
_insert_after("online-groups", ONLINE_CHECKLISTS)

ONLINE_MEMBERS = {
    "id": "online-members",
    "title": "The members’ app: your church’s page",
    "intro": "Every member, not only those who serve, can have Sunday’s sermon and a devotional for each morning of the week on their phone. It is your church’s own page: members open the link or scan the QR code and add it to their home screen, with no app store and no account. After the service, the booth checks the sermon and each day of the devotional written from it, then publishes the week. The sermon is there at once; each day comes on its morning, never before.",
    "figures": [
        {
            "img": "online-25-week",
            "caption": "The week it becomes (After the service, at a booth connected to Voice Verses Online)",
            "steps": [
                "How much is checked: the sermon and each day.",
                "**Publish the week**: ready once the sermon itself is checked. Only checked days go; the rest stay here. Publishing again replaces it.",
                "**Now · The sermon**: its sound between the handles, its chapters by the sermon’s points, its notes and transcript.",
                "A day of the devotional Write with AI drafted from this sermon. Choose it to read and check it.",
                "**from 3:03**: plays where its scripture went up in the sermon. Members hear 45 seconds from there.",
                "**Looks good** checks the day.",
                "**Edit** the title, the thought or one thing today. Editing a day unchecks it, so it is read again.",
                "What members will see on their phone that morning.",
            ],
        },
        {
            "img": "online-26-page",
            "caption": "Your church’s page (Voice Verses Online → Members, for admins)",
            "steps": [
                "**Members**: the church’s page, for admins.",
                "**Open to members**. It starts closed: the link shows nothing until you open it.",
                "The QR code, for the screen at the end of the service or the bulletin.",
                "**Copy the link** to send it in a message.",
                "**Make a new link** if the old one went where it shouldn’t. The old one stops working at once.",
                "The time each day’s devotional shows, in your church’s time.",
                "**Remove** takes a sermon, its days and its sound off the page.",
            ],
        },
        {
            "img": "online-27-phone",
            "caption": "This week, on a member’s phone",
            "steps": [
                "**Add to my home screen**: it opens like an app after that, straight to your church’s page.",
                "Today’s day, the day of the week it is, and the Sunday it came from.",
                "The days of the week: green for those done.",
                "**Hear Pastor say it**: 45 seconds of the sermon where its scripture was read.",
                "**Done for today**, kept on the phone.",
                "The days so far, to go back to one.",
                "**Sermons**: every sermon published.",
            ],
        },
        {
            "img": "online-28-sermon",
            "caption": "A sermon, by its points",
            "steps": [
                "Play, and move along the sermon.",
                "Its chapters, by the sermon’s points, with the verses in each. Tap one to go there.",
                "**Notes**: the points and scriptures.",
                "**Transcript**: every sentence and its time. Tap one to hear it.",
                "**Share a quote** with where it came from.",
                "The week of devotional from this sermon.",
            ],
        },
    ],
    "points": [
        "Nobody signs in to read and listen. A closed page, an old link or a wrong code shows nothing.",
        "A day never reaches a phone before its morning, so nobody reads ahead.",
        "The sermon’s sound is the sermon by itself, without the podcast’s welcome and closing.",
        "Supabase’s free plan takes files up to 50 MB, about an hour and 40 minutes of sermon. Voice Verses says so if a sermon is longer.",
    ],
}
_insert_after("online-checklists", ONLINE_MEMBERS)

ONLINE_PODCAST = {
    "id": "online-podcast",
    "title": "Our podcast: a podcast kept for you",
    "intro": "A church with no podcast yet can have one kept for it by Voice Verses Online. Make it once in Settings → Podcast, give it a cover and the church office’s email, and add it to Apple Podcasts, Spotify, YouTube Music and Amazon Music, each once, step by step. After every service, Send the episode puts the sermon in it, with its welcome and closing, and every app that lists it gets it by itself. Your church app and website play it from the same link.",
    "figures": [
        {
            "img": "online-29-podcast",
            "caption": "Our podcast (Settings → Podcast, at a booth connected to Voice Verses Online)",
            "steps": [
                "The cover, as podcast apps show it.",
                "**Change the cover and words**: the cover (any picture: its middle square is used), the name, who it is from, what it is, the email and the language.",
                "**✓ Listed**: added there already.",
                "**Add it**: shows each step to add it to that app, once.",
                "**Copy the link** for your church app and website.",
                "The podcast’s link: every app reads the podcast from it.",
                "**✓ Published**: in the podcast for everyone.",
                "**Approve**: an episode sent to wait for approval goes into the podcast.",
                "**Take it off** takes an episode and its sound out of the podcast. The copy on the booth stays.",
            ],
        },
        {
            "img": "online-30-listen",
            "caption": "Adding it to YouTube Music, once",
            "steps": [
                "Each step, with the email the app sends its code to.",
                "**Copy the podcast’s link** to paste there.",
                "**Open** the app’s page in your browser.",
                "**It’s listed** marks it done, with the day.",
            ],
        },
        {
            "img": "online-31-send",
            "caption": "Sending the sermon to Our podcast (After the service)",
            "steps": [
                "Ticked each time, unless you untick it for one sermon.",
                "**Our podcast**: what goes around the sermon, and how it goes in.",
                "**✓ Published**: in the podcast, and on the apps that list it.",
                "**Change where sermons go**: Settings → Podcast, where *Published at once* can be turned off so an admin approves each one first.",
            ],
        },
    ],
    "points": [
        "Apple Podcasts, Spotify, YouTube Music and Amazon Music each check the podcast is yours by sending a code to its email. The email is in the podcast’s link for anyone to read, so use the church office’s address.",
        "Apple needs one episode in the podcast before it can be added: send a Sunday’s sermon first.",
        "Sending a sermon again replaces it; podcast apps keep it as the same episode.",
        "Supabase’s free plan takes files up to 50 MB, about an hour and 40 minutes. Voice Verses says so if an episode is longer.",
    ],
}
_insert_after("online-members", ONLINE_PODCAST)

ONLINE_BRANCHES = {
    "id": "online-branches",
    "title": "Branches: a church that meets in more than one place",
    "intro": "A church with a main church and branches (another campus, a youth church, a village outreach) says once which branches it has, and where each branch’s sermons go. Each branch’s booth says which branch it is at, and after every service it sends its sermon to its own places with one press. The church’s admin sets them all from any booth; the hosts’ keys stay on each branch’s own computer.",
    "figures": [
        {
            "img": "online-32-branches",
            "caption": "The church’s branches (Settings → Voice Verses Online, at a connected booth)",
            "steps": [
                "**This booth is at**: which branch this computer belongs to. Its sermons go where the admin set for that branch.",
                "**Main church** and **This booth** show which is which. The main church approves the branches’ sermons for Our podcast.",
                "**Remove** asks once. The main church stays.",
                "The new branch’s name.",
                "**Add a branch**. The first one also makes the Main church, with this booth at it. Your licence may allow a set number of branches; Voice Verses says how many are left.",
            ],
        },
        {
            "img": "online-33-each-branch",
            "caption": "Where each branch’s sermons go (Settings → Podcast)",
            "steps": [
                "**One podcast for the whole church** sends every branch to Our podcast, waiting for the main church to approve. **Each branch its own** keeps Our podcast for the main church only. **Some of each** lets each branch choose.",
                "**This computer**: the branch this booth is at.",
                "A branch in Our podcast, waiting for the main church to approve each sermon.",
                "A branch with its own podcast on a host: sent straight there, published or as a draft, or made ready for one sent by hand.",
                "A branch that keeps its sermons on its own computer, with no internet needed.",
                "**Change where it goes**: tick the places and choose how each one goes, then **Save**. That branch’s booth follows by itself.",
            ],
        },
    ],
    "points": [
        "A place the admin set for a branch says *Set for … by the church’s admin* in that booth’s list, and only the admin changes it. A booth can still add places of its own.",
        "Each booth chooses its own welcome and closing, and connects its own hosts with its own key.",
        "In Our podcast, each episode says which branch it came from.",
    ],
}
_insert_after("online-podcast", ONLINE_BRANCHES)

_settings = _sec("settings")["figures"]
_settings.insert([f["img"] for f in _settings].index("settings-3-listening") + 1, {
    "img": "settings-3b-engine",
    "caption": "Listening: how speech is heard",
    "steps": ["**How speech is heard**: *On this computer* (recommended: offline and private), *The browser* (the web version only) or *OpenAI* (over the internet, with your own key)."],
})
_settings.insert([f["img"] for f in _settings].index("settings-3b-engine") + 1, {
    "img": "settings-3c-ai",
    "plain": True,
    "caption": "Listening: test a recording, and the AI assistant",
    "steps": ["**Test with a recording**: choose a recorded service (MP3, M4A or WAV) and see every verse Voice Verses would have shown. **AI verse assistant** (optional): with Claude, OpenAI, Ollama or LM Studio on your own computer, or another compatible server, it also recognises verses quoted or described instead of named. Keys are kept in the computer’s own keychain, never in the web version."],
})
_settings.append({
    "img": "settings-9b-desktop",
    "caption": "Desktop app",
    "steps": ["**Desktop app** in the sidebar. **Updates** at the top: the version on this computer and whether a newer one is out. Voice Verses looks when it opens and every 4 hours; **Check now** looks at once. On Windows it downloads by itself, then **Restart to update** (or it installs when you quit). On a Mac, **Download** puts the new installer in Downloads, then **Open the installer**: quit Voice Verses, drag it to Applications and choose Replace. A new version also shows beside Desktop app in this list, with a message. Below: downloads for Mac (Apple chip or Intel) and Windows, each one installer with everything, the offline speech engine included."],
})

_planning = _sec("planning")
_planning["figures"][0] = {
    "img": "pages-1-services",
    "caption": "Services",
    "steps": [
        "The **page bar**: Live, Services, Media, Looks, Screens, Training, Settings. Pick a day in the calendar; its services show under it.",
        "**New service**.",
        "**Import** a service saved to a file (from another computer or church).",
        "**Copy for next Sunday** makes a fresh copy.",
        "**Save to a file**, to send or keep.",
        "**Present** opens it to run; **Edit** opens the editor.",
    ],
}
_planning["figures"][2] = {
    "img": "pages-3-builder",
    "caption": "The service editor",
    "steps": [
        "**Type of service** (Sunday service, Communion Sunday, Friday Night Prayers…). spirit learns each type separately.",
        "**Save as a template** keeps this service as a starting point for next time.",
        "**Present** runs it.",
        "**Save**.",
    ],
}
_planning["figures"] += [
    {
        "img": "pages-3d-add",
        "caption": "Add to a part",
        "steps": [
            "Click a part in the order, then **Add to “…”**: Scripture, Song, Announcement, Picture, Video or Blank. Drag parts and slides to reorder; each part has a timer for the timeline.",
            "**Make with AI** turns the bulletin or sermon notes into slides.",
            "**From a file** adds a presentation or the sermon notes to the section (or drop the file on a section).",
        ],
    },
    {
        "img": "pages-3f-from-file",
        "caption": "Add from a file: a presentation or the sermon notes",
        "steps": [
            "**Scriptures** written in the notes, each with its first words. They go in as scripture slides, so listening finds them more easily (a verse still goes up by itself only when it is said outright), and loading them puts the first in Next.",
            "A chapter alone (“like Noah in Genesis 6”) is often mentioned in passing, so it starts unticked. Tick it if it is read.",
            "**Points**: the headings and numbered lines. Each becomes a slide.",
            "**The rest of the notes** go to the stage monitor during the sermon, for the preacher. Never to the projector or the stream.",
            "**Add** puts them in the section as parts. Then **Save** the service.",
        ],
    },
    {
        "img": "pages-3e-ai-slides",
        "caption": "Make slides with AI (optional)",
        "steps": ["**Announcements from a bulletin** or **Sermon points from notes**: paste the words, press **Write the slides**, check them, then **Add slides to this item**. It needs an AI (Settings → Listening → AI); it keeps your dates, times and places as written."],
    },
]
_planning["points"] = [
    "A part can have its own **countdown** that starts with its first slide (the Countdown before the service does this).",
    "**Remove samples** takes away the sample services and songs the app came with.",
    "**From a file**, a presentation: a **PDF** comes in as pictures, exactly as made (Keynote and Google Slides: save as PDF), or as words in your church’s look. A **PowerPoint** (.pptx) comes in as words and pictures in your look, with its speaker notes for the stage; for an exact copy, save it as PDF first. Untick any pages you don’t want. Scriptures written on the slides go in too.",
    "**Notes on the stage monitor**: a slide’s own notes, or its part’s, show on the stage monitor under the slide while it is up (the notes button on a part or slide). Never on the projector or the stream.",
]

_pages = _sec("pages")
_pages["title"] = "Media, the Screens page and Presenter"
_pages["figures"] = [
    {
        "img": "pages-4-media",
        "caption": "Media",
        "steps": [
            "**Add files**: pictures, videos, and SongSelect songs (.usr or .txt), kept with their writers, copyright and CCLI number.",
            "Show **Everything**, **Pictures**, **Videos** or **Songs**, or search by name.",
            "**Lyrics** opens a song’s words.",
        ],
    },
    {
        "img": "pages-4b-lyrics",
        "caption": "A song’s words",
        "steps": ["Start each section with its name (Verse 1, Chorus, Bridge) and leave a blank line between sections. **Save lyrics**. Songs in your library are recognised when the church sings them."],
    },
] + [f for f in _pages["figures"] if f["img"] in ("pages-6-screens", "pages-7-presenter")]

# Settings section now covers only what isn't elsewhere
_sec("settings")["intro"] = "Open Settings with the gear. Everything saves as you change it; there is no Save button to forget. Screens and ProPresenter have their own sections above."

# Section titles are numbered by build.py
for _s in SECTIONS:
    _s["title"] = re.sub(r"^\d+\.\s*", "", _s["title"])


# ---- Every feature, and where the guide teaches it (build.py checks each section exists) ----

FEATURES = [
    ("Set up your booth on a new computer; open again from Booth check", "setup"),
    ("The live screen: Live, Next, Take, Clear, Logo", "live"),
    ("When I pick a slide: Goes live / Waits in Next", "live"),
    ("Auto / Ask first", "live"),
    ("Library: Bible, songs, services; History", "live"),
    ("Several services on one day", "live"),
    ("Move on by time", "live"),
    ("The narrated demo", "demo"),
    ("Search (⌘K) for verses, songs, parts and actions", "verse"),
    ("Translation switch (KJV ▾) on the live screen", "verse"),
    ("Next and previous verse with the arrow keys", "verse"),
    ("Listening: verses said outright, read aloud, ranges, a chapter waiting for its verse", "listening"),
    ("Suggestions for quotes and stories, with how sure and why; all suggestions", "listening"),
    ("Song mode (♪ Song)", "songs"),
    ("Songs follow the singers; worship leader’s cues; new singing captured", "songs"),
    ("Slide strip, grid, double-click to show", "songs"),
    ("Quick edit during the service", "songs"),
    ("Countdowns (several, per screen, yellow and red, blink)", "countdowns"),
    ("Alerts (nursery, car, stage notes)", "countdowns"),
    ("Booth check and warnings during the service", "booth-check"),
    ("Looks: the designer (text, layers, shapes, pictures, undo)", "looks"),
    ("Backgrounds: colour, gradient, moving, picture, video; the gallery and samples", "looks"),
    ("Transitions", "looks"),
    ("Starter looks", "looks"),
    ("Which screen uses what", "looks"),
    ("Colour teams, change with the month, themes", "looks"),
    ("A slide’s own look", "looks"),
    ("Formatting single words", "looks"),
    ("Screens and outputs: each output on its display; Identify screens", "screens"),
    ("Screen shapes and ultrawide", "screens"),
    ("Screens on the network (browsers, smart TVs, OBS, vMix)", "screens"),
    ("NDI® output", "screens"),
    ("Blackmagic DeckLink SDI output", "screens"),
    ("Stage monitor layouts and settings", "screens"),
    ("Moving backgrounds on a slow computer", "looks"),
    ("ProPresenter: a slide with linked text", "propresenter"),
    ("ProPresenter: a slide with Voice Verses’ NDI picture", "propresenter"),
    ("ProPresenter: the message; stage message; Why isn’t it on the screens?", "propresenter"),
    ("ProPresenter found on the network; type the address", "propresenter"),
    ("Other apps and devices: pairing, control, the API for developers", "devices"),
    ("Services sent in by other apps, or imported as a package file", "devices"),
    ("Preparing and preaching: a laptop for sermons, connected to the booth", "sermons"),
    ("Writing a sermon: points, words to say, scriptures, pictures; verses that go with it", "sermons"),
    ("In the pulpit: Show from the pulpit; taps wait in Next while the booth pauses devices", "sermons"),
    ("Connect by scanning the booth’s QR code; the connection in words", "sermons"),
    ("Listen with this computer: a microphone on the preacher; where the booth hears the preacher from", "sermons"),
    ("People and roles: who is at the booth, what each person changes, open once, who changed what", "people"),
    ("Checklists before the service: who is ready, ticking, can't do this one, ticked by the app", "checklists"),
    ("Voice Verses Online: put the church online, invite people, join on a phone, the booth connected", "online"),
    ("Teams and who serves when: teams and leaders, filling the open places, answering on a phone, away days", "online-teams"),
    ("Messages, swaps and email: write once to a team, who read it, swaps taken in one tap", "online-messages"),
    ("Planning a month: who has checked their away days, resting, households, your own calendar", "online-planning"),
    ("On the day: I’m here, who isn’t here yet, a stand-in in one press, the booth without internet", "online-today"),
    ("Groups and moving: All workers, Heads of department, groups you make, moving someone to another team", "online-groups"),
    ("Checklists on phones: made once by the leaders, ticked on the day, can’t do this one, who is ready", "online-checklists"),
    ("The members’ app: your church’s page, this week’s devotional each morning, sermons by their points", "online-members"),
    ("Our podcast: kept for you, its cover and words, listed on Apple Podcasts, Spotify, YouTube Music and Amazon Music", "online-podcast"),
    ("Branches: where each branch’s sermons go, one podcast or each its own", "online-branches"),
    ("Features and presets", "settings"),
    ("Microphone, desk channel and sound check", "settings"),
    ("Speech engines: on this computer, browser, OpenAI", "settings"),
    ("Test with a recording", "settings"),
    ("AI verse assistant (Claude, OpenAI, Ollama, LM Studio, compatible)", "settings"),
    ("Bible translations: KJV, ASV, WEB, your own; ESV, NLT, API.Bible", "settings"),
    ("CCLI licence number", "settings"),
    ("Church logo", "settings"),
    ("Library folder and backup across computers", "settings"),
    ("Desktop app downloads and updates (Check now, Restart to update, Open the installer)", "settings"),
    ("spirit: how much it does, what it does, cues, Not this, Pause, How it went", "spirit"),
    ("Moments on cue and sermon points", "spirit"),
    ("Services: calendar, new, import, save to a file, copy for next Sunday", "planning"),
    ("Service templates, ready-made orders, types of service", "planning"),
    ("The service editor: parts, slides, timers, reorder", "planning"),
    ("Make slides with AI", "planning"),
    ("Add from a file: PDF, PowerPoint, Word or text sermon notes", "planning"),
    ("Notes on the stage monitor (a slide’s or its part’s)", "planning"),
    ("Media: pictures, videos, SongSelect import, lyrics", "pages"),
    ("Presenter", "pages"),
    ("Training: Show me, Let me try, practice", "training"),
    ("After the service: the sermon kept, trimmed, the podcast episode, notes and transcript", "after"),
    ("What the projector, stage and stream show", "room"),
    ("Keyboard", "keyboard"),
    ("When something goes wrong", "trouble"),
]

TROUBLE = [
    (k, "Choose A slide with linked text in Settings → ProPresenter: your team then puts the verse slide up and takes it down. For now, Hide the message in ProPresenter: Voice Verses stops sending until you choose Send again.")
    if k.startswith("ProPresenter’s message") else (k, v)
    for k, v in TROUBLE
]
