-- Voice Verses Online, part 1 (D53): churches, people, teams, who serves when, and away days.
--
-- Every table is per church and closed by row-level security: a person signed in sees only the
-- churches they have joined, and inside a church only what their place in it allows:
--   * super admins (at most two, never none) and admins see and run everything;
--   * a team's leaders run their team: its positions, its people and who serves when;
--   * a volunteer sees the church's teams and services, their own teams' people and schedule, and
--     answers only their own places;
--   * emails and phone numbers are seen by the person, admins and their own leaders only;
--   * an away day's reason only by the person, unless they share it.
-- Whatever changes a person's place (joining, letting in, roles, leaving) goes through the
-- functions at the end, never a direct update, so nobody can make themselves an admin.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Tables

create table public.churches (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  -- the church's join link: anyone with it can ask to join; a leader lets them in
  join_code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  time_zone text not null default 'UTC' check (length(time_zone) between 1 and 64),
  created_at timestamptz not null default now()
);

create type public.church_role as enum ('super_admin', 'admin', 'member');
-- invited: an email was sent, not joined yet · asked: asked with the church's link, waiting for a
-- leader · joined · added: added by a leader with no phone or email, who answers for them · left
create type public.member_status as enum ('invited', 'asked', 'joined', 'added', 'left');

create table public.members (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  name text not null check (length(btrim(name)) between 1 and 80),
  role public.church_role not null default 'member',
  status public.member_status not null default 'invited',
  invited_by uuid references public.members (id) on delete set null,
  answered_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  joined_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (id, church_id),
  unique (church_id, user_id),
  -- someone who has joined or asked is a signed-in person; invited and added people are not yet
  check (status in ('invited', 'added', 'left') or user_id is not null),
  check (role = 'member' or status = 'joined')
);
create index members_user on public.members (user_id);

create table public.member_contacts (
  member_id uuid primary key,
  church_id uuid not null,
  email text check (email is null or (length(email) <= 254 and email like '%_@_%')),
  phone text check (phone is null or length(phone) <= 32),
  foreign key (member_id, church_id) references public.members (id, church_id) on delete cascade
);
create unique index member_contacts_email on public.member_contacts (church_id, lower(email));

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (id, church_id),
  unique (church_id, name)
);

create table public.positions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null,
  church_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 60),
  sort integer not null default 0,
  unique (id, team_id),
  unique (team_id, name),
  foreign key (team_id, church_id) references public.teams (id, church_id) on delete cascade
);

create table public.team_members (
  team_id uuid not null,
  member_id uuid not null,
  church_id uuid not null,
  is_leader boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (team_id, member_id),
  foreign key (team_id, church_id) references public.teams (id, church_id) on delete cascade,
  foreign key (member_id, church_id) references public.members (id, church_id) on delete cascade
);
create index team_members_member on public.team_members (member_id);

create table public.member_positions (
  team_id uuid not null,
  member_id uuid not null,
  position_id uuid not null,
  church_id uuid not null,
  primary key (member_id, position_id),
  foreign key (team_id, member_id) references public.team_members (team_id, member_id) on delete cascade,
  foreign key (position_id, team_id) references public.positions (id, team_id) on delete cascade
);

-- A service or any other event (midweek, conference, wedding …). Services from the booth carry
-- the booth's own id, so the booth can send them again without making copies.
create table public.events (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 120),
  kind text check (kind is null or length(kind) <= 40),
  starts_at timestamptz not null,
  ends_at timestamptz,
  booth_service_id text check (booth_service_id is null or length(booth_service_id) <= 80),
  updated_at timestamptz not null default now(),
  unique (id, church_id),
  unique (church_id, booth_service_id),
  check (ends_at is null or ends_at >= starts_at)
);
create index events_church_time on public.events (church_id, starts_at);

-- draft: the leader is still planning · asked: sent, waiting for an answer · yes · no
create type public.serving_answer as enum ('draft', 'asked', 'yes', 'no');

