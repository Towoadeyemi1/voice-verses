# The Voice Verses local API

For people who make apps that work with Voice Verses: a Stream Deck or Bitfocus Companion button (a ready-made module: [Stream Deck buttons](../integrations/stream-deck.md)), a phone remote, a church dashboard (such as the CCCG Dashboard), Planning Center, a captioning or streaming tool, or sermon preparation on a laptop.

The API runs inside the Voice Verses desktop app, on the church network. It works without the internet. It is off until someone in the booth turns it on in **Settings → Other apps and devices**.

- Requests are described in [`openapi.json`](../../electron/api-spec/openapi.json) (OpenAPI 3.1).
- Events are described in [`asyncapi.json`](../../electron/api-spec/asyncapi.json) (AsyncAPI 3.0).
- A running Voice Verses also serves both at `/api/v1/openapi.json` and `/api/v1/asyncapi.json`.

## Finding Voice Verses

- **Bonjour (mDNS):** Voice Verses announces `_voiceverses._tcp` on its secure port. The TXT record has `api=1`, `path=/api/v1`, `version`, `tls=1` and `fp`, the certificate's SHA-256 fingerprint (`AB:CD:…`).
- **By address:** Settings → Other apps and devices shows it, for example `https://192.168.1.20:47101/api/v1`, and **This computer's fingerprint**, the first 12 characters of the same fingerprint (`4F2A 91C3 7B0E`). The secure port is the network screens' port plus one (47101 unless the church changed it).

## The secure connection (Voice Verses 1.19.29 and later)

Everything with a key, and pairing itself, goes over **https** on the secure port, so nobody on the same Wi-Fi can copy a key. Voice Verses makes its own certificate on the computer (self-signed, P-256), so a certificate authority won't vouch for it. Your app trusts it by its fingerprint instead:

1. Ask the person to type the fingerprint shown in Settings (or take `fp` from Bonjour, and show it to them to compare).
2. Before sending anything, open a TLS connection, read the certificate, and check that its SHA-256 fingerprint starts with what was typed (ignore spaces, colons and case). If it doesn't, stop: it isn't their Voice Verses.
3. From then on, trust only that exact certificate (pin it). Check its name against the fingerprint, not the address, since the certificate names "Voice Verses".

`tools/companion-module/src/client.js` does exactly this in Node (`trusted()`).

The plain http port (the network screens) still answers `GET /api/v1` with where the secure connection is, and refuses pairing and keys with `403 use_https`.

`GET /api/v1` needs no key and returns `{ "name": "Voice Verses", "version": "…", "api": "1", "pairing": true|false, "secure": { "port": 47101, "fingerprint": "AB:CD:…" } }`. `pairing` is true while a pairing code is showing.

## Pairing

1. In Voice Verses, the operator opens Settings → Other apps and devices. They choose whether the device may control the screens, then choose **Show a pairing code**.
2. Your app asks for the six digits and sends them:

   ```http
   POST /api/v1/pair
   Content-Type: application/json

   { "code": "253930", "name": "Stream Deck in the booth" }
   ```

3. The answer has your key. Keep it: it is shown only once, and Voice Verses keeps only a fingerprint (hash) of it.

   ```json
   { "key": "vv1_…", "device": { "id": "dev_…", "name": "Stream Deck in the booth", "scopes": ["read", "control"] } }
   ```

The rules for codes:
- A code works once, for five minutes.
- Five wrong codes use it up.
- After five wrong codes in a minute from one address, that address must wait a minute.

Send the key with every request:

```http
Authorization: Bearer vv1_…
```

The event stream also accepts `?key=`, because a browser's `EventSource` and `WebSocket` can't set headers.

What a key may do (its scopes):

| Scope | Allows |
| --- | --- |
| `read` | What is on (`/live`), the modules, the services, events and webhooks. Every key has it. |
| `control` | `/live/show`, `/next`, `/take`, `/advance`, `/back`, `/clear`, `/logo`. Chosen by the operator when pairing. |
| `write` | Sending in services: `POST /packages`. Chosen by the operator when pairing (**Send in services**). |

