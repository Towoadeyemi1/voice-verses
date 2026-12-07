-- Voice Verses Online: our podcast (where sermons go, part C3a; approved mock-up
-- docs/design/where-sermons-go.html screens 3 and 4; D61).
--   * A church with no podcast host gets one kept for it: the podcast (its title, words and
--     cover), its episodes (the finished episode the booth sends after the service, with the
--     welcome and closing), and its feed, which Apple Podcasts, Spotify, YouTube Music, Amazon
--     Music and the church's app and website read by one link.
--   * Each episode is published at once, or waits until an admin approves it.
-- Only admins (the booth signs in as one) make, change and send. Anyone may read the feed, as
-- podcast apps do, through podcast_feed(), which shows only published episodes.

create table public.podcasts (
  id uuid primary key default gen_random_uuid(),
  -- one podcast for each church; its branches (part C3b) send to the same one
  church_id uuid not null unique references public.churches (id) on delete cascade,
  -- the feed's link: …/functions/v1/feed?p=<code>; it never changes, as podcast apps keep it
  code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16) check (code ~ '^[a-z0-9]{12,32}$'),
  title text not null check (length(btrim(title)) between 1 and 200),
  author text not null check (length(btrim(author)) between 1 and 120),
  description text not null default '' check (length(description) <= 4000),
  -- "en", "en-GB", "fr"
  language text not null default 'en' check (language ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  -- Apple's categories: Religion & Spirituality › Christianity unless the church chooses
  category text not null default 'Religion & Spirituality' check (length(category) between 1 and 80),
  subcategory text default 'Christianity' check (subcategory is null or length(subcategory) <= 80),
  -- in the feed for Apple, Spotify, YouTube and Amazon to send a code to: the church office's address
  owner_email text check (owner_email is null or (length(owner_email) <= 200 and owner_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  -- the square picture (Storage bucket "sermons"), always in the church's own folder
  cover_path text,
  -- where it is listed: { "apple": { "at": "2026-11-02", "url": "https://…" } }
  listed jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, church_id),
  check (cover_path is null or (starts_with(cover_path, church_id::text || '/') and cover_path !~ '\.\.' and length(cover_path) <= 200)),
  check (jsonb_typeof(listed) = 'object' and pg_column_size(listed) < 4000)
);

create table public.episodes (
  id uuid primary key default gen_random_uuid(),
  podcast_id uuid not null,
  church_id uuid not null,
  -- the booth's recording it came from: sending again replaces it
  source_id text not null check (length(source_id) between 1 and 100),
  title text not null check (length(btrim(title)) between 1 and 200),
  description text not null default '' check (length(description) <= 4000),
  preached_at timestamptz not null,
  -- the finished episode in Storage, always in the church's own folder
  audio_path text not null,
  bytes bigint not null check (bytes between 1 and 1073741824),
  seconds integer not null check (seconds between 1 and 21600),
  -- published: in the feed · waiting: until an admin approves it
  state text not null default 'published' check (state in ('published', 'waiting')),
  published_at timestamptz,
  -- podcast apps know an episode by this: kept when it is sent again, so it is never there twice
  guid uuid not null default gen_random_uuid() unique,
  sent_at timestamptz not null default now(),
  made_by uuid,
  unique (podcast_id, source_id),
  check (starts_with(audio_path, church_id::text || '/') and audio_path !~ '\.\.' and length(audio_path) <= 200),
  foreign key (podcast_id, church_id) references public.podcasts (id, church_id) on delete cascade,
  foreign key (made_by, church_id) references public.members (id, church_id) on delete set null (made_by)
);
create index episodes_feed on public.episodes (podcast_id, published_at desc) where state = 'published';

create function private.podcast_ready() returns trigger language plpgsql set search_path = '' as $$
begin
  new.title := btrim(new.title);
  new.author := btrim(new.author);
  new.owner_email := nullif(btrim(coalesce(new.owner_email, '')), '');
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end $$;
create trigger podcasts_ready before insert or update on public.podcasts
  for each row execute function private.podcast_ready();

-- Who sent it is whoever is signed in; published_at is when it went into the feed, kept when sent again
create function private.episode_ready() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.title := btrim(new.title);
  if tg_op = 'INSERT' then
    new.made_by := coalesce(private.my_member(new.church_id), new.made_by);
    new.published_at := case when new.state = 'published' then now() end;
  else
    new.made_by := coalesce(private.my_member(new.church_id), old.made_by);
    new.guid := old.guid;
    new.published_at := case when new.state = 'published' then coalesce(old.published_at, now()) end;
    if new.audio_path is distinct from old.audio_path or new.bytes is distinct from old.bytes then
      new.sent_at := now();
    end if;
  end if;
  return new;
end $$;
create trigger episodes_ready before insert or update on public.episodes
  for each row execute function private.episode_ready();

revoke all on function private.podcast_ready(), private.episode_ready() from public;

alter table public.podcasts enable row level security;
alter table public.episodes enable row level security;
revoke all on public.podcasts, public.episodes from anon, authenticated;
grant select on public.podcasts, public.episodes to authenticated;
grant insert (church_id, title, author, description, language, category, subcategory, owner_email, cover_path, listed) on public.podcasts to authenticated;
grant update (title, author, description, language, category, subcategory, owner_email, cover_path, listed) on public.podcasts to authenticated;
grant delete on public.podcasts to authenticated;
grant insert (podcast_id, church_id, source_id, title, description, preached_at, audio_path, bytes, seconds, state) on public.episodes to authenticated;
grant update (title, description, preached_at, audio_path, bytes, seconds, state) on public.episodes to authenticated;
grant delete on public.episodes to authenticated;

create policy "admins look after the podcast" on public.podcasts for all to authenticated
  using (private.is_admin(church_id)) with check (private.is_admin(church_id));
create policy "admins send and approve episodes" on public.episodes for all to authenticated
  using (private.is_admin(church_id)) with check (private.is_admin(church_id));

-- The feed as podcast apps read it (anyone, signed in or not): the podcast and its published
-- episodes, newest first, and the church's page when it is open. Null when the link is wrong.
create function public.podcast_feed(code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', p.title, 'author', p.author, 'description', p.description, 'language', p.language,
    'category', p.category, 'subcategory', p.subcategory, 'ownerEmail', p.owner_email, 'coverPath', p.cover_path,
    'updatedAt', greatest(p.updated_at, (select max(e.sent_at) from public.episodes e where e.podcast_id = p.id and e.state = 'published')),
    'pageCode', (select cp.code from public.church_pages cp where cp.church_id = p.church_id and cp.open),
    'episodes', coalesce((
      select jsonb_agg(jsonb_build_object('guid', e.guid, 'title', e.title, 'description', e.description, 'audioPath', e.audio_path,
        'bytes', e.bytes, 'seconds', e.seconds, 'publishedAt', e.published_at, 'preachedAt', e.preached_at) order by e.published_at desc)
      from (select * from public.episodes e where e.podcast_id = p.id and e.state = 'published' order by e.published_at desc limit 500) e
    ), '[]'::jsonb)
  )
  from public.podcasts p
  where p.code = lower(btrim(podcast_feed.code))
$$;

revoke execute on function public.podcast_feed(text) from public, anon;
grant execute on function public.podcast_feed(text) to anon, authenticated;

-- The cover goes in the same public bucket as the sermons' sound, so it takes JPEG and PNG too
do $$
begin
  if to_regclass('storage.buckets') is null then
    return;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'buckets' and column_name = 'allowed_mime_types') then
    execute 'update storage.buckets set allowed_mime_types = array[''audio/mpeg'', ''image/jpeg'', ''image/png''] where id = ''sermons''';
  end if;
end $$;
