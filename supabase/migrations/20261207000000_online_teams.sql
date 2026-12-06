-- Voice Verses Online, part 2: teams and leaders, who serves when, the volunteer's phone and
-- away days (approved mock-up docs/design/serving-teams.html screens 1, 2, 3 and 6; D53, D54).
-- Adds what the schedule needs on top of part 1's tables: the team's rules, the most a person
-- will serve, places a service doesn't need, who asked and when, sending requests, and seeing
-- who already serves elsewhere at the same time.

-- The team's rules: the most each person serves in a month, and how far ahead to ask
alter table public.teams
  add column most_a_month smallint not null default 2 check (most_a_month between 1 and 31),
  add column ask_weeks_ahead smallint not null default 2 check (ask_weeks_ahead between 0 and 12);

-- The most a person will serve in a month (their own choice; null: the team's rule)
alter table public.members
  add column most_a_month smallint check (most_a_month is null or most_a_month between 1 and 31);
grant update (most_a_month) on public.members to authenticated;

-- A position this service doesn't need ("Bible study isn't streamed"), and who asked, when
alter table public.assignments
  add column not_needed boolean not null default false,
  add column asked_by uuid references public.members (id) on delete set null,
  add column asked_at timestamptz,
  add constraint assignments_not_needed_is_empty check (not not_needed or member_id is null);
create unique index assignments_not_needed_once on public.assignments (event_id, position_id) where not_needed;

-- "People are asked when you press Send; nobody is told before": a volunteer sees their team's
-- places once sent, never the leader's plan
drop policy "the team sees its schedule" on public.assignments;
create policy "the team sees what was sent" on public.assignments for select to authenticated
  using (private.is_admin(church_id) or private.leads_team(team_id) or (private.in_team(team_id) and status <> 'draft'));

-- Someone else in the place starts the asking again, from the beginning
create or replace function private.reset_answer() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.member_id is distinct from old.member_id then
    if new.member_id is null then
      new.status := 'draft';
    elsif new.status = old.status then
      new.status := 'draft';
    end if;
    new.answered_at := null;
    new.answered_by := null;
    new.note := null;
    if new.status = 'draft' then
      new.asked_at := null;
      new.asked_by := null;
    end if;
  end if;
  if new.member_id is not null then
    new.not_needed := false;
  end if;
  return new;
end $$;

-- Send the leader's planned places: each person is asked now, by this leader
create function public.send_requests(team uuid, places uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid;
  n integer;
begin
  if not private.can_run_team(team) then
    raise exception 'Only the team’s leaders can ask people to serve.' using errcode = 'insufficient_privilege';
  end if;
  me := private.my_member((select t.church_id from public.teams t where t.id = team));
  update public.assignments a
    set status = 'asked', asked_by = me, asked_at = now()
    where a.team_id = team and a.id = any (places) and a.status = 'draft' and a.member_id is not null;
  get diagnostics n = row_count;
  return n;
end $$;

-- Who on this team already serves on another team between these times (screen 2, "Fill the open
-- places" never offers them). Only for the team's leaders and admins; says the other team's
-- name, never what anyone answered.
create function public.serving_elsewhere(team uuid, from_at timestamptz, until_at timestamptz)
returns table (member_id uuid, event_id uuid, team_name text)
language sql stable security definer set search_path = '' as $$
  select a.member_id, a.event_id, t.name
  from public.assignments a
  join public.teams t on t.id = a.team_id
  join public.events e on e.id = a.event_id
  where private.can_run_team(team)
    and a.team_id <> team
    and a.member_id in (select tm.member_id from public.team_members tm where tm.team_id = team)
    and a.status in ('draft', 'asked', 'yes')
    and e.starts_at >= from_at and e.starts_at < until_at
$$;

revoke execute on function public.send_requests(uuid, uuid[]), public.serving_elsewhere(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.send_requests(uuid, uuid[]), public.serving_elsewhere(uuid, timestamptz, timestamptz) to authenticated;

-- Answer a place: a place still being planned isn't the volunteer's yet, so it says so the same
-- way as anyone else's (nothing tells them it is planned)
create or replace function public.answer_place(place uuid, coming boolean, note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a record;
  me_member uuid;
  runs boolean;
begin
  select x.id, x.church_id, x.member_id, x.status, x.team_id into a from public.assignments x where x.id = place;
  if a.id is null or a.member_id is null then
    raise exception 'That place isn’t yours.' using errcode = 'no_data_found';
  end if;
  runs := private.can_run_team(a.team_id);
  if not (runs or ((private.is_me(a.member_id) or private.speaks_for(a.member_id)) and a.status <> 'draft')) then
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
