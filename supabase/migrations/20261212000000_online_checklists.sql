-- Voice Verses Online, part 4b: checklists on phones (approved mock-up
-- docs/design/serving-teams.html screen 9; D59).
--   * A team's leaders (or an admin) make a checklist once, for some or all of the team's
--     positions, or an admin makes one for a group; for every service or chosen types of service,
--     due a set time before the start. Steps are a tick or a short note.
--   * The people serving at a service tick their own copy on their phone, from 4 hours before
--     (the same window as checking in); leaders and admins may tick for someone, as the booth
--     does. "Can't do this one" asks why, and the leaders are emailed at once.
--   * Nothing here holds up a service: a checklist is a help, never a gate (D51).

create table public.checklists (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  team_id uuid,
  group_id uuid,
  -- For a team: these positions, or everyone serving on the team when empty
  position_ids uuid[] not null default '{}',
  -- Types of service (events.kind) it is for; empty: every service
  kinds text[] not null default '{}' check (cardinality(kinds) <= 20),
  due_before integer not null default 15 check (due_before between 0 and 240),
  -- [{ "id": "a1", "text": "Battery charged", "kind": "tick" | "note" }]
  steps jsonb not null default '[]',
  made_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, church_id),
  check (num_nonnulls(team_id, group_id) = 1),
  foreign key (team_id, church_id) references public.teams (id, church_id) on delete cascade,
  foreign key (group_id, church_id) references public.groups (id, church_id) on delete cascade,
  foreign key (made_by, church_id) references public.members (id, church_id) on delete set null (made_by)
);
create index checklists_team on public.checklists (team_id) where team_id is not null;
create index checklists_group on public.checklists (group_id) where group_id is not null;

-- One mark per person, service and step: done (with the note, for a note step) or can't (with why)
create table public.checklist_marks (
  checklist_id uuid not null,
  event_id uuid not null,
  member_id uuid not null,
  church_id uuid not null,
  step_id text not null check (length(step_id) between 1 and 40),
  state text not null check (state in ('done', 'cant')),
  note text check (note is null or length(note) <= 300),
  marked_at timestamptz not null default now(),
  marked_by uuid,
  primary key (checklist_id, event_id, member_id, step_id),
  foreign key (checklist_id, church_id) references public.checklists (id, church_id) on delete cascade,
  foreign key (event_id, church_id) references public.events (id, church_id) on delete cascade,
  foreign key (member_id, church_id) references public.members (id, church_id) on delete cascade,
  foreign key (marked_by, church_id) references public.members (id, church_id) on delete set null (marked_by)
);
create index checklist_marks_event on public.checklist_marks (event_id);

-- The church comes from the team or group; steps are checked; positions belong to the team;
-- who made it is whoever is signed in
create function private.checklist_ready() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  s jsonb;
begin
  if new.team_id is not null then
    select t.church_id into new.church_id from public.teams t where t.id = new.team_id;
    if exists (select 1 from unnest(new.position_ids) p where not exists (select 1 from public.positions x where x.id = p and x.team_id = new.team_id)) then
      raise exception 'Choose positions on this team.' using errcode = 'check_violation';
    end if;
  else
    select g.church_id into new.church_id from public.groups g where g.id = new.group_id;
    new.position_ids := '{}';
  end if;
  if jsonb_typeof(new.steps) <> 'array' or jsonb_array_length(new.steps) > 40 then
    raise exception 'A checklist has at most 40 steps.' using errcode = 'check_violation';
  end if;
  for s in select * from jsonb_array_elements(new.steps) loop
    if jsonb_typeof(s) <> 'object' or coalesce(length(s ->> 'id'), 0) not between 1 and 40
      or coalesce(length(btrim(s ->> 'text')), 0) not between 1 and 200 or coalesce(s ->> 'kind', '') not in ('tick', 'note') then
      raise exception 'Each step needs its words (up to 200 letters), and is a tick or a note.' using errcode = 'check_violation';
    end if;
  end loop;
  if (select count(distinct x ->> 'id') from jsonb_array_elements(new.steps) x) <> jsonb_array_length(new.steps) then
    raise exception 'Each step needs its own id.' using errcode = 'check_violation';
  end if;
  new.name := btrim(new.name);
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.made_by := coalesce(private.my_member(new.church_id), new.made_by);
  else
    new.made_by := old.made_by;
  end if;
  return new;
end $$;
create trigger checklists_ready before insert or update on public.checklists
  for each row execute function private.checklist_ready();

