-- Voice Verses Online, part 4c: the members' app (approved mock-ups docs/design/members-app.html
-- and docs/design/sunday-week.html; D60).
--   * The church's page: one link (and QR code) members open on their phone and add to their home
--     screen. Nobody signs in to read and listen; it shows only while an admin has opened it.
--   * Sermons: what the booth publishes after the service: the sermon's sound (in Storage), its
--     chapters by the points, its notes (points and scriptures) and transcript.
--   * The week's devotional: the days the pastor checked, each shown from its morning (the
--     church's time, in the church's time zone), never before.
-- People signed out read only through members_page() and members_sermon(); every table keeps
-- row-level security, and only admins (the booth signs in as one) publish or remove.

create table public.church_pages (
  church_id uuid primary key references public.churches (id) on delete cascade,
  -- the page's link: #/c/<code>; a new code stops the old link working
  code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) check (code ~ '^[a-z0-9]{6,32}$'),
  open boolean not null default false,
  -- when each day's devotional shows, in the church's time zone
  morning time not null default '06:00',
  updated_at timestamptz not null default now()
);

create table public.sermons (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  -- the booth's recording it came from: publishing again replaces it
  source_id text not null check (length(source_id) between 1 and 100),
  title text not null check (length(btrim(title)) between 1 and 200),
  preacher text check (preacher is null or length(preacher) <= 120),
  preached_at timestamptz not null,
  seconds integer not null check (seconds between 1 and 21600),
  description text check (description is null or length(description) <= 4000),
  -- the sound in Storage (bucket "sermons"), always in the church's own folder
  audio_path text,
  -- [{ "at": 370, "title": "Hope holds us", "verses": 2 }]
  chapters jsonb not null default '[]',
  -- { "points": [{ "title", "text" }], "scriptures": [{ "reference", "text" }] }
  notes jsonb not null default '{"points": [], "scriptures": []}',
  -- [{ "at": 12.4, "text": "…" }]
  transcript jsonb not null default '[]',
  published_at timestamptz not null default now(),
  made_by uuid,
  unique (church_id, source_id),
  unique (id, church_id),
  check (audio_path is null or (starts_with(audio_path, church_id::text || '/') and audio_path !~ '\.\.' and length(audio_path) <= 200)),
  check (jsonb_typeof(chapters) = 'array' and jsonb_array_length(chapters) <= 100),
  check (jsonb_typeof(notes) = 'object'),
  check (jsonb_typeof(transcript) = 'array' and pg_column_size(transcript) < 2000000),
  foreign key (made_by, church_id) references public.members (id, church_id) on delete set null (made_by)
);
create index sermons_church on public.sermons (church_id, preached_at desc);

-- Day 1 is the Monday after the sermon (day 7 the Sunday), as Write with AI writes them
create table public.devotionals (
  sermon_id uuid not null,
  church_id uuid not null,
  day smallint not null check (day between 1 and 7),
  shows_on date not null,
  title text not null check (length(btrim(title)) between 1 and 200),
  reference text check (reference is null or length(reference) <= 80),
  -- the scripture's words as the booth showed them, and which Bible
  verse text check (verse is null or length(verse) <= 2000),
  bible text check (bible is null or length(bible) <= 40),
  thought text not null check (length(btrim(thought)) between 1 and 4000),
  today text check (today is null or length(today) <= 1000),
  -- where in the sermon's sound it came from, to hear Pastor say it
  clip_at real check (clip_at is null or clip_at >= 0),
  primary key (sermon_id, day),
  foreign key (sermon_id, church_id) references public.sermons (id, church_id) on delete cascade
);

-- Chapters are checked; who published is whoever is signed in, and stays theirs when published again
create function private.sermon_ready() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_path_exists(new.chapters, '$[*] ? (!(@.at.type() == "number") || !(@.title.type() == "string"))') then
    raise exception 'Each chapter needs its time and its title.' using errcode = 'check_violation';
  end if;
  if jsonb_path_exists(new.transcript, '$[*] ? (!(@.at.type() == "number") || !(@.text.type() == "string"))') then
    raise exception 'Each line of the transcript needs its time and its words.' using errcode = 'check_violation';
  end if;
  new.title := btrim(new.title);
  if tg_op = 'INSERT' then
    new.made_by := coalesce(private.my_member(new.church_id), new.made_by);
  else
    new.made_by := coalesce(private.my_member(new.church_id), old.made_by);
    new.published_at := now();
  end if;
  return new;
