-- Voice Verses Online: branches (where sermons go, part C3b; approved mock-up
-- docs/design/where-sermons-go.html screen 2; D62).
--   * A church that meets in more than one place has branches: the main church and the others.
--     Each booth computer says which branch it is at.
--   * The church's admin sets, once, where each branch's sermons go (Our podcast, published or
--     waiting for the main church to approve; a podcast host; this computer). Each branch's booth
--     follows its own part.
--   * As many branches as the church's licence allows: churches.branch_limit, set only by the
--     owner of Voice Verses Online (null: no limit, until plans exist).
-- A church with one place never needs a branch: everything works without them.

alter table public.churches add column branch_limit integer check (branch_limit is null or branch_limit >= 1);
grant select (branch_limit) on public.churches to authenticated;

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  is_main boolean not null default false,
  -- where its sermons go: [{ "kind": "ours", "publish": false }, { "kind": "buzzsprout", "name": "…", "publish": true }]
  places jsonb not null default '[]',
  created_at timestamptz not null default now(),
  unique (id, church_id),
  check (jsonb_typeof(places) = 'array' and jsonb_array_length(places) <= 20)
);
create unique index branches_name on public.branches (church_id, lower(btrim(name)));
create unique index branches_one_main on public.branches (church_id) where is_main;

alter table public.booths add column branch_id uuid;
alter table public.booths add constraint booths_branch foreign key (branch_id, church_id) references public.branches (id, church_id) on delete set null (branch_id);
alter table public.episodes add column branch_id uuid;
alter table public.episodes add constraint episodes_branch foreign key (branch_id, church_id) references public.branches (id, church_id) on delete set null (branch_id);
grant insert (branch_id) on public.episodes to authenticated;
grant update (branch_id) on public.episodes to authenticated;

-- Each place is a kind the app knows, with only the fields it needs; the first branch is the main
-- church; no more branches than the licence allows; the main church is never taken away
create function private.branch_ready() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  allowed integer;
  have integer;
begin
  new.name := btrim(new.name);
  if jsonb_path_exists(new.places, '$[*] ? (!(@.kind.type() == "string"))')
     or exists (select 1 from jsonb_array_elements(new.places) p
                where p ->> 'kind' not in ('computer', 'ours', 'buzzsprout', 'transistor', 'podbean', 'captivate', 'spreaker', 'podigee', 'spotify', 'other')
                   or (p ? 'publish' and jsonb_typeof(p -> 'publish') <> 'boolean')
                   or (p ? 'name' and (jsonb_typeof(p -> 'name') <> 'string' or length(p ->> 'name') > 120))
                   or exists (select 1 from jsonb_object_keys(p) k where k not in ('kind', 'name', 'publish'))) then
    raise exception 'Each place needs a kind Voice Verses knows.' using errcode = 'check_violation';
  end if;
  if (select count(*) from jsonb_array_elements(new.places) p) <> (select count(distinct p ->> 'kind') from jsonb_array_elements(new.places) p) then
    raise exception 'Each place once for a branch.' using errcode = 'check_violation';
  end if;
  if tg_op = 'INSERT' then
    select c.branch_limit into allowed from public.churches c where c.id = new.church_id;
    select count(*) into have from public.branches b where b.church_id = new.church_id;
    if allowed is not null and have >= allowed then
      raise exception 'Your church’s licence allows % branches. Ask Voice Verses about more.', allowed using errcode = 'check_violation';
    end if;
    if have = 0 then
      new.is_main := true;
    end if;
  elsif old.is_main and not new.is_main then
    raise exception 'The main church stays the main church.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger branches_ready before insert or update on public.branches
  for each row execute function private.branch_ready();

create function private.branch_kept() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- (when the whole church goes, its branches go with it)
  if old.is_main and exists (select 1 from public.churches c where c.id = old.church_id)
     and exists (select 1 from public.branches b where b.church_id = old.church_id and b.id <> old.id) then
    raise exception 'The main church can only go once it is the only branch.' using errcode = 'check_violation';
  end if;
  return old;
end $$;
create trigger branches_kept before delete on public.branches
  for each row execute function private.branch_kept();

revoke all on function private.branch_ready(), private.branch_kept() from public;

alter table public.branches enable row level security;
revoke all on public.branches from anon, authenticated;
grant select on public.branches to authenticated;
grant insert (church_id, name, places) on public.branches to authenticated;
grant update (name, places) on public.branches to authenticated;
grant delete on public.branches to authenticated;

create policy "the church sees its branches" on public.branches for select to authenticated
  using (private.is_member(church_id) or private.is_admin(church_id));
create policy "admins add branches" on public.branches for insert to authenticated with check (private.is_admin(church_id));
create policy "admins change branches" on public.branches for update to authenticated using (private.is_admin(church_id)) with check (private.is_admin(church_id));
create policy "admins remove branches" on public.branches for delete to authenticated using (private.is_admin(church_id));
