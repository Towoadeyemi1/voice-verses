# Voice Verses Online: the database

Voice Verses Online (D46, D53) runs on one Supabase project shared by every church. This folder holds everything the database needs; nothing here is a secret.

- `migrations/`: the tables, row-level security and functions, applied in name order.
- `functions/`: the `invite` Edge Function (sends invitations), `notify` (emails requests, team messages and swaps), `calendar` (each person's calendar link) and `feed` (the church's own podcast, D61); their code is in `functions/_shared/handlers.ts`, also run by the end-to-end tests.
- `templates/`: the sign-in and invitation emails.
- `tests/`: who can see and change what, run as each kind of person (super admin, admin, team leader, volunteer, someone who asked to join, someone without a phone, another church, someone signed out). CI CHECK 26 runs them on Supabase's own Postgres image: `bash tools/checks/online-db-check.sh` (needs Docker).

## Setting up the project (the owner, once)

1. Make a project at supabase.com, in the region the churches' data should stay in.
2. Apply the migrations in order (SQL editor, or `supabase db push` with the Supabase CLI linked to the project).
3. **Authentication → Sign In / Providers → Email:** on, "Confirm email" on, passwords not used by the app. Email OTP length 6.
4. **Authentication → URL Configuration:** the site URL is the Voice Verses Online address (`https://towoadeyemi1.github.io/voice-verses/`); add `<that address>**` to the redirect URLs.
5. **Authentication → Emails → Templates:** paste `templates/magic_link.html` into "Magic link", `templates/confirmation.html` into "Confirm signup" and `templates/invite.html` into "Invite user", with the subjects "Your code for Voice Verses Online" and "{{ .Data.church_name }} invited you to Voice Verses Online". Each carries the 6-digit code and a button.
   - Supabase's own email sender allows only a few emails an hour: set up **custom SMTP** (Authentication → Emails → SMTP settings) with the church's email service before inviting many people.
6. **Edge Functions:** deploy `functions/invite` (`supabase functions deploy invite`, or paste it into the dashboard with `_shared/handlers.ts`), and add the secret `VV_SITE_URL` = the Voice Verses Online address. Supabase gives the function its URL and keys by itself.
7. **Email for requests, messages and swaps:** deploy `functions/notify` the same way. It sends through the church's own email service: make an account at an email service with Resend's API (resend.com, or another with the same call), verify the church's domain there, and add the Edge Function secrets `VV_EMAIL_KEY` (that service's key), `VV_EMAIL_FROM` (e.g. `Grace Chapel <serving@gracechapel.org>`) and, for a service other than Resend, `VV_EMAIL_API` (its address for sending one email). Without them everything still works in the app, and the app says email isn't set up yet.
8. **Calendar links:** deploy `functions/calendar` **without the sign-in check** (`supabase functions deploy calendar --no-verify-jwt`): calendar apps can't sign in, so each person's link carries a long private token instead.
9. **The members' app (sermons' sound):** the migration `20261213000000_online_members.sql` makes the public Storage bucket `sermons` (MP3 only, written only by each church's admins into its own folder). Check under **Storage** that it is there and public. The free plan's upload limit is 50 MB a file (about 1 hour 40 minutes of sermon at 64 kbps); on a paid plan raise it under **Storage → Settings** for longer sermons.
10. **Our podcast:** deploy `functions/feed` **without the sign-in check** (`supabase functions deploy feed --no-verify-jwt`), with the secret `VV_SITE_URL` as in step 6: podcast apps can't sign in, and the feed shows only published episodes. The migration `20261214000000_online_podcast.sql` lets the `sermons` bucket take the podcast's cover (JPEG or PNG) too.
11. **Branches:** how many branches a church may have is `churches.branch_limit` (Table Editor → `churches`); leave it empty for no limit. The church can read it but never change it.
12. Give Voice Verses the project's URL and **anon** key through the secure form in a Claude session (never chat). The anon key is public by design; the **service-role key is never given to the app or put in this repository**.

## Adding to it

- A new table is per church (`church_id`), turns on row-level security, revokes everything from `anon`, grants `authenticated` only what it needs (columns one by one where only some may change), and adds tests in `tests/` for each kind of person before it ships. CHECK 26 fails if any table in `public` has row-level security off or gives `anon` anything.
- Anything that changes someone's place (role, status, joining, leaving) is a `security definer` function with `set search_path = ''`, checking who is asking with the helpers in `private`.