end $$;
create trigger sermons_ready before insert or update on public.sermons
  for each row execute function private.sermon_ready();

create function private.page_touch() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger church_pages_touch before update on public.church_pages
  for each row execute function private.page_touch();

-- Has a day's devotional reached its morning, in the church's time zone?
create function private.day_shown(church uuid, shows_on date) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select (shows_on + p.morning) at time zone c.time_zone <= now()
    from public.churches c join public.church_pages p on p.church_id = c.id
    where c.id = church
  ), false)
$$;

revoke all on function private.sermon_ready(), private.page_touch(), private.day_shown(uuid, date) from public;
grant execute on function private.day_shown(uuid, date) to authenticated;

alter table public.church_pages enable row level security;
alter table public.sermons enable row level security;
alter table public.devotionals enable row level security;
revoke all on public.church_pages, public.sermons, public.devotionals from anon, authenticated;
grant select on public.church_pages, public.sermons, public.devotionals to authenticated;
grant insert (church_id, open, morning) on public.church_pages to authenticated;
grant update (open, morning) on public.church_pages to authenticated;
grant insert (church_id, source_id, title, preacher, preached_at, seconds, description, audio_path, chapters, notes, transcript) on public.sermons to authenticated;
grant update (title, preacher, preached_at, seconds, description, audio_path, chapters, notes, transcript) on public.sermons to authenticated;
grant delete on public.sermons to authenticated;
grant insert, update (shows_on, title, reference, verse, bible, thought, today, clip_at), delete on public.devotionals to authenticated;

create policy "admins look after the church's page" on public.church_pages for all to authenticated
  using (private.is_admin(church_id)) with check (private.is_admin(church_id));

-- Members signed in see what is published (devotionals once their morning has come); admins see all
create policy "the church sees its sermons" on public.sermons for select to authenticated
  using (private.is_member(church_id) or private.is_admin(church_id));
create policy "admins publish sermons" on public.sermons for insert to authenticated with check (private.is_admin(church_id));
create policy "admins change sermons" on public.sermons for update to authenticated using (private.is_admin(church_id)) with check (private.is_admin(church_id));
create policy "admins remove sermons" on public.sermons for delete to authenticated using (private.is_admin(church_id));

create policy "the church sees each day from its morning" on public.devotionals for select to authenticated
  using (private.is_admin(church_id) or (private.is_member(church_id) and private.day_shown(church_id, shows_on)));
create policy "admins publish the week" on public.devotionals for insert to authenticated with check (private.is_admin(church_id));
create policy "admins change the week" on public.devotionals for update to authenticated using (private.is_admin(church_id)) with check (private.is_admin(church_id));
create policy "admins take a day out" on public.devotionals for delete to authenticated using (private.is_admin(church_id));