-- One place at one event: a position in a team, open (no one yet) or someone's
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null,
  event_id uuid not null,
  team_id uuid not null,
  position_id uuid not null,
  member_id uuid,
  status public.serving_answer not null default 'draft',
  answered_at timestamptz,
  answered_by uuid references public.members (id) on delete set null,
  note text check (note is null or length(note) <= 500),
  updated_at timestamptz not null default now(),
  foreign key (event_id, church_id) references public.events (id, church_id) on delete cascade,
  foreign key (position_id, team_id) references public.positions (id, team_id) on delete cascade,
  -- only someone on the team; taken off the team, their places open again
  foreign key (team_id, member_id) references public.team_members (team_id, member_id) on delete set null (member_id),
  foreign key (team_id, church_id) references public.teams (id, church_id) on delete cascade,
  check (member_id is not null or status = 'draft')
);
create unique index assignments_once on public.assignments (event_id, position_id, member_id) where member_id is not null;
create index assignments_member on public.assignments (member_id);

create type public.day_part as enum ('all_day', 'morning', 'afternoon', 'evening');
create type public.away_repeat as enum ('none', 'weekly', 'every_other_week', 'monthly_same_weekday');

create table public.away_days (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null,
  member_id uuid not null,
  team_id uuid, -- null: away from every team
  starts_on date not null,
  ends_on date not null,
  part public.day_part not null default 'all_day',
  repeat public.away_repeat not null default 'none',
  repeat_until date,
  check_back_on date,
  share_reason boolean not null default false,
  created_by uuid references public.members (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (id, church_id),
  foreign key (member_id, church_id) references public.members (id, church_id) on delete cascade,
  foreign key (team_id, church_id) references public.teams (id, church_id) on delete cascade,
  check (ends_on >= starts_on),
  check (repeat_until is null or repeat_until >= starts_on),
  check (ends_on - starts_on <= 366)
);
create index away_days_member on public.away_days (member_id);

-- The reason is its own row, so only those allowed can read it
create table public.away_reasons (
  away_day_id uuid primary key,
  church_id uuid not null,
  reason text not null check (length(reason) <= 300),
  foreign key (away_day_id, church_id) references public.away_days (id, church_id) on delete cascade
);

-- Each booth computer connected to the church: in touch, or when it last was
create table public.booths (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  connected_by uuid references public.members (id) on delete set null,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, church_id)
);

-- The booth a service came from: each booth only ever removes its own
alter table public.events add column booth_id uuid;
alter table public.events add constraint events_booth foreign key (booth_id, church_id) references public.booths (id, church_id) on delete set null (booth_id);

-- ---------------------------------------------------------------------------------------------
-- Who is asking (security definer: they read the tables without row-level security, and only
-- ever answer about the person signed in)

