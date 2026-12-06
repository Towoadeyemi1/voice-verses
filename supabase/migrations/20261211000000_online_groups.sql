-- Voice Verses Online, part 4a: groups, several teams and moving between teams (approved mock-up
-- docs/design/serving-teams.html screen 8; D58).
--   * Groups are people from any team, to message together: "All workers" and "Heads of
--     department" keep up by themselves; admins make others, from people or whole teams. A group
--     has no schedule of its own.
--   * Someone moves from one team to another: their planned dates in the old team are handed back
--     (open for its leader now) or kept until done, then they leave it. What they served stays
--     with them, and both teams' leaders are told.
--   * Taking someone off a team no longer empties the places they served before: only the places
--     still to come open for the leader.

-- ---------------------------------------------------------------------------------------------
-- What someone served stays with them

-- A place belonged to "someone on this team"; leaving the team emptied every place they had
-- ever served. It now belongs to the person, and leaving opens only the places still to come.
alter table public.assignments drop constraint assignments_team_id_member_id_fkey;
alter table public.assignments
  add constraint assignments_member_fkey foreign key (member_id, church_id) references public.members (id, church_id) on delete set null (member_id);

-- Only someone on the team (and not on their way out of it) goes into a new place
create function private.on_the_team() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.member_id is not null
    and (tg_op = 'INSERT' or new.member_id is distinct from old.member_id or new.team_id is distinct from old.team_id)
    and not exists (
      select 1 from public.team_members tm
      where tm.team_id = new.team_id and tm.member_id = new.member_id and tm.leaving_after is null
    ) then
    raise exception 'Only someone on the team can be put in a place.' using errcode = 'foreign_key_violation';
  end if;
  return new;
end $$;

-- Someone moving on: they stay on the team until their last planned date, then leave it
alter table public.team_members
  add column leaving_after date,
  add column moving_to uuid;
alter table public.team_members
  add constraint team_members_moving_to_fkey foreign key (moving_to, church_id) references public.teams (id, church_id) on delete set null (moving_to);

create trigger assignments_on_the_team before insert or update on public.assignments
  for each row execute function private.on_the_team();

-- Leaving a team opens the places still to come (the leader sees them open); the past stays
create function private.open_places_left() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.assignments a set member_id = null
    from public.events e
    where e.id = a.event_id and a.team_id = old.team_id and a.member_id = old.member_id and e.starts_at > now();
  return null;
end $$;
create trigger team_members_open_places after delete on public.team_members
  for each row execute function private.open_places_left();

revoke all on function private.on_the_team(), private.open_places_left() from public;