-- An admin makes a new link; the old one stops working at once
create function public.new_page_code(church uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  made text;
begin
  if not private.is_admin(church) then
    raise exception 'Only an admin can change the church’s page.' using errcode = 'insufficient_privilege';
  end if;
  made := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
  insert into public.church_pages (church_id, code) values (church, made)
    on conflict (church_id) do update set code = excluded.code;
  return made;
end $$;

-- A day as members read it
create function private.day_json(d public.devotionals) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('day', d.day, 'showsOn', d.shows_on, 'title', d.title, 'reference', d.reference, 'verse', d.verse,
    'bible', d.bible, 'thought', d.thought, 'today', d.today, 'clipAt', d.clip_at)
$$;

-- The church's page for anyone with its link (signed in or not): the church, its sermons (newest
-- first, without their transcripts), and this week: the latest sermon's devotional days that have
-- reached their morning, how many days it has, and when the next one shows. Null when the link is
-- wrong or the page is closed.
create function public.members_page(code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with page as (
    select p.church_id, p.morning, c.name, c.time_zone
    from public.church_pages p join public.churches c on c.id = p.church_id
    where p.code = lower(btrim(members_page.code)) and p.open
  ),
  week as (
    select s.id, s.title from public.sermons s, page
    where s.church_id = page.church_id and exists (select 1 from public.devotionals d where d.sermon_id = s.id)
    order by s.preached_at desc limit 1
  )
  select jsonb_build_object(
    'church', jsonb_build_object('name', page.name, 'timeZone', page.time_zone, 'morning', to_char(page.morning, 'HH24:MI')),
    'sermons', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'preacher', s.preacher, 'preachedAt', s.preached_at, 'seconds', s.seconds,
        'description', s.description, 'audioPath', s.audio_path, 'chapters', s.chapters) order by s.preached_at desc)
      from (select * from public.sermons s where s.church_id = page.church_id order by s.preached_at desc limit 60) s
    ), '[]'::jsonb),
    'week', (
      select jsonb_build_object('sermonId', week.id, 'sermonTitle', week.title,
        'total', (select count(*) from public.devotionals d where d.sermon_id = week.id),
        'days', coalesce((select jsonb_agg(private.day_json(d) order by d.day) from public.devotionals d where d.sermon_id = week.id and private.day_shown(page.church_id, d.shows_on)), '[]'::jsonb),
        'nextOn', (select min(d.shows_on) from public.devotionals d where d.sermon_id = week.id and not private.day_shown(page.church_id, d.shows_on)))
      from week
    )
  )
  from page
$$;

-- One sermon in full for anyone with the page's link: its notes, transcript and shown days
create function public.members_sermon(code text, sermon uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'title', s.title, 'preacher', s.preacher, 'preachedAt', s.preached_at, 'seconds', s.seconds,
    'description', s.description, 'audioPath', s.audio_path, 'chapters', s.chapters, 'notes', s.notes, 'transcript', s.transcript,
    'days', coalesce((select jsonb_agg(private.day_json(d) order by d.day) from public.devotionals d where d.sermon_id = s.id and private.day_shown(s.church_id, d.shows_on)), '[]'::jsonb))
  from public.sermons s
  join public.church_pages p on p.church_id = s.church_id and p.open and p.code = lower(btrim(members_sermon.code))
  where s.id = members_sermon.sermon
$$;

revoke all on function private.day_json(public.devotionals) from public;
revoke execute on function public.new_page_code(uuid), public.members_page(text), public.members_sermon(text, uuid) from public, anon;
grant execute on function public.new_page_code(uuid) to authenticated;
grant execute on function public.members_page(text), public.members_sermon(text, uuid) to anon, authenticated;

-- The sermons' sound: a public bucket (a podcast is public), written only by the church's admins,
-- each church in its own folder. Older copies of Supabase's storage tables may lack a column; the
-- bucket is made with what they have.
do $$
begin
  if to_regclass('storage.buckets') is null then
    return;
  end if;
  insert into storage.buckets (id, name) values ('sermons', 'sermons') on conflict (id) do nothing;
  if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'buckets' and column_name = 'public') then
    execute 'update storage.buckets set public = true where id = ''sermons''';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'buckets' and column_name = 'file_size_limit') then
    execute 'update storage.buckets set file_size_limit = 314572800, allowed_mime_types = array[''audio/mpeg''] where id = ''sermons''';
  end if;
  execute $p$create policy "admins put up their church's sermons" on storage.objects for insert to authenticated
    with check (bucket_id = 'sermons' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' and private.is_admin(((storage.foldername(name))[1])::uuid))$p$;
  execute $p$create policy "admins replace their church's sermons" on storage.objects for update to authenticated
    using (bucket_id = 'sermons' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' and private.is_admin(((storage.foldername(name))[1])::uuid))$p$;
  execute $p$create policy "admins remove their church's sermons" on storage.objects for delete to authenticated
    using (bucket_id = 'sermons' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' and private.is_admin(((storage.foldername(name))[1])::uuid))$p$;
  -- Storage reads an object's row before replacing or removing it
  execute $p$create policy "admins read their church's sermons" on storage.objects for select to authenticated
    using (bucket_id = 'sermons' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' and private.is_admin(((storage.foldername(name))[1])::uuid))$p$;
end $$;