The operator can remove a device at any time. Its key stops working at once, and its event streams and webhooks stop.

The booth also sees what each device did (Take, Next: John 3:16, Logo…), kept for 7 days on that computer; the live screen says which device put up what is on the screens, and one switch there pauses control from every device.

## Controlling the screens

```http
POST /api/v1/live/show     { "reference": "John 3:16" }    → on the screens now
POST /api/v1/live/next     { "reference": "Romans 8:28" }  → waits in Next
POST /api/v1/live/take                                     → what waits in Next goes live
POST /api/v1/live/advance                                  → the next slide or verse
POST /api/v1/live/back                                     → the slide or verse before
POST /api/v1/live/clear                                    → the words come off the screens
POST /api/v1/live/logo                                     → the logo
```

Show and next take one of:
- `{ "reference": "John 3:16" }`: a verse;
- `{ "text": "Hope is not a feeling. It is held.", "title": "Point 1" }`: a slide of those words (1.19.30);
- `{ "slideId": "sermon-…" }`: a slide of a service by its id, such as a sermon's slide (1.19.30). `404` if no service has it.

Each returns `{ "ok": true, "live": { "kind": "verse", "reference": "John 3:16" } }`, or an error with a message you can show as it is:

```json
{ "error": { "code": "not_done", "message": "Nothing is waiting in Next." } }
```

