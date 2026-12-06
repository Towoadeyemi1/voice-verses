-- Voice Verses Online, part 3b: planning a month (approved mock-up docs/design/serving-teams.html
-- screen 7; D56). Each team plans on a set day; a week before, everyone is asked to check their
-- away days for the next month, and the leader sees who has. Resting from serving and household
-- together or apart are kept by the fill rules; each person's serving days reach their own
-- calendar through a private link.

-- The day each team plans the next month (null: no set day). Everyone is asked a week before.
alter table public.teams
  add column plan_day smallint default 20 check (plan_day is null or plan_day between 1 and 28);

-- Resting from serving until a day: never asked until then. Their own choice, or a leader's for
-- someone without a phone, through rest_until() only.
alter table public.members
  add column resting_until date;

-- "I've checked January": one row per person per month, for all their teams
create table public.month_checks (
  member_id uuid not null,
  church_id uuid not null,
  month date not null check (extract(day from month) = 1),
  checked_at timestamptz not null default now(),
  checked_by uuid references public.members (id) on delete set null,
  primary key (member_id, month),
  foreign key (member_id, church_id) references public.members (id, church_id) on delete cascade
);

-- When a team asked everyone to check a month, and last reminded those who hadn't
create table public.month_asks (
  team_id uuid not null,
  church_id uuid not null,
  month date not null check (extract(day from month) = 1),
  asked_at timestamptz not null default now(),
  asked_by uuid references public.members (id) on delete set null,
  reminded_at timestamptz,
  primary key (team_id, month),
  foreign key (team_id, church_id) references public.teams (id, church_id) on delete cascade
);

-- Two people of one household: together (at the same service, where possible) or apart (not at
-- the same service, e.g. one looks after the children). Kept as a pair in one order.
create table public.households (
  member_a uuid not null,
  member_b uuid not null,
  church_id uuid not null,
  together boolean not null,
  set_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (member_a, member_b),
  check (member_a < member_b),
  foreign key (member_a, church_id) references public.members (id, church_id) on delete cascade,
  foreign key (member_b, church_id) references public.members (id, church_id) on delete cascade
);
create index households_b on public.households (member_b);

-- A private link to each person's own serving days, for their phone's calendar. Read only by the
-- calendar Edge Function (with the service key) and by the person through calendar_link().
create table public.calendar_links (
  member_id uuid primary key,
  church_id uuid not null,
  token text not null unique check (length(token) >= 48),
  created_at timestamptz not null default now(),
  foreign key (member_id, church_id) references public.members (id, church_id) on delete cascade
);

-- ---------------------------------------------------------------------------------------------
-- Keeping things right

create function private.household_in_order() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  a uuid := least(new.member_a, new.member_b);
  b uuid := greatest(new.member_a, new.member_b);
begin
  if new.member_a = new.member_b then
    raise exception 'Choose someone else for the household.' using errcode = 'check_violation';
  end if;
  new.member_a := a;
  new.member_b := b;
  new.church_id := (select m.church_id from public.members m where m.id = a);
  new.set_by := private.my_member(new.church_id);
  return new;
end $$;
create trigger households_in_order before insert or update on public.households
  for each row execute function private.household_in_order();

