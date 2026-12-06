-- Voice Verses Online, part 3a: messages to a team, swaps, and email (approved mock-up
-- docs/design/serving-teams.html screens 2, 3 and 4; D53, D54, D55).
--   * A leader writes once to the whole team, everyone serving at one service, one position, the
--     leaders, or one person. Who it went to is fixed when it is sent, so "4 of 5 read" stays true.
--     Each person reads it in the app, and by email if they chose to.
--   * A volunteer who can't keep a place asks for a swap; someone who holds the same position takes
--     it with one press, the schedule changes and the leader sees who swapped.
--   * The booth sends each service's run sheet (its parts and times, never words of songs or
--     scriptures), so a message can carry it.

-- ---------------------------------------------------------------------------------------------
-- How each person hears beyond the app: by email, if they chose it (on unless they turn it off)

alter table public.members add column hear_by_email boolean not null default true;
grant update (hear_by_email) on public.members to authenticated;

-- The run sheet: [{ "name", "section", "about", "start", "minutes" }], start in minutes after the service starts
alter table public.events add column parts jsonb check (parts is null or (jsonb_typeof(parts) = 'array' and jsonb_array_length(parts) <= 80));

-- ---------------------------------------------------------------------------------------------
-- Messages

create type public.message_to as enum ('team', 'serving', 'position', 'leaders', 'person');

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null,
  team_id uuid not null,
  author_id uuid,
  sent_to public.message_to not null,
  -- serving: everyone asked or coming at this event; also the event whose run sheet is attached
  event_id uuid,
  position_id uuid,
  person_id uuid,
  reply_to uuid references public.messages (id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  pinned boolean not null default false,
  run_sheet boolean not null default false,
  ask_coming boolean not null default false,
  created_at timestamptz not null default now(),
  reminded_at timestamptz,
  unique (id, church_id),
  foreign key (team_id, church_id) references public.teams (id, church_id) on delete cascade,
  foreign key (author_id, church_id) references public.members (id, church_id) on delete set null (author_id),
  foreign key (event_id, church_id) references public.events (id, church_id) on delete set null (event_id),
  foreign key (position_id, team_id) references public.positions (id, team_id) on delete set null (position_id),
  foreign key (person_id, church_id) references public.members (id, church_id) on delete cascade
);
create index messages_team on public.messages (team_id, created_at desc);

-- Who a message went to, when they read it, whether they're coming (when asked) and when it was emailed
create table public.message_recipients (
  message_id uuid not null,
  member_id uuid not null,
  church_id uuid not null,
  read_at timestamptz,
  coming boolean,
  emailed_at timestamptz,
  primary key (message_id, member_id),
  foreign key (message_id, church_id) references public.messages (id, church_id) on delete cascade,
  foreign key (member_id, church_id) references public.members (id, church_id) on delete cascade
);
create index message_recipients_member on public.message_recipients (member_id);

-- ---------------------------------------------------------------------------------------------
-- Swaps

create type public.swap_state as enum ('open', 'taken', 'withdrawn');

create table public.swaps (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null,
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  team_id uuid not null,
  -- who asked (the person in the place), and whom: one person, or anyone who holds the position
  asked_by uuid not null,
  offered_to uuid,
  note text check (note is null or length(note) <= 300),
  state public.swap_state not null default 'open',
  taken_by uuid,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  foreign key (team_id, church_id) references public.teams (id, church_id) on delete cascade,
  foreign key (asked_by, church_id) references public.members (id, church_id) on delete cascade,
  foreign key (offered_to, church_id) references public.members (id, church_id) on delete cascade,
  foreign key (taken_by, church_id) references public.members (id, church_id) on delete set null (taken_by)
);
create unique index swaps_one_open on public.swaps (assignment_id) where state = 'open';
create index swaps_team on public.swaps (team_id, state);

-- ---------------------------------------------------------------------------------------------
-- Keeping things right

create trigger messages_church before insert or update on public.messages for each row execute function private.church_of_team();
create trigger swaps_church before insert or update on public.swaps for each row execute function private.church_of_team();