-- Who looks after a checklist: an admin, or (a team's list) the team's leaders
create function private.runs_checklist(list uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.checklists c
    where c.id = list and (private.is_admin(c.church_id) or (c.team_id is not null and private.leads_team(c.team_id)))
  )
$$;

-- Who a checklist is for at a service: the people asked to serve or serving then, on its team
-- and positions (a team's list) or in its group (a group's list), when the service is of a kind
-- it is for
create function private.checklist_people(list uuid, event uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct a.member_id
  from public.checklists c
  join public.events e on e.id = event and e.church_id = c.church_id
  join public.assignments a on a.event_id = e.id and a.member_id is not null and a.status in ('asked', 'yes') and not a.not_needed
  where c.id = list
    and (cardinality(c.kinds) = 0 or e.kind = any (c.kinds))
    and (
      (c.team_id is not null and a.team_id = c.team_id and (cardinality(c.position_ids) = 0 or a.position_id = any (c.position_ids)))
      or (c.group_id is not null and a.member_id in (select private.group_people(c.group_id)))
    )
$$;

revoke all on function private.checklist_ready(), private.runs_checklist(uuid), private.checklist_people(uuid, uuid) from public;
grant execute on function private.runs_checklist(uuid), private.checklist_people(uuid, uuid) to authenticated;

alter table public.checklists enable row level security;
alter table public.checklist_marks enable row level security;
revoke all on public.checklists, public.checklist_marks from anon, authenticated;
grant select on public.checklists, public.checklist_marks to authenticated;
grant insert (church_id, name, team_id, group_id, position_ids, kinds, due_before, steps) on public.checklists to authenticated;
grant update (name, position_ids, kinds, due_before, steps) on public.checklists to authenticated;
grant delete on public.checklists to authenticated;

-- A team sees its lists; a group's people see the group's; admins see all
create policy "the team or group sees its checklists" on public.checklists for select to authenticated
  using (
    private.is_admin(church_id)
    or (team_id is not null and (private.leads_team(team_id) or private.in_team(team_id)))
    or (group_id is not null and private.in_group(group_id))
  );
create policy "leaders make their team's checklists; admins any" on public.checklists for insert to authenticated
  with check (private.is_admin(church_id) or (team_id is not null and private.leads_team(team_id)));
create policy "leaders change their team's checklists; admins any" on public.checklists for update to authenticated
  using (private.is_admin(church_id) or (team_id is not null and private.leads_team(team_id)))
  with check (private.is_admin(church_id) or (team_id is not null and private.leads_team(team_id)));
create policy "leaders remove their team's checklists; admins any" on public.checklists for delete to authenticated
  using (private.is_admin(church_id) or (team_id is not null and private.leads_team(team_id)));

-- Marks: your own, and every mark on a list you look after
create policy "your marks, and the leaders see all" on public.checklist_marks for select to authenticated
  using (private.is_me(member_id) or private.speaks_for(member_id) or private.runs_checklist(checklist_id));

-- Tick a step (state 'done'), say it can't be done ('cant', with why), or take a mark back (null).
-- The person themself, someone who speaks for them, or the list's leaders and admins (the booth);
-- only for someone the list is for at that service, and only on the day.
create function public.mark_step(list uuid, event uuid, step text, state text, note text default null, for_member uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c record;
  who uuid;
  me uuid;
  kind text;
begin
  select x.id, x.church_id, x.steps into c from public.checklists x where x.id = list;
  if c.id is null then
    raise exception 'That checklist was removed.' using errcode = 'no_data_found';
  end if;
  me := private.my_member(c.church_id);
  who := coalesce(for_member, me);
  if who is null or not (private.is_me(who) or private.speaks_for(who) or private.runs_checklist(list)) then
    raise exception 'Only the person serving, or their leaders, tick this.' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from private.checklist_people(list, event) x where x = who) then
    raise exception 'This checklist isn’t theirs at that service.' using errcode = 'check_violation';
  end if;
  if not private.on_the_day(event) then
    raise exception 'Checklists open 4 hours before the service.' using errcode = 'check_violation';
  end if;
  select x ->> 'kind' into kind from jsonb_array_elements(c.steps) x where x ->> 'id' = step;
  if kind is null then
    raise exception 'That step was taken out of the checklist.' using errcode = 'check_violation';
  end if;
  if state is null or state = '' then
    delete from public.checklist_marks m where m.checklist_id = list and m.event_id = event and m.member_id = who and m.step_id = step;
    return;
  end if;
  if state not in ('done', 'cant') then
    raise exception 'A step is done, or can’t be done.' using errcode = 'check_violation';
  end if;
  if (state = 'cant' or kind = 'note') and coalesce(btrim(note), '') = '' then
    raise exception '%', case when state = 'cant' then 'Say why it can’t be done.' else 'Write the note first.' end using errcode = 'check_violation';
  end if;
  insert into public.checklist_marks (checklist_id, event_id, member_id, church_id, step_id, state, note, marked_at, marked_by)
    values (list, event, who, c.church_id, step, state, nullif(btrim(coalesce(note, '')), ''), now(), me)
    on conflict (checklist_id, event_id, member_id, step_id)
    do update set state = excluded.state, note = excluded.note, marked_at = excluded.marked_at, marked_by = excluded.marked_by;
end $$;

revoke execute on function public.mark_step(uuid, uuid, text, text, text, uuid) from public, anon;
grant execute on function public.mark_step(uuid, uuid, text, text, text, uuid) to authenticated;