-- And they still see it after leaving the team (what was sent to them, never a leader's draft)
create policy "you see what you served" on public.assignments for select to authenticated
  using (private.is_me(member_id) and status <> 'draft');

-- ---------------------------------------------------------------------------------------------
-- Moving between teams

-- Move someone from one team to another: an admin, or someone who leads both teams. Handing back
-- opens their planned dates in the old team now; keeping them leaves the old team after the last.
-- Returns the places handed back and, when kept, the last day they serve there.
create function public.move_to_team(member uuid, from_team uuid, to_team uuid, to_position uuid default null, hand_back boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  church uuid;
  tz text;
  future uuid[];
  last_day date;
begin
  select t.church_id, c.time_zone into church, tz from public.teams t join public.churches c on c.id = t.church_id where t.id = from_team;
  if church is null or not exists (select 1 from public.teams t where t.id = to_team and t.church_id = church) or from_team = to_team then
    raise exception 'Choose the team they move to.' using errcode = 'check_violation';
  end if;
  if not (private.is_admin(church) or (private.leads_team(from_team) and private.leads_team(to_team))) then
    raise exception 'Only an admin, or someone who leads both teams, moves people between them.' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.team_members tm where tm.team_id = from_team and tm.member_id = member) then
    raise exception 'They aren’t on that team.' using errcode = 'check_violation';
  end if;
  if to_position is not null and not exists (select 1 from public.positions p where p.id = to_position and p.team_id = to_team) then
    raise exception 'Choose a position on the team they move to.' using errcode = 'check_violation';
  end if;

  insert into public.team_members (team_id, member_id) values (to_team, member)
    on conflict (team_id, member_id) do update set leaving_after = null, moving_to = null;
  if to_position is not null then
    insert into public.member_positions (team_id, member_id, position_id) values (to_team, member, to_position)
      on conflict do nothing;
  end if;

  select coalesce(array_agg(a.id order by e.starts_at), '{}'), max((e.starts_at at time zone tz)::date)
    into future, last_day
    from public.assignments a join public.events e on e.id = a.event_id
    where a.team_id = from_team and a.member_id = member and e.starts_at > now() and a.status in ('draft', 'asked', 'yes');

  if hand_back or last_day is null then
    delete from public.team_members tm where tm.team_id = from_team and tm.member_id = member;
    return jsonb_build_object('handed_back', to_jsonb(future), 'keeps_until', null);
  end if;
  update public.team_members tm set leaving_after = last_day, moving_to = to_team
    where tm.team_id = from_team and tm.member_id = member;
  return jsonb_build_object('handed_back', '[]'::jsonb, 'keeps_until', last_day);
end $$;

-- People who kept their dates leave the old team once the last one is past (run as pages load)
create function public.tidy_moves(church uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if not private.is_member(church) then
    return 0;
  end if;
  delete from public.team_members tm
    using public.churches c
    where c.id = church and tm.church_id = church and tm.leaving_after is not null
      and tm.leaving_after < (now() at time zone c.time_zone)::date;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Groups

create type public.group_kind as enum ('all_workers', 'heads', 'chosen');

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  kind public.group_kind not null default 'chosen',
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (id, church_id),
  foreign key (created_by, church_id) references public.members (id, church_id) on delete set null (created_by)
);
-- One "All workers" and one "Heads of department" in each church
create unique index groups_standard on public.groups (church_id, kind) where kind <> 'chosen';

-- Chosen by name, and whole teams
create table public.group_people (
  group_id uuid not null,
  member_id uuid not null,
  church_id uuid not null,
  primary key (group_id, member_id),
  foreign key (group_id, church_id) references public.groups (id, church_id) on delete cascade,
  foreign key (member_id, church_id) references public.members (id, church_id) on delete cascade
);
create table public.group_teams (
  group_id uuid not null,
  team_id uuid not null,
  church_id uuid not null,
  primary key (group_id, team_id),
  foreign key (group_id, church_id) references public.groups (id, church_id) on delete cascade,
  foreign key (team_id, church_id) references public.teams (id, church_id) on delete cascade
);

create function private.church_of_group() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select g.church_id into new.church_id from public.groups g where g.id = new.group_id;
  return new;
end $$;
create trigger group_people_church before insert or update on public.group_people for each row execute function private.church_of_group();
create trigger group_teams_church before insert or update on public.group_teams for each row execute function private.church_of_group();

-- Every church has the two that keep up by themselves
create function private.standard_groups() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.groups (church_id, name, kind) values (new.id, 'All workers', 'all_workers'), (new.id, 'Heads of department', 'heads');
  return null;
end $$;
create trigger churches_standard_groups after insert on public.churches for each row execute function private.standard_groups();
insert into public.groups (church_id, name, kind)
  select c.id, x.name, x.kind::public.group_kind from public.churches c, (values ('All workers', 'all_workers'), ('Heads of department', 'heads')) x(name, kind);

-- Who is in a group: everyone on a team, every team's leaders, or those chosen and whole teams
create function private.group_people(grp uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select tm.member_id from public.groups g join public.team_members tm on tm.church_id = g.church_id
    where g.id = grp and g.kind = 'all_workers'
  union
  select tm.member_id from public.groups g join public.team_members tm on tm.church_id = g.church_id and tm.is_leader
    where g.id = grp and g.kind = 'heads'
  union
  select gp.member_id from public.group_people gp where gp.group_id = grp
  union
  select tm.member_id from public.group_teams gt join public.team_members tm on tm.team_id = gt.team_id where gt.group_id = grp
$$;

create function private.in_group(grp uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.group_people(grp) x join public.members m on m.id = x
    where m.user_id = (select auth.uid())
  )
$$;

create function private.is_chosen_group(grp uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.groups g where g.id = grp and g.kind = 'chosen')
$$;

revoke all on function private.church_of_group(), private.standard_groups() from public;
revoke all on function private.group_people(uuid), private.in_group(uuid), private.is_chosen_group(uuid) from public;
grant execute on function private.group_people(uuid), private.in_group(uuid), private.is_chosen_group(uuid) to authenticated;

alter table public.groups enable row level security;
alter table public.group_people enable row level security;
alter table public.group_teams enable row level security;
revoke all on public.groups, public.group_people, public.group_teams from anon, authenticated;
grant select on public.groups, public.group_people, public.group_teams to authenticated;
grant insert (church_id, name, created_by) on public.groups to authenticated;
grant update (name) on public.groups to authenticated;
grant delete on public.groups to authenticated;
grant insert (group_id, member_id), delete on public.group_people to authenticated;
grant insert (group_id, team_id), delete on public.group_teams to authenticated;

-- Admins make and look after groups; someone in a group sees its name (on its messages)
create policy "admins and the group's people see it" on public.groups for select to authenticated
  using (private.is_admin(church_id) or private.in_group(id));
create policy "admins make groups" on public.groups for insert to authenticated
  with check (private.is_admin(church_id) and kind = 'chosen');
create policy "admins rename the groups they made" on public.groups for update to authenticated
  using (private.is_admin(church_id) and kind = 'chosen') with check (private.is_admin(church_id) and kind = 'chosen');
create policy "admins remove the groups they made" on public.groups for delete to authenticated
  using (private.is_admin(church_id) and kind = 'chosen');

create policy "admins see who is chosen" on public.group_people for select to authenticated
  using (private.is_admin(church_id));
create policy "admins choose people" on public.group_people for insert to authenticated
  with check (private.is_admin(church_id) and private.is_chosen_group(group_id));
create policy "admins take people out" on public.group_people for delete to authenticated
  using (private.is_admin(church_id));
create policy "admins see whole teams in it" on public.group_teams for select to authenticated
  using (private.is_admin(church_id));
create policy "admins add whole teams" on public.group_teams for insert to authenticated
  with check (private.is_admin(church_id) and private.is_chosen_group(group_id));
create policy "admins take teams out" on public.group_teams for delete to authenticated
  using (private.is_admin(church_id));

-- ---------------------------------------------------------------------------------------------
-- Messages to a group

alter table public.messages alter column team_id drop not null;
alter table public.messages add column group_id uuid;
alter table public.messages
  add constraint messages_group_fkey foreign key (group_id, church_id) references public.groups (id, church_id) on delete cascade,
  add constraint messages_team_or_group check ((team_id is null) <> (group_id is null));
create index messages_group on public.messages (group_id, created_at desc) where group_id is not null;

create function private.church_of_team_or_group() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.team_id is not null then
    select t.church_id into new.church_id from public.teams t where t.id = new.team_id;
  else
    select g.church_id into new.church_id from public.groups g where g.id = new.group_id;
  end if;
  return new;
end $$;
revoke all on function private.church_of_team_or_group() from public;
drop trigger messages_church on public.messages;
create trigger messages_church before insert or update on public.messages for each row execute function private.church_of_team_or_group();

-- Who may look after a message: the team's leaders, or for a group an admin
create function private.runs_message(team uuid, grp uuid, church uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when team is not null then private.can_run_team(team) else grp is not null and private.is_admin(church) end
$$;
revoke all on function private.runs_message(uuid, uuid, uuid) from public;
grant execute on function private.runs_message(uuid, uuid, uuid) to authenticated;

drop policy "seen by whom it went to, its writer and the team's leaders" on public.messages;
drop policy "the team's leaders pin messages" on public.messages;
drop policy "the writer or the team's leaders take a message back" on public.messages;
drop policy "who read it" on public.message_recipients;
create policy "seen by whom it went to, its writer and the team's leaders" on public.messages
  for select to authenticated
  using (private.runs_message(team_id, group_id, church_id) or private.got_message(id));
create policy "the team's leaders pin messages" on public.messages for update to authenticated
  using (private.runs_message(team_id, group_id, church_id)) with check (private.runs_message(team_id, group_id, church_id));
create policy "the writer or the team's leaders take a message back" on public.messages for delete to authenticated
  using (private.runs_message(team_id, group_id, church_id) or private.is_me(author_id));
create policy "who read it" on public.message_recipients for select to authenticated
  using (
    private.is_me(member_id)
    or exists (
      select 1 from public.messages x
      where x.id = message_id and (private.runs_message(x.team_id, x.group_id, x.church_id) or private.is_me(x.author_id))
    )
  );

-- Write once to a group: in the app at once, by email for those who chose it
create function public.send_group_message(grp uuid, body text, pinned boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  church uuid;
  me uuid;
  msg uuid;
begin
  select g.church_id into church from public.groups g where g.id = grp;
  if church is null or not private.is_admin(church) then
    raise exception 'Only an admin writes to a group.' using errcode = 'insufficient_privilege';
  end if;
  me := private.my_member(church);
  insert into public.messages (group_id, author_id, sent_to, body, pinned)
    values (grp, me, 'team', btrim(body), coalesce(pinned, false))
    returning id into msg;
  insert into public.message_recipients (message_id, member_id)
    select distinct msg, x from private.group_people(grp) x join public.members m on m.id = x
    where m.status = 'joined' and x is distinct from me;
  if not exists (select 1 from public.message_recipients r where r.message_id = msg) then
    raise exception 'Nobody is in that group yet.' using errcode = 'check_violation';
  end if;
  return msg;
end $$;

-- A reply stays with its team or group
create or replace function public.reply(message uuid, body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  parent record;
  me uuid;
  msg uuid;
begin
  select x.id, x.church_id, x.team_id, x.group_id, x.author_id, x.reply_to into parent from public.messages x where x.id = message;
  if parent.id is null or not (private.got_message(message) or private.runs_message(parent.team_id, parent.group_id, parent.church_id)) then
    raise exception 'That message isn’t one of yours.' using errcode = 'insufficient_privilege';
  end if;
  if parent.reply_to is not null then
    -- a reply to a reply belongs to the first message
    select x.id, x.church_id, x.team_id, x.group_id, x.author_id, x.reply_to into parent from public.messages x where x.id = parent.reply_to;
  end if;
  me := private.my_member(parent.church_id);
  if me is null then
    raise exception 'Only people in the church can reply.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.messages (team_id, group_id, author_id, sent_to, reply_to, body)
    select parent.team_id, parent.group_id, me, 'team', parent.id, btrim(body)
    returning id into msg;
  insert into public.message_recipients (message_id, member_id)
    select msg, x.member_id from (
      select r.member_id from public.message_recipients r where r.message_id = parent.id
      union select parent.author_id
    ) x
    where x.member_id is not null and x.member_id <> me;
  return msg;
end $$;

revoke execute on function public.move_to_team(uuid, uuid, uuid, uuid, boolean), public.tidy_moves(uuid), public.send_group_message(uuid, text, boolean) from public, anon;
grant execute on function public.move_to_team(uuid, uuid, uuid, uuid, boolean), public.tidy_moves(uuid), public.send_group_message(uuid, text, boolean) to authenticated;