create function private.church_of_message() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select m.church_id into new.church_id from public.messages m where m.id = new.message_id;
  return new;
end $$;
create trigger message_recipients_church before insert or update on public.message_recipients for each row execute function private.church_of_message();

-- A swap taken moves the place to the person who took it, who has already said yes: the answer
-- isn't reset as it is when a leader puts someone else in
create or replace function private.reset_answer() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.member_id is distinct from old.member_id and coalesce(current_setting('vv.swap', true), '') <> 'on' then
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

-- A place someone else is now in, or that nobody is in, has no open swap
create function private.close_swaps() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.member_id is distinct from old.member_id then
    update public.swaps s set state = 'withdrawn', decided_at = now()
      where s.assignment_id = new.id and s.state = 'open';
  end if;
  return null;
end $$;
create trigger assignments_close_swaps after update on public.assignments for each row execute function private.close_swaps();

-- Is this person a recipient of this message, or its author?
create function private.got_message(message uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.message_recipients r join public.members m on m.id = r.member_id
    where r.message_id = message and m.user_id = (select auth.uid())
  ) or exists (
    select 1 from public.messages x join public.members m on m.id = x.author_id
    where x.id = message and m.user_id = (select auth.uid())
  )
$$;

-- Holds this position on the team, has joined, and isn't the one asking
create function private.can_take_swap(swap uuid, member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.swaps s
    join public.assignments a on a.id = s.assignment_id
    join public.member_positions mp on mp.team_id = s.team_id and mp.position_id = a.position_id and mp.member_id = member
    join public.members m on m.id = member and m.status = 'joined'
    where s.id = swap and s.state = 'open' and member <> s.asked_by
      and (s.offered_to is null or s.offered_to = member)
      and not exists (
        select 1 from public.assignments b
        where b.event_id = a.event_id and b.member_id = member and b.status in ('asked', 'yes')
      )
  )
$$;