| Status | Meaning |
| --- | --- |
| 401 | Not paired: no key, or the key was removed (`not_paired`); or the key stopped working (`key_stopped`): it went unused longer than the church allows (Settings: 1, 3 or 6 months, or never), or it was paired before the secure connection. Pair again. |
| 403 | The key isn't allowed to do this (`not_allowed`), or the request came over plain http (`use_https`). |
| 423 | The booth has paused control from devices (`paused`). Reading still works, and so does `POST /live/next` (it doesn't change the screens); `GET /me` says `"paused": true`. Try again when it is allowed again. |
| 404 | The reference doesn't exist. |
| 409 | Not possible now: the live screen isn't open, nothing is in Next, or the operator is practising (Training). |
| 504 | Voice Verses didn't answer. |

## Following what happens

```
GET /api/v1/events?types=live.*,verse.found
```

This works as Server-Sent Events. A WebSocket upgrade on the same address sends the same events as text messages. Each event is a [CloudEvents 1.0](https://cloudevents.io) envelope:

```json
{
  "specversion": "1.0",
  "id": "4c1f0e7a-…",
  "source": "voiceverses://app/live",
  "type": "org.voiceverses.live.changed.v1",
  "name": "live.changed",
  "time": "2026-11-22T10:41:07Z",
  "datacontenttype": "application/json",
  "data": { "kind": "verse", "reference": "John 3:16", "translation": "KJV", "text": "For God so loved the world, …" }
}
```

The events are `live.changed`, `next.changed`, `countdown.changed`, `alert.changed`, `listening.started`, `listening.stopped`, `speech.heard`, `verse.found`, `suggestion.offered`, `service.updated`, `service.deleted`, `package.received`, `planningcenter.checked`, `checklist.problem`, `media.updated`, `media.deleted`, `bible.changed` and `module.registered`. The fields of each are in `asyncapi.json`.

How events behave:
- A change that would break a reader gets a new type (`….v2`) beside the old one.
- Nothing the operator does while practising is ever sent.
- Events never carry sound, pictures or keys. `speech.heard` carries finished sentences only.

`GET /api/v1/live` returns the last `live.changed` and `next.changed` data, for an app that has just started.

## Webhooks

To have events POSTed to your server as they happen:

```http
POST /api/v1/webhooks
{ "url": "https://dashboard.example.org/voice-verses", "types": ["live.*", "service.*"] }
```

The answer includes a `secret`, shown once. How deliveries work:
- Each delivery is `application/cloudevents+json`.
- `X-VoiceVerses-Signature` is `sha256=` followed by the hex HMAC-SHA256 of the body, made with the secret. Check it before trusting a delivery.
- `X-VoiceVerses-Delivery` is the event id.
- Each event is tried three times (now, after 2 s, after 10 s), in order.
- After 20 failed events in a row the webhook stops, and Settings shows that it stopped.
- A device can have at most 10 webhooks.
- `GET /api/v1/webhooks` lists them and `DELETE /api/v1/webhooks/{id}` stops one.

Verifying in Node:

```js
const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
const ok = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(req.headers['x-voiceverses-signature'] ?? ''));
```

## Services

```
GET /api/v1/services?date=2026-11-22
```

This returns each service of that day with its order: parts and their items, with the number of slides in each. Templates are left out.

### Sending a service in

```http
POST /api/v1/packages
Authorization: Bearer vv1_…   (paired with Send in services)

{ "package": "1.0", "id": "your-id", "service": { "name": "Sunday Celebration", "date": "2026-11-22" }, "order": [ … ], … }
```

A *service package* holds everything one service needs: the order, songs with their words and credits, the scriptures expected, announcements, pictures and notes. It becomes a service on its day. Sending the same `id` again updates that service. The format, what Voice Verses does with each part, and what comes back are in [service-package.md](service-package.md), with an [example](examples/sunday-package.json).

`GET /api/v1/services/{id}/package` gives any service back as a package.

### Sending the preacher's voice (1.19.32)

```http
POST /api/v1/audio
Authorization: Bearer vv1_…   (paired with Control the screens)
Content-Type: audio/L16; rate=16000; channels=1
Transfer-Encoding: chunked

<16 kHz mono 16-bit little-endian sound, sent as it is spoken>
```

One long request: the booth hears the sound while it lasts, if Settings → Listening is set to hear a device. One device at a time: when another starts, the first request is answered `{ "ok": true, "stopped": "Another device is sending its sound now." }` and should not start again by itself. Send about 100 ms at a time; drop sound rather than send it late. `GET /api/v1` gives the booth computer's name as `computer`.

### Sending a sermon in (1.19.30)

```http
POST /api/v1/sermons
Authorization: Bearer vv1_…   (paired with Send in services)

{
  "id": "sermon-abc",
  "title": "Hope that holds",
  "date": "2026-12-06",
  "services": ["<a service id from GET /services?date=2026-12-06>"],
  "items": [
    { "id": "p1", "kind": "point", "text": "Hope holds us", "notes": "An anchor does not stop the wind." },
    { "id": "r1", "kind": "scripture", "reference": "Hebrews 6:19" },
    { "id": "i1", "kind": "picture", "name": "Anchor", "dataUrl": "data:image/jpeg;base64,…" }
  ]
}
```

This is how Voice Verses' own **Preparing and preaching** role sends a sermon. Each item becomes an item in the sermon part of each service named (a part called The Word, Sermon, Message, Preaching, Teaching or Bible study; else a new part "The Word"): a point is a slide of its words, a scripture a slide per verse (listening then expects it), a picture a picture slide, and `notes` go on the stage monitor. Sending the same `id` again replaces what it put there before, where the booth has moved it to, and nothing else. Up to 16 MB, 200 items and 10 services; pictures as `data:image/png|jpeg|gif|webp`. It answers `{ "services": ["Sunday Celebration"], "missing": [] }`, with `missing` naming references the booth's Bible doesn't know. Each slide's id is `sermon-<id>-<item id>-<n>` (n counts from 0 within an item), so `POST /live/show { "slideId": … }` shows exactly that slide.

## How it is built

The API is one module of the app, on the same event bus as every other part (`docs/architecture/README.md`, D33 and D34):
- The server is `electron/api.js`, on the network screens' server (`electron/network.js`).
- The Bonjour announcement is `electron/mdns.js`.
- The operator's window passes events and answers commands (`src/modules/localApi.ts`, `src/core/commands.ts`).
- Checks: `tools/checks/api-check.mjs` (CI) and `tools/e2e/local-api.cjs`.
