-- Voice Verses Online, part 3c: on the day (approved mock-up docs/design/serving-teams.html
-- screen 5; D57). People check in on their phone when they arrive, or a leader ticks them; whoever
-- isn't here yet is shown, with a message or a stand-in in one press. A stand-in is a swap a
-- leader asks for on the day: anyone who serves in that position and is free then can take it, and
-- is checked in at once. The booth keeps today's schedule (in the app, D57).

-- When someone arrived, and who ticked it (themselves, or a leader)
alter table public.assignments
  add column checked_in_at timestamptz,
  add column checked_in_by uuid references public.members (id) on delete set null;

-- A swap is asked by the person in the place; a stand-in by a leader on the day, for someone who
-- isn't here (for_member)
alter table public.swaps
  add column kind text not null default 'swap' check (kind in ('swap', 'stand_in')),
  add column for_member uuid references public.members (id) on delete set null;

-- Someone else in the place hasn't arrived: their check-in goes, unless it is set in the same change
create function private.reset_check_in() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.member_id is distinct from old.member_id and new.checked_in_at is not distinct from old.checked_in_at then
    new.checked_in_at := null;
    new.checked_in_by := null;
  end if;
  return new;
end $$;
create trigger assignments_reset_check_in before update on public.assignments
  for each row execute function private.reset_check_in();
revoke all on function private.reset_check_in() from public;

-- The day of a service: from 4 hours before it starts until 6 hours after
create function private.on_the_day(event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e
    where e.id = event and now() >= e.starts_at - interval '4 hours' and now() <= e.starts_at + interval '6 hours'
  )
$$;
revoke all on function private.on_the_day(uuid) from public;
grant execute on function private.on_the_day(uuid) to authenticated;

-- I'm here (or a leader ticks someone); false takes it back
create function public.check_in(place uuid, here boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a record;
  me uuid;
begin
  select x.id, x.church_id, x.team_id, x.event_id, x.member_id, x.status into a from public.assignments x where x.id = place;
  if a.id is null or a.member_id is null then
    raise exception 'That place isn’t yours.' using errcode = 'no_data_found';
  end if;
  if not (private.is_me(a.member_id) or private.speaks_for(a.member_id) or private.can_run_team(a.team_id)) then
    raise exception 'That place isn’t yours.' using errcode = 'insufficient_privilege';
  end if;
  if a.status not in ('asked', 'yes') then
    raise exception 'Only someone asked to serve checks in.' using errcode = 'check_violation';
  end if;
  if not private.on_the_day(a.event_id) then
    raise exception 'Checking in opens 4 hours before the service.' using errcode = 'check_violation';
  end if;
  me := private.my_member(a.church_id);
  if here then
    -- Here: they're serving, whatever they had answered
    update public.assignments
      set checked_in_at = coalesce(checked_in_at, now()), checked_in_by = coalesce(checked_in_by, me),
          status = 'yes', answered_at = coalesce(answered_at, now()), answered_by = coalesce(answered_by, me)
      where id = place;
  else
    update public.assignments set checked_in_at = null, checked_in_by = null where id = place;
  end if;
end $$;

-- A leader asks for a stand-in on the day, for someone who isn't here yet
create function public.ask_stand_in(place uuid, note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  a record;
  me uuid;
  new_id uuid;
begin
  select x.id, x.church_id, x.team_id, x.event_id, x.member_id, x.checked_in_at into a from public.assignments x where x.id = place;
  if a.id is null or not private.can_run_team(a.team_id) then
    raise exception 'Only the team’s leaders ask for a stand-in.' using errcode = 'insufficient_privilege';
  end if;
  if a.member_id is null or a.checked_in_at is not null then
    raise exception 'Someone is already here for that place.' using errcode = 'check_violation';
  end if;
  if not private.on_the_day(a.event_id) then
    raise exception 'A stand-in is asked for on the day.' using errcode = 'check_violation';
  end if;
  me := private.my_member(a.church_id);
  update public.swaps s set state = 'withdrawn', decided_at = now() where s.assignment_id = place and s.state = 'open';
  insert into public.swaps (assignment_id, team_id, asked_by, note, kind, for_member)
    values (place, a.team_id, me, nullif(btrim(note), ''), 'stand_in', a.member_id)
    returning swaps.id into new_id;
  return new_id;
end $$;

-- Take a swap (as before); a stand-in is checked in as they take it
create or replace function public.take_swap(swap uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s record;
  me uuid;
begin
  select x.id, x.church_id, x.assignment_id, x.kind into s from public.swaps x where x.id = swap;
  if s.id is null then
    raise exception 'That swap has gone.' using errcode = 'no_data_found';
  end if;
  me := private.my_member(s.church_id);
  if me is null or not private.can_take_swap(swap, me) then
    raise exception 'That swap is taken, or isn’t one you can take.' using errcode = 'insufficient_privilege';
  end if;
  update public.swaps set state = 'taken', taken_by = me, decided_at = now() where id = swap;
  perform set_config('vv.swap', 'on', true);
  update public.assignments
    set member_id = me, status = 'yes', answered_at = now(), answered_by = me, note = null,
        checked_in_at = case when s.kind = 'stand_in' then now() end,
        checked_in_by = case when s.kind = 'stand_in' then me end
    where id = s.assignment_id;
  perform set_config('vv.swap', 'off', true);
end $$;

revoke execute on function public.check_in(uuid, boolean), public.ask_stand_in(uuid, text) from public, anon;
grant execute on function public.check_in(uuid, boolean), public.ask_stand_in(uuid, text) to authenticated;