-- May change this person's household: themselves, an admin, or a leader for someone without a phone
create function private.may_set_household(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_me(a) or private.is_me(b) or private.speaks_for(a) or private.speaks_for(b)
      or private.is_admin((select m.church_id from public.members m where m.id = a))
$$;

revoke all on function private.household_in_order(), private.may_set_household(uuid, uuid) from public;
grant execute on function private.may_set_household(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Who sees and changes what

alter table public.month_checks enable row level security;
alter table public.month_asks enable row level security;
alter table public.households enable row level security;
alter table public.calendar_links enable row level security;

revoke all on public.month_checks, public.month_asks, public.households, public.calendar_links from anon, authenticated;
grant select on public.month_checks, public.month_asks, public.households to authenticated;
grant insert, delete on public.households to authenticated;
grant update (together) on public.households to authenticated;

create policy "checks are seen by the person and their leaders" on public.month_checks for select to authenticated
  using (private.is_me(member_id) or private.is_admin(church_id) or private.leads_member(member_id));

create policy "the team sees when it was asked" on public.month_asks for select to authenticated
  using (private.in_team(team_id) or private.can_run_team(team_id));

create policy "a household is seen by the two and their leaders" on public.households for select to authenticated
  using (private.is_me(member_a) or private.is_me(member_b) or private.is_admin(church_id)
         or private.leads_member(member_a) or private.leads_member(member_b));
create policy "a household is set by one of the two" on public.households for insert to authenticated
  with check (private.may_set_household(member_a, member_b));
create policy "and changed by them" on public.households for update to authenticated
  using (private.may_set_household(member_a, member_b)) with check (private.may_set_household(member_a, member_b));
create policy "or ended by them" on public.households for delete to authenticated
  using (private.may_set_household(member_a, member_b));

-- ---------------------------------------------------------------------------------------------
-- What people do

-- I've checked a month (or a leader, for someone without a phone); false takes it back
create function public.check_month(member uuid, month date, checked boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare
  church uuid;
  first_day date := date_trunc('month', month)::date;
begin
  select m.church_id into church from public.members m where m.id = member;
  if church is null or not (private.is_me(member) or private.speaks_for(member)) then
    raise exception 'Only they can say they’ve checked their away days.' using errcode = 'insufficient_privilege';
  end if;
  if checked then
    insert into public.month_checks (member_id, church_id, month, checked_by)
      values (member, church, first_day, private.my_member(church))
      on conflict on constraint month_checks_pkey do update set checked_at = now(), checked_by = excluded.checked_by;
  else
    delete from public.month_checks c where c.member_id = member and c.month = first_day;
  end if;
end $$;

-- Rest from serving until a day (null: serving again). Never asked until then.
create function public.rest_until(member uuid, until date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (private.is_me(member) or private.speaks_for(member)) then
    raise exception 'Only they can choose to rest from serving.' using errcode = 'insufficient_privilege';
  end if;
  if until is not null and (until <= current_date or until > current_date + 366) then
    raise exception 'Choose a day in the next year.' using errcode = 'check_violation';
  end if;
  update public.members set resting_until = until where id = member;
end $$;

-- A team's leader asks everyone to check a month, or reminds those who haven't. Returns the
-- people to tell (joined, on the team, not yet checked); the notify Edge Function emails them.
create function public.ask_to_check(team uuid, month date) returns setof uuid
language plpgsql security definer set search_path = '' as $$
declare
  first_day date := date_trunc('month', month)::date;
  church uuid;
  me uuid;
begin
  if not private.can_run_team(team) then
    raise exception 'Only the team’s leaders ask the team to check a month.' using errcode = 'insufficient_privilege';
  end if;
  if first_day < date_trunc('month', current_date)::date then
    raise exception 'That month has gone.' using errcode = 'check_violation';
  end if;
  select t.church_id into church from public.teams t where t.id = team;
  me := private.my_member(church);
  insert into public.month_asks (team_id, church_id, month, asked_by) values (team, church, first_day, me)
    on conflict on constraint month_asks_pkey do update set reminded_at = now();
  return query
    select tm.member_id from public.team_members tm
    join public.members m on m.id = tm.member_id
    where tm.team_id = team and m.status = 'joined' and m.id is distinct from me
      and not exists (select 1 from public.month_checks c where c.member_id = tm.member_id and c.month = first_day);
end $$;

-- The households of a team's people, and when the other person serves (any team) between these
-- times: for the team's leaders and admins, so Fill the open places keeps them together or apart.
create function public.households_of_team(team uuid, from_at timestamptz, until_at timestamptz)
returns table (member_id uuid, partner_id uuid, partner_name text, together boolean, event_id uuid)
language sql stable security definer set search_path = '' as $$
  with links as (
    select tm.member_id, case when h.member_a = tm.member_id then h.member_b else h.member_a end as partner_id, h.together
    from public.team_members tm
    join public.households h on tm.member_id in (h.member_a, h.member_b)
    where tm.team_id = team and private.can_run_team(team)
  )
  select l.member_id, l.partner_id, p.name, l.together, null::uuid from links l join public.members p on p.id = l.partner_id
  union all
  select l.member_id, l.partner_id, p.name, l.together, a.event_id
  from links l
  join public.members p on p.id = l.partner_id
  join public.assignments a on a.member_id = l.partner_id and a.status in ('draft', 'asked', 'yes')
  join public.events e on e.id = a.event_id
  where e.starts_at >= from_at and e.starts_at < until_at
$$;

-- My private calendar link (made the first time); fresh: a new one, and the old one stops
create function public.calendar_link(church uuid, fresh boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.my_member(church);
  t text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  out text;
begin
  if me is null then
    raise exception 'Join the church first.' using errcode = 'insufficient_privilege';
  end if;
  if fresh then
    insert into public.calendar_links (member_id, church_id, token) values (me, church, t)
      on conflict (member_id) do update set token = excluded.token, created_at = now();
  else
    insert into public.calendar_links (member_id, church_id, token) values (me, church, t)
      on conflict (member_id) do nothing;
  end if;
  select l.token into out from public.calendar_links l where l.member_id = me;
  return out;
end $$;

revoke execute on function public.check_month(uuid, date, boolean), public.rest_until(uuid, date),
  public.ask_to_check(uuid, date), public.households_of_team(uuid, timestamptz, timestamptz),
  public.calendar_link(uuid, boolean) from public, anon;
grant execute on function public.check_month(uuid, date, boolean), public.rest_until(uuid, date),
  public.ask_to_check(uuid, date), public.households_of_team(uuid, timestamptz, timestamptz),
  public.calendar_link(uuid, boolean) to authenticated;