revoke all on function private.got_message(uuid), private.can_take_swap(uuid, uuid), private.church_of_message(), private.close_swaps() from public;
grant execute on function private.got_message(uuid), private.can_take_swap(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Row-level security

alter table public.messages enable row level security;
alter table public.message_recipients enable row level security;
alter table public.swaps enable row level security;
revoke all on public.messages, public.message_recipients, public.swaps from anon, authenticated;

-- Messages are written through send_message() and reply(); only pinning is a direct change
grant select on public.messages, public.message_recipients, public.swaps to authenticated;
grant update (pinned) on public.messages to authenticated;
grant delete on public.messages to authenticated;

create policy "seen by whom it went to, its writer and the team's leaders" on public.messages
  for select to authenticated
  using (private.can_run_team(team_id) or private.got_message(id));
create policy "the team's leaders pin messages" on public.messages for update to authenticated
  using (private.can_run_team(team_id)) with check (private.can_run_team(team_id));
create policy "the writer or the team's leaders take a message back" on public.messages for delete to authenticated
  using (private.can_run_team(team_id) or private.is_me(author_id));

-- Who read it: each person sees their own; the writer, the team's leaders and admins see everyone's
create policy "who read it" on public.message_recipients for select to authenticated
  using (
    private.is_me(member_id)
    or exists (
      select 1 from public.messages x
      where x.id = message_id and (private.can_run_team(x.team_id) or private.is_me(x.author_id))
    )
  );

-- Swaps: seen by the team (who can swap, never why someone can't serve) and admins
create policy "the team sees its swaps" on public.swaps for select to authenticated
  using (private.in_team(team_id) or private.can_run_team(team_id));

-- ---------------------------------------------------------------------------------------------
-- Functions the app calls

-- Write to the team. Only its leaders (and admins) write to it; replies go through reply().
create function public.send_message(
  team uuid,
  sent_to public.message_to,
  body text,
  for_event uuid default null,
  for_position uuid default null,
  for_person uuid default null,
  pinned boolean default false,
  run_sheet boolean default false,
  ask_coming boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  church uuid;
  me uuid;
  msg uuid;
begin
  if not private.can_run_team(team) then
    raise exception 'Only the team’s leaders can write to the whole team.' using errcode = 'insufficient_privilege';
  end if;
  select t.church_id into church from public.teams t where t.id = team;
  me := private.my_member(church);
  if sent_to = 'serving' and (for_event is null or not exists (select 1 from public.events e where e.id = for_event and e.church_id = church)) then
    raise exception 'Choose the service.' using errcode = 'check_violation';
  end if;
  if run_sheet and (for_event is null or not exists (select 1 from public.events e where e.id = for_event and e.church_id = church)) then
    raise exception 'Choose the service whose run sheet goes with it.' using errcode = 'check_violation';
  end if;
  if sent_to = 'position' and (for_position is null or not exists (select 1 from public.positions p where p.id = for_position and p.team_id = team)) then
    raise exception 'Choose the position.' using errcode = 'check_violation';
  end if;
  if sent_to = 'person' and (for_person is null or not exists (select 1 from public.team_members tm where tm.team_id = team and tm.member_id = for_person)) then
    raise exception 'Choose someone on the team.' using errcode = 'check_violation';
  end if;
  insert into public.messages (team_id, author_id, sent_to, event_id, position_id, person_id, body, pinned, run_sheet, ask_coming)
    values (team, me, sent_to,
      case when sent_to = 'serving' or run_sheet then for_event end,
      case when sent_to = 'position' then for_position end,
      case when sent_to = 'person' then for_person end,
      btrim(body), coalesce(pinned, false), coalesce(run_sheet, false), coalesce(ask_coming, false))
    returning id into msg;
  insert into public.message_recipients (message_id, member_id)
    select distinct msg, tm.member_id
    from public.team_members tm join public.members m on m.id = tm.member_id
    where tm.team_id = team and m.status = 'joined' and tm.member_id is distinct from me
      and case sent_to
        when 'team' then true
        when 'leaders' then tm.is_leader
        when 'person' then tm.member_id = for_person
        when 'position' then exists (select 1 from public.member_positions mp where mp.team_id = team and mp.member_id = tm.member_id and mp.position_id = for_position)
        when 'serving' then exists (select 1 from public.assignments a where a.team_id = team and a.event_id = for_event and a.member_id = tm.member_id and a.status in ('asked', 'yes'))
      end;
  if not exists (select 1 from public.message_recipients r where r.message_id = msg) then
    raise exception 'Nobody is in that group yet.' using errcode = 'check_violation';
  end if;
  return msg;
end $$;

-- Reply to a message: everyone it went to, and its writer, see the reply
create function public.reply(message uuid, body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  parent record;
  me uuid;
  msg uuid;
begin
  select x.id, x.church_id, x.team_id, x.author_id, x.reply_to into parent from public.messages x where x.id = message;
  if parent.id is null or not (private.got_message(message) or private.can_run_team(parent.team_id)) then
    raise exception 'That message isn’t one of yours.' using errcode = 'insufficient_privilege';
  end if;
  if parent.reply_to is not null then
    -- a reply to a reply belongs to the first message
    select x.id, x.church_id, x.team_id, x.author_id, x.reply_to into parent from public.messages x where x.id = parent.reply_to;
  end if;
  me := private.my_member(parent.church_id);
  if me is null then
    raise exception 'Only people in the church can reply.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.messages (team_id, author_id, sent_to, reply_to, body)
    select parent.team_id, me, 'team', parent.id, btrim(body)
    returning id into msg;
  insert into public.message_recipients (message_id, member_id)
    select msg, x.member_id from (
      select r.member_id from public.message_recipients r where r.message_id = parent.id
      union select parent.author_id
    ) x
    where x.member_id is not null and x.member_id <> me;
  return msg;
end $$;

-- Read a message (and the replies to it)
create function public.read_message(message uuid) returns void
language sql security definer set search_path = '' as $$
  update public.message_recipients r set read_at = coalesce(r.read_at, now())
  from public.members m
  where m.id = r.member_id and m.user_id = (select auth.uid())
    and (r.message_id = message or r.message_id in (select x.id from public.messages x where x.reply_to = message));
$$;

-- "Ask who is coming": I'm coming, or I'm not
create function public.answer_message(message uuid, coming boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if not exists (select 1 from public.messages x where x.id = message and x.ask_coming) then
    raise exception 'That message doesn’t ask who is coming.' using errcode = 'check_violation';
  end if;
  update public.message_recipients r set coming = answer_message.coming, read_at = coalesce(r.read_at, now())
  from public.members m
  where r.message_id = message and m.id = r.member_id and m.user_id = (select auth.uid());
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'That message isn’t one of yours.' using errcode = 'insufficient_privilege';
  end if;
end $$;

-- Ask for a swap: the person in the place (or a leader for someone without a phone), for a place
-- they were asked to or said yes to
create function public.ask_for_swap(place uuid, offered_to uuid default null, note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  a record;
  new_id uuid;
begin
  select x.id, x.team_id, x.member_id, x.status, x.position_id, x.event_id into a from public.assignments x where x.id = place;
  if a.id is null or a.member_id is null or not (private.is_me(a.member_id) or private.speaks_for(a.member_id)) or a.status not in ('asked', 'yes') then
    raise exception 'That place isn’t yours.' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from public.events e where e.id = a.event_id and e.starts_at < now()) then
    raise exception 'That service has already started.' using errcode = 'check_violation';
  end if;
  if offered_to is not null and not exists (
    select 1 from public.member_positions mp where mp.team_id = a.team_id and mp.position_id = a.position_id and mp.member_id = offered_to and mp.member_id <> a.member_id
  ) then
    raise exception 'Ask someone who serves in the same position.' using errcode = 'check_violation';
  end if;
  update public.swaps s set state = 'withdrawn', decided_at = now() where s.assignment_id = place and s.state = 'open';
  insert into public.swaps (assignment_id, team_id, asked_by, offered_to, note)
    values (place, a.team_id, a.member_id, offered_to, nullif(btrim(note), ''))
    returning swaps.id into new_id;
  return new_id;
end $$;

-- Take a swap: the place becomes theirs, and they're coming
create function public.take_swap(swap uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s record;
  me uuid;
begin
  select x.id, x.church_id, x.assignment_id into s from public.swaps x where x.id = swap;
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
    set member_id = me, status = 'yes', answered_at = now(), answered_by = me, note = null
    where id = s.assignment_id;
  perform set_config('vv.swap', 'off', true);
end $$;

-- The person who asked takes it back, or a leader ends it to find someone themselves
create function public.withdraw_swap(swap uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s record;
begin
  select x.id, x.team_id, x.asked_by into s from public.swaps x where x.id = swap and x.state = 'open';
  if s.id is null then
    raise exception 'That swap has already ended.' using errcode = 'no_data_found';
  end if;
  if not (private.is_me(s.asked_by) or private.speaks_for(s.asked_by) or private.can_run_team(s.team_id)) then
    raise exception 'Only the person who asked, or their leaders, can end it.' using errcode = 'insufficient_privilege';
  end if;
  update public.swaps set state = 'withdrawn', decided_at = now() where id = swap;
end $$;

revoke execute on function
  public.send_message(uuid, public.message_to, text, uuid, uuid, uuid, boolean, boolean, boolean),
  public.reply(uuid, text), public.read_message(uuid), public.answer_message(uuid, boolean),
  public.ask_for_swap(uuid, uuid, text), public.take_swap(uuid), public.withdraw_swap(uuid)
  from public, anon;
grant execute on function
  public.send_message(uuid, public.message_to, text, uuid, uuid, uuid, boolean, boolean, boolean),
  public.reply(uuid, text), public.read_message(uuid), public.answer_message(uuid, boolean),
  public.ask_for_swap(uuid, uuid, text), public.take_swap(uuid), public.withdraw_swap(uuid)
  to authenticated;
