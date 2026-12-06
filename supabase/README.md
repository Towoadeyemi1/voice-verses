# Voice Verses Online: the database

Voice Verses Online (D46, D53) runs on one Supabase project shared by every church. This folder holds everything the database needs; nothing here is a secret.

- `migrations/`: the tables, row-level security and functions, applied in name order.
- `tests/`: who can see and change what, run as each kind of person (super admin, admin, team leader, volunteer, someone who asked to join, someone without a phone, another church, someone signed out). CI CHECK 26 runs them on Supabase's own Postgres image: `bash tools/checks/online-db-check.sh` (needs Docker).

## Setting up the project (the owner, once)

1. Make a project at supabase.com, in the region the churches' data should stay in.
2. Apply the migrations in order (SQL editor, or `supabase db push` with the Supabase CLI linked to the project).
3. **Authentication → Sign In / Providers → Email:** on, "Confirm email" on, passwords not used by the app. Email OTP length 6.
4. **Authentication → URL Configuration:** the site URL is the Voice Verses Online address; add the desktop app's sign-in return address when the booth's sign-in is built.
5. **Authentication → Emails:** the "Magic link" template carries both the 6-digit code (`{{ .Token }}`) and the button (`{{ .ConfirmationURL }}`), in plain words, from the church app's name.
6. Give Voice Verses the project's URL and **anon** key through the secure form in a Claude session (never chat). The anon key is public by design; the **service-role key is never given to the app or put in this repository**.

## Adding to it

- A new table is per church (`church_id`), turns on row-level security, revokes everything from `anon`, grants `authenticated` only what it needs (columns one by one where only some may change), and adds tests in `tests/` for each kind of person before it ships. CHECK 26 fails if any table in `public` has row-level security off or gives `anon` anything.
- Anything that changes someone's place (role, status, joining, leaving) is a `security definer` function with `set search_path = ''`, checking who is asking with the helpers in `private`.