create function private.my_member(church uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.members m
  where m.church_id = church and m.user_id = (select auth.uid()) and m.status = 'joined'
$$;

create function private.is_member(church uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.my_member(church) is not null
$$;

-- Asked to join and waiting: they may see the church's name, nothing else
create function private.has_asked(church uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.church_id = church and m.user_id = (select auth.uid()) and m.status = 'asked'
  )
$$;

create function private.is_admin(church uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.church_id = church and m.user_id = (select auth.uid()) and m.status = 'joined'
      and m.role in ('super_admin', 'admin')
  )
$$;

create function private.is_super_admin(church uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.church_id = church and m.user_id = (select auth.uid()) and m.status = 'joined'
      and m.role = 'super_admin'
  )
$$;

create function private.leads_team(team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_members tm join public.members m on m.id = tm.member_id
    where tm.team_id = team and tm.is_leader and m.user_id = (select auth.uid()) and m.status = 'joined'
  )
$$;

create function private.leads_any_team(church uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_members tm join public.members m on m.id = tm.member_id
    where tm.church_id = church and tm.is_leader and m.user_id = (select auth.uid()) and m.status = 'joined'
  )
$$;

create function private.in_team(team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_members tm join public.members m on m.id = tm.member_id
    where tm.team_id = team and m.user_id = (select auth.uid()) and m.status = 'joined'
  )
$$;

-- Leads a team that this person is on
create function private.leads_member(member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_members theirs
    join public.team_members mine on mine.team_id = theirs.team_id and mine.is_leader
    join public.members m on m.id = mine.member_id
    where theirs.member_id = member and m.user_id = (select auth.uid()) and m.status = 'joined'
  )
$$;

-- On a team with this person
create function private.shares_team(member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_members theirs
    join public.team_members mine on mine.team_id = theirs.team_id
    join public.members m on m.id = mine.member_id
    where theirs.member_id = member and m.user_id = (select auth.uid()) and m.status = 'joined'
  )
$$;

create function private.is_me(member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where m.id = member and m.user_id = (select auth.uid()))
$$;

-- Someone with no phone or email, whom a leader answers for
create function private.has_no_account(member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where m.id = member and m.user_id is null)
$$;

create function private.can_run_team(team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.leads_team(team)
      or private.is_admin((select t.church_id from public.teams t where t.id = team))
$$;

-- Admins, and the leaders of a team the person is on, may speak for someone without an account
create function private.speaks_for(member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_no_account(member) and (
    private.leads_member(member)
    or private.is_admin((select m.church_id from public.members m where m.id = member))
  )
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Keeping things right

create function private.touch() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger members_touch before update on public.members for each row execute function private.touch();
create trigger events_touch before update on public.events for each row execute function private.touch();
create trigger assignments_touch before update on public.assignments for each row execute function private.touch();
create trigger away_days_touch before update on public.away_days for each row execute function private.touch();

-- At most two super admins, and never none while the church has anyone in it
create function private.check_super_admins() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  church uuid := coalesce(new.church_id, old.church_id);
  supers integer;
begin
  if not exists (select 1 from public.churches c where c.id = church) then
    return null; -- the church itself is being removed
  end if;
  select count(*) into supers from public.members m
  where m.church_id = church and m.role = 'super_admin' and m.status = 'joined';
  if supers > 2 then
    raise exception 'A church has at most two super admins.' using errcode = 'check_violation';
  end if;
  if supers = 0 then
    raise exception 'A church needs a super admin. Make someone else a super admin first.' using errcode = 'check_violation';
  end if;
  return null;
end $$;

create constraint trigger members_super_admins
  after insert or update or delete on public.members
  deferrable initially deferred
  for each row execute function private.check_super_admins();

-- The person in a place changing starts the asking again
create function private.reset_answer() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.member_id is distinct from old.member_id then
    if new.member_id is null then
      new.status := 'draft';
    elsif new.status = old.status then
      new.status := 'draft';
    end if;
    new.answered_at := null;
    new.answered_by := null;
  end if;
  return new;
end $$;

create trigger assignments_reset before update on public.assignments for each row execute function private.reset_answer();

-- Each child row's church is its parent's (the composite keys check it); these fill it in so
-- the app doesn't have to send it
create function private.church_of_team() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select t.church_id into new.church_id from public.teams t where t.id = new.team_id;
  return new;
end $$;

create trigger positions_church before insert or update on public.positions for each row execute function private.church_of_team();
create trigger team_members_church before insert or update on public.team_members for each row execute function private.church_of_team();
create trigger member_positions_church before insert or update on public.member_positions for each row execute function private.church_of_team();
create trigger assignments_church before insert or update on public.assignments for each row execute function private.church_of_team();

create function private.church_of_member() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select m.church_id into new.church_id from public.members m where m.id = new.member_id;
  return new;
end $$;

create trigger member_contacts_church before insert or update on public.member_contacts for each row execute function private.church_of_member();
create trigger away_days_church before insert or update on public.away_days for each row execute function private.church_of_member();

create function private.church_of_away_day() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select a.church_id into new.church_id from public.away_days a where a.id = new.away_day_id;
  return new;
end $$;

create trigger away_reasons_church before insert or update on public.away_reasons for each row execute function private.church_of_away_day();

-- ---------------------------------------------------------------------------------------------
-- Row-level security

alter table public.churches enable row level security;
alter table public.members enable row level security;
alter table public.member_contacts enable row level security;
alter table public.teams enable row level security;
alter table public.positions enable row level security;
alter table public.team_members enable row level security;
alter table public.member_positions enable row level security;
alter table public.events enable row level security;
alter table public.assignments enable row level security;
alter table public.away_days enable row level security;
alter table public.away_reasons enable row level security;
alter table public.booths enable row level security;

-- Nothing for people who aren't signed in; the join page uses church_for_code()
revoke all on public.churches, public.members, public.member_contacts, public.teams, public.positions,
  public.team_members, public.member_positions, public.events, public.assignments, public.away_days,
  public.away_reasons, public.booths from anon, authenticated;

-- The join code only through join_link_code(), for admins and leaders
grant select (id, name, time_zone, created_at) on public.churches to authenticated;
grant select on public.members, public.member_contacts, public.teams, public.positions,
  public.team_members, public.member_positions, public.events, public.assignments, public.away_days,
  public.away_reasons, public.booths to authenticated;
grant insert, update, delete on public.member_contacts, public.teams, public.positions,
  public.member_positions, public.events, public.assignments, public.away_days, public.away_reasons,
  public.booths to authenticated;
grant insert, delete on public.team_members to authenticated;
-- Only these can be changed directly; roles, status and who someone is go through the functions
grant update (name, time_zone) on public.churches to authenticated;
grant insert (church_id, name, status, invited_by, answered_by) on public.members to authenticated;
grant update (name, answered_by) on public.members to authenticated;
grant update (is_leader) on public.team_members to authenticated;

-- churches
create policy "members see their church" on public.churches for select to authenticated
  using (private.is_member(id) or private.has_asked(id));
create policy "admins rename their church" on public.churches for update to authenticated
  using (private.is_admin(id)) with check (private.is_admin(id));

-- members
create policy "who sees whom" on public.members for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_admin(church_id)
    or private.leads_any_team(church_id)
    or private.shares_team(id)
  );
create policy "admins and leaders invite and add people" on public.members for insert to authenticated
  with check (
    (private.is_admin(church_id) or private.leads_any_team(church_id))
    and status in ('invited', 'added')
    and invited_by = private.my_member(church_id)
  );
create policy "people rename themselves and those they look after" on public.members
  for update to authenticated
  using (user_id = (select auth.uid()) or private.is_admin(church_id) or private.leads_member(id) or invited_by = private.my_member(church_id))
  with check (user_id = (select auth.uid()) or private.is_admin(church_id) or private.leads_member(id) or invited_by = private.my_member(church_id));

-- member_contacts: the person, admins, their leaders and whoever invited them
create policy "contacts are seen by few" on public.member_contacts for select to authenticated
  using (
    private.is_me(member_id) or private.is_admin(church_id) or private.leads_member(member_id)
    or exists (select 1 from public.members m where m.id = member_id and m.invited_by = private.my_member(m.church_id))
  );
create policy "contacts are written by few" on public.member_contacts for all to authenticated
  using (
    private.is_me(member_id) or private.is_admin(church_id) or private.leads_member(member_id)
    or exists (select 1 from public.members m where m.id = member_id and m.invited_by = private.my_member(m.church_id))
  )
  with check (
    private.is_me(member_id) or private.is_admin(church_id) or private.leads_member(member_id)
    or exists (select 1 from public.members m where m.id = member_id and m.invited_by = private.my_member(m.church_id))
  );

-- teams
create policy "members see the teams" on public.teams for select to authenticated
  using (private.is_member(church_id));
create policy "admins add teams" on public.teams for insert to authenticated
  with check (private.is_admin(church_id));
create policy "admins and the team's leaders rename it" on public.teams for update to authenticated
  using (private.can_run_team(id)) with check (private.can_run_team(id));
create policy "admins remove teams" on public.teams for delete to authenticated
  using (private.is_admin(church_id));

-- positions
create policy "members see the positions" on public.positions for select to authenticated
  using (private.is_member(church_id));
create policy "leaders run their team's positions" on public.positions for all to authenticated
  using (private.can_run_team(team_id)) with check (private.can_run_team(team_id));

-- team_members: leaders add and take off people; only admins make leaders
create policy "who sees a team's people" on public.team_members for select to authenticated
  using (private.is_admin(church_id) or private.leads_any_team(church_id) or private.in_team(team_id));
create policy "leaders add people to their team" on public.team_members for insert to authenticated
  with check (
    private.is_admin(church_id)
    or (private.leads_team(team_id) and not is_leader)
  );
create policy "only admins make leaders" on public.team_members for update to authenticated
  using (private.is_admin(church_id)) with check (private.is_admin(church_id));
create policy "leaders take people off their team; anyone leaves one" on public.team_members for delete to authenticated
  using (private.is_admin(church_id) or (private.leads_team(team_id) and not is_leader) or private.is_me(member_id));

-- member_positions
create policy "who sees positions held" on public.member_positions for select to authenticated
  using (private.is_admin(church_id) or private.leads_any_team(church_id) or private.in_team(team_id));
create policy "leaders give positions" on public.member_positions for all to authenticated
  using (private.can_run_team(team_id)) with check (private.can_run_team(team_id));

-- events: everyone in the church sees them; admins (and the booth, signed in as one) make them
create policy "members see events" on public.events for select to authenticated
  using (private.is_member(church_id));
create policy "admins make events" on public.events for all to authenticated
  using (private.is_admin(church_id)) with check (private.is_admin(church_id));

-- assignments: a team's schedule is seen by the team; its leaders plan it; each person answers
-- their own through answer_place()
create policy "the team sees its schedule" on public.assignments for select to authenticated
  using (private.is_admin(church_id) or private.leads_team(team_id) or private.in_team(team_id));
create policy "leaders plan their team" on public.assignments for all to authenticated
  using (private.can_run_team(team_id)) with check (private.can_run_team(team_id));

-- away_days: the person, and those who look after them, see the dates
create policy "away days are seen by the person and their leaders" on public.away_days for select to authenticated
  using (private.is_me(member_id) or private.is_admin(church_id) or private.leads_member(member_id));
create policy "own away days, or for someone without a phone" on public.away_days
  for all to authenticated
  using (private.is_me(member_id) or private.speaks_for(member_id))
  with check (private.is_me(member_id) or private.speaks_for(member_id));

-- away_reasons: the person's own, unless they share it
create policy "a reason is the person's own" on public.away_reasons for select to authenticated
  using (exists (
    select 1 from public.away_days a where a.id = away_day_id and (
      private.is_me(a.member_id)
      or private.speaks_for(a.member_id)
      or (a.share_reason and (private.is_admin(a.church_id) or private.leads_member(a.member_id)))
    )
  ));
create policy "reasons are written by the person" on public.away_reasons for all to authenticated
  using (exists (select 1 from public.away_days a where a.id = away_day_id and (private.is_me(a.member_id) or private.speaks_for(a.member_id))))
  with check (exists (select 1 from public.away_days a where a.id = away_day_id and (private.is_me(a.member_id) or private.speaks_for(a.member_id))));

-- booths
create policy "admins see and connect booths" on public.booths for all to authenticated
  using (private.is_admin(church_id)) with check (private.is_admin(church_id));

-- ---------------------------------------------------------------------------------------------
-- Functions the app calls

-- Put a church online: the person becomes its first super admin
create function public.create_church(church_name text, your_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  church uuid;
  member uuid;
begin
  if me is null then
    raise exception 'Sign in first.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.churches (name) values (btrim(church_name)) returning id into church;
  insert into public.members (church_id, user_id, name, role, status, joined_at)
    values (church, me, btrim(your_name), 'super_admin', 'joined', now()) returning id into member;
  insert into public.member_contacts (member_id, church_id, email) values (member, church, (select auth.email()));
  return church;
end $$;

-- The church's name for its join link, shown before signing in
create function public.church_for_code(code text) returns table (id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name from public.churches c where c.join_code = code and length(code) >= 16
$$;

-- Ask to join with the church's link; a leader or admin lets them in
create function public.ask_to_join(code text, your_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  church uuid;
  member uuid;
begin
  if me is null then
    raise exception 'Sign in first.' using errcode = 'insufficient_privilege';
  end if;
  select c.id into church from public.churches c where c.join_code = code and length(code) >= 16;
  if church is null then
    raise exception 'That join link isn’t right. Ask the church for a new one.' using errcode = 'no_data_found';
  end if;
  select m.id into member from public.members m where m.church_id = church and m.user_id = me;
  if member is not null then
    update public.members set status = 'asked', joined_at = null where id = member and status = 'left';
    return member;
  end if;
  insert into public.members (church_id, user_id, name, status)
    values (church, me, btrim(your_name), 'asked') returning id into member;
  insert into public.member_contacts (member_id, church_id, email) values (member, church, (select auth.email()))
    on conflict do nothing;
  return member;
end $$;

-- Let in someone who asked
create function public.let_in(member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  church uuid;
begin
  select m.church_id into church from public.members m where m.id = member and m.status = 'asked';
  if church is null then
    raise exception 'They aren’t waiting to be let in.' using errcode = 'no_data_found';
  end if;
  if not (private.is_admin(church) or private.leads_any_team(church)) then
    raise exception 'Only an admin or a team leader can let people in.' using errcode = 'insufficient_privilege';
  end if;
  update public.members set status = 'joined', joined_at = now(), answered_by = null where id = member;
end $$;

-- Say no to someone who asked
create function public.turn_away(member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  church uuid;
begin
  select m.church_id into church from public.members m where m.id = member and m.status = 'asked';
  if church is null then
    raise exception 'They aren’t waiting to be let in.' using errcode = 'no_data_found';
  end if;
  if not (private.is_admin(church) or private.leads_any_team(church)) then
    raise exception 'Only an admin or a team leader can do that.' using errcode = 'insufficient_privilege';
  end if;
  delete from public.members where id = member;
end $$;

-- Take back an invitation not yet used: an admin, or whoever sent it
create function public.withdraw_invitation(member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  them record;
begin
  select m.id, m.church_id, m.invited_by into them from public.members m where m.id = member and m.status = 'invited';
  if them.id is null then
    raise exception 'That invitation has already been used or taken back.' using errcode = 'no_data_found';
  end if;
  if not (private.is_admin(them.church_id) or them.invited_by = private.my_member(them.church_id)) then
    raise exception 'Only an admin or whoever sent it can take an invitation back.' using errcode = 'insufficient_privilege';
  end if;
  delete from public.members where id = member;
end $$;

-- After signing in: every invitation sent to this person's email becomes theirs. The email is the
-- one they just proved with a code, so it can be trusted.
create function public.claim_invitations() returns setof uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  mail text := lower((select auth.email()));
  invite record;
  existing record;
begin
  if me is null or mail is null then
    return;
  end if;
  for invite in
    select m.id, m.church_id from public.members m
    join public.member_contacts c on c.member_id = m.id
    where lower(c.email) = mail and m.status = 'invited' and m.user_id is null
  loop
    select m.id, m.status into existing from public.members m where m.church_id = invite.church_id and m.user_id = me;
    if existing.id is not null then
      if existing.status in ('asked', 'left') then
        delete from public.members where id = existing.id;
      else
        continue; -- already in that church
      end if;
    end if;
    update public.members set user_id = me, status = 'joined', joined_at = now() where id = invite.id;
    return next invite.church_id;
  end loop;
end $$;

-- Make someone an admin, a super admin, or neither. Only super admins; at most two of them.
create function public.set_role(member uuid, new_role public.church_role) returns void
language plpgsql security definer set search_path = '' as $$
declare
  church uuid;
begin
  select m.church_id into church from public.members m where m.id = member and m.status = 'joined';
  if church is null then
    raise exception 'Only someone who has joined can have a role.' using errcode = 'no_data_found';
  end if;
  if not private.is_super_admin(church) then
    raise exception 'Only a super admin can change roles.' using errcode = 'insufficient_privilege';
  end if;
  update public.members set role = new_role where id = member;
end $$;

-- Leave a church (yourself), or take someone off it (an admin; only a super admin for an admin)
create function public.remove_member(member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  them record;
begin
  select m.id, m.church_id, m.role, m.user_id into them from public.members m where m.id = member and m.status <> 'left';
  if them.id is null then
    raise exception 'They aren’t in the church.' using errcode = 'no_data_found';
  end if;
  if not (
    them.user_id = (select auth.uid())
    or (private.is_admin(them.church_id) and them.role = 'member')
    or private.is_super_admin(them.church_id)
  ) then
    raise exception 'Only a super admin can take an admin off.' using errcode = 'insufficient_privilege';
  end if;
  delete from public.team_members where member_id = member;
  delete from public.member_contacts where member_id = member;
  update public.members set status = 'left', role = 'member', user_id = null, answered_by = null where id = member;
end $$;

-- Answer a place: I'll be there, or I can't. The person themselves, or whoever answers for
-- someone without a phone.
create function public.answer_place(place uuid, coming boolean, note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a record;
  me_member uuid;
begin
  select x.id, x.church_id, x.member_id, x.status into a from public.assignments x where x.id = place;
  if a.id is null or a.member_id is null then
    raise exception 'That place isn’t yours.' using errcode = 'no_data_found';
  end if;
  if not (private.is_me(a.member_id) or private.speaks_for(a.member_id) or private.can_run_team((select team_id from public.assignments where id = place))) then
    raise exception 'That place isn’t yours.' using errcode = 'insufficient_privilege';
  end if;
  if a.status = 'draft' then
    raise exception 'That place hasn’t been sent yet.' using errcode = 'check_violation';
  end if;
  me_member := private.my_member(a.church_id);
  update public.assignments
    set status = case when coming then 'yes'::public.serving_answer else 'no'::public.serving_answer end,
        answered_at = now(), answered_by = me_member, note = answer_place.note
    where id = place;
end $$;

-- A new join link (the old one stops working)
create function public.new_join_link(church uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  code text := replace(gen_random_uuid()::text, '-', '');
begin
  if not private.is_super_admin(church) then
    raise exception 'Only a super admin can make a new join link.' using errcode = 'insufficient_privilege';
  end if;
  update public.churches set join_code = code where id = church;
  return code;
end $$;

-- The join code is for admins and leaders, who hand it out
create function public.join_link_code(church uuid) returns text
language sql stable security definer set search_path = '' as $$
  select c.join_code from public.churches c
  where c.id = church and (private.is_admin(church) or private.leads_any_team(church))
$$;

revoke execute on function public.create_church(text, text), public.church_for_code(text),
  public.ask_to_join(text, text), public.let_in(uuid), public.turn_away(uuid), public.withdraw_invitation(uuid), public.claim_invitations(),
  public.set_role(uuid, public.church_role), public.remove_member(uuid),
  public.answer_place(uuid, boolean, text), public.new_join_link(uuid), public.join_link_code(uuid)
  from public, anon;
grant execute on function public.create_church(text, text), public.church_for_code(text),
  public.ask_to_join(text, text), public.let_in(uuid), public.turn_away(uuid), public.withdraw_invitation(uuid), public.claim_invitations(),
  public.set_role(uuid, public.church_role), public.remove_member(uuid),
  public.answer_place(uuid, boolean, text), public.new_join_link(uuid), public.join_link_code(uuid)
  to authenticated;
grant execute on function public.church_for_code(text) to anon;
