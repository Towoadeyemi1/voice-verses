-- Voice Verses Online, part 1: who can see and change what (D53). Run after the migrations, as
-- the database owner, by tools/checks/online-db-check.sh. Each line says what it checks; any
-- failure stops the run.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;

create schema vvtest;
grant usage on schema vvtest to anon, authenticated;

create table vvtest.people (name text primary key, id uuid not null, email text);
grant select on vvtest.people to anon, authenticated;

create function vvtest.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok  %', msg;
end $$;

-- The statement must be refused (with these words in the message, when given)
create function vvtest.refused(q text, msg text, words text default null) returns void language plpgsql as $$
begin
  begin
    execute 'set constraints all immediate';
    execute q;
  exception when others then
    if words is not null and position(lower(words) in lower(sqlerrm)) = 0 then
      raise exception 'FAIL: % (refused, but said: %)', msg, sqlerrm;
    end if;
    raise notice 'ok  % (%)', msg, sqlerrm;
    return;
  end;
  raise exception 'FAIL: % (it was allowed)', msg;
end $$;

create function vvtest.rows(q text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute 'select count(*) from (' || q || ') x' into n;
  return n;
end $$;

-- Sign in as someone (null: signed out); claims set both ways Supabase reads them
create function vvtest.as_(who text) returns void language plpgsql as $$
declare p vvtest.people;
begin
  perform set_config('role', 'postgres', false);
  if who is null then
    perform set_config('request.jwt.claim.sub', '', false);
    perform set_config('request.jwt.claim.email', '', false);
    perform set_config('request.jwt.claims', '{"role":"anon"}', false);
    perform set_config('role', 'anon', false);
    return;
  end if;
  select * into strict p from vvtest.people where name = who;
  perform set_config('request.jwt.claim.sub', p.id::text, false);
  perform set_config('request.jwt.claim.email', coalesce(p.email, ''), false);
  perform set_config('request.jwt.claims', json_build_object('sub', p.id, 'email', p.email, 'role', 'authenticated')::text, false);
  perform set_config('role', 'authenticated', false);
end $$;

grant execute on all functions in schema vvtest to anon, authenticated;

create function vvtest.id(who text) returns uuid language sql stable as $$ select id from vvtest.people where name = who $$;
grant execute on function vvtest.id(text) to anon, authenticated;

insert into vvtest.people values
  ('daniel',   '00000000-0000-4000-8000-000000000001', 'daniel@gracechapel.example'),
  ('samuel',   '00000000-0000-4000-8000-000000000002', 'samuel@example.org'),
  ('ruth',     '00000000-0000-4000-8000-000000000003', 'ruth@example.org'),
  ('david',    '00000000-0000-4000-8000-000000000004', 'david@example.org'),
  ('esther',   '00000000-0000-4000-8000-000000000005', 'esther@example.org'),
  ('kemi',     '00000000-0000-4000-8000-000000000006', 'kemi@example.org'),
  ('olu',      '00000000-0000-4000-8000-000000000007', 'olu@hopechurch.example'),
  ('tobi',     '00000000-0000-4000-8000-000000000008', 'tobi@example.org'),
  ('stranger', '00000000-0000-4000-8000-000000000009', 'nobody@example.org');
insert into auth.users (id, email, aud, role) select id, email, 'authenticated', 'authenticated' from vvtest.people;

-- ---- Every table, now and later: row-level security on, nothing for people signed out
select vvtest.ok(not exists (
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
), 'every table has row-level security');
select vvtest.ok(not exists (
  select 1 from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'anon'
), 'people signed out have no rights on any table');
select vvtest.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') and p.proname not in ('church_for_code', 'members_page', 'members_sermon', 'podcast_feed')
), 'people signed out can call only church_for_code, and the members'' page (members_page, members_sermon) and the podcast''s feed (podcast_feed)');
select vvtest.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and p.prosecdef
    and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')
), 'every security definer function fixes its search path');

-- ---- Signed out
select vvtest.as_(null);
select vvtest.refused('select * from public.members', 'signed out: no one can read the people');
select vvtest.refused('select id from public.churches', 'signed out: no one can read the churches');
select vvtest.refused($$select public.create_church('X', 'Y')$$, 'signed out: no one can put a church online');

-- ---- Putting the church online
select vvtest.as_('daniel');
select public.create_church('Grace Chapel', 'Pastor Daniel') as grace \gset
select set_config('vv.grace', :'grace', false);
select vvtest.ok(vvtest.rows('select id from public.churches') = 1, 'Daniel sees the church he put online');
select vvtest.ok((select role = 'super_admin' and status = 'joined' from public.members where user_id = vvtest.id('daniel')), 'the first person is its first super admin');
select vvtest.ok((select email from public.member_contacts) = 'daniel@gracechapel.example', 'with the email he signed in with');
select vvtest.refused('select join_code from public.churches', 'the join code can''t be read from the table');
select public.join_link_code(:'grace') as code \gset
select set_config('vv.code', :'code', false);
select vvtest.ok(length(:'code') = 32, 'a super admin gets the join link code');

-- The join page, signed out, shows only the church's name
select vvtest.as_(null);
select vvtest.ok((select name from public.church_for_code(:'code')) = 'Grace Chapel', 'the join link shows the church''s name before signing in');
select vvtest.ok(vvtest.rows($$select * from public.church_for_code('abc')$$) = 0, 'a short or wrong code finds nothing');

-- ---- Inviting
select vvtest.as_('daniel');
insert into public.members (church_id, name, status, invited_by)
  select :'grace', n, 'invited', private.my_member(:'grace') from unnest(array['Samuel', 'Sister Ruth', 'David', 'Esther']) n;
insert into public.member_contacts (member_id, email)
  select m.id, e from public.members m join (values ('Samuel', 'samuel@example.org'), ('Sister Ruth', 'ruth@example.org'), ('David', 'david@example.org'), ('Esther', 'esther@example.org')) v(n, e) on v.n = m.name;
insert into public.members (church_id, name, status, invited_by) values (:'grace', 'Mama Comfort', 'added', private.my_member(:'grace'));
select vvtest.ok(vvtest.rows($$select 1 from public.members where status = 'invited'$$) = 4, 'four invited, not joined yet');
select vvtest.refused(format($$insert into public.members (church_id, name, role, invited_by) values (%L, 'Sneaky', 'admin', private.my_member(%L))$$, :'grace', :'grace'), 'nobody is invited straight in as an admin');
select vvtest.refused(format($$insert into public.members (church_id, name, status, invited_by) values (%L, 'Sneaky', 'joined', private.my_member(%L))$$, :'grace', :'grace'), 'nobody is added as joined without signing in');
select vvtest.refused(format($$insert into public.members (church_id, name, user_id, status) values (%L, 'Sneaky', %L, 'invited')$$, :'grace', vvtest.id('stranger')), 'nobody can be tied to someone else''s sign-in');

-- ---- Joining from the invitation
select vvtest.as_('samuel');
select vvtest.ok(vvtest.rows('select id from public.churches') = 0, 'before claiming, Samuel sees no church');
select vvtest.ok((select array_agg(c) from public.claim_invitations() c) = array[:'grace'::uuid], 'signing in with the invited email joins Grace Chapel');
select vvtest.ok((select status = 'joined' from public.members where user_id = vvtest.id('samuel')), 'Samuel has joined');
select vvtest.as_('ruth'); select public.claim_invitations();
select vvtest.as_('esther'); select public.claim_invitations();
select vvtest.as_('stranger');
select vvtest.ok(vvtest.rows('select * from public.claim_invitations()') = 0, 'someone with another email claims nothing');

-- ---- Teams, positions and leaders
select vvtest.as_('daniel');
insert into public.teams (church_id, name) values (:'grace', 'Media'), (:'grace', 'Hospitality');
select id as media from public.teams where name = 'Media' \gset
select id as hosp from public.teams where name = 'Hospitality' \gset
insert into public.positions (team_id, name, sort) values (:'media', 'Presentation', 1), (:'media', 'Camera 1', 2), (:'media', 'Stream', 3), (:'hosp', 'Kitchen', 1);
select id as presentation from public.positions where name = 'Presentation' \gset
select id as camera from public.positions where name = 'Camera 1' \gset
select id as kitchen from public.positions where name = 'Kitchen' \gset
select id as ruth_member from public.members where name = 'Sister Ruth' \gset
insert into public.team_members (team_id, member_id, is_leader)
  select :'media', id, name = 'Samuel' from public.members where name in ('Samuel', 'Sister Ruth');
insert into public.team_members (team_id, member_id, is_leader)
  select :'hosp', id, name = 'Esther' from public.members where name in ('Esther', 'Mama Comfort');
insert into public.member_positions (team_id, member_id, position_id)
  select :'media', id, :'presentation' from public.members where name = 'Sister Ruth';
select vvtest.ok((select church_id = :'grace' from public.positions where id = :'presentation'), 'a position takes its team''s church by itself');

select vvtest.as_('ruth');
update public.team_members set is_leader = true where member_id = private.my_member(:'grace');
select vvtest.ok(not (select is_leader from public.team_members where member_id = private.my_member(:'grace')), 'a volunteer can''t make herself a leader');
select vvtest.refused($$update public.members set role = 'admin' where user_id = auth.uid()$$, 'a volunteer can''t make herself an admin');
select vvtest.refused($$update public.members set status = 'joined'$$, 'a volunteer can''t change anyone''s status');
select vvtest.refused(format($$select public.set_role(private.my_member(%L), 'super_admin')$$, :'grace'), 'only a super admin changes roles', 'super admin');
select vvtest.refused(format($$insert into public.teams (church_id, name) values (%L, 'Mine')$$, :'grace'), 'a volunteer can''t add a team');
update public.churches set name = 'Ruth Chapel';
select vvtest.ok((select name from public.churches) = 'Grace Chapel', 'a volunteer can''t rename the church');
update public.members set name = 'Ruth' where user_id = auth.uid();
select vvtest.ok((select name from public.members where user_id = auth.uid()) = 'Ruth', 'people rename themselves');

select vvtest.as_('samuel');
insert into public.team_members (team_id, member_id) select :'media', id from public.members where name = 'David';
select vvtest.ok(vvtest.rows(format('select 1 from public.team_members where team_id = %L', :'media')) = 3, 'a leader adds people to his team');
select vvtest.refused(format($$insert into public.team_members (team_id, member_id, is_leader) select %L, id, true from public.members where name = 'Esther'$$, :'media'), 'a leader can''t make leaders');
select vvtest.refused(format($$insert into public.team_members (team_id, member_id) select %L, id from public.members where name = 'Ruth'$$, :'hosp'), 'a leader can''t add people to another team');
select vvtest.refused(format($$insert into public.positions (team_id, name) values (%L, 'Dishes')$$, :'hosp'), 'a leader can''t change another team''s positions');
insert into public.positions (team_id, name, sort) values (:'media', 'Lights', 4);
select vvtest.ok(vvtest.rows($$select 1 from public.positions where name = 'Lights'$$) = 1, 'a leader adds positions to his team');
select vvtest.refused(format($$insert into public.teams (church_id, name) values (%L, 'Choir')$$, :'grace'), 'a leader can''t add teams');

-- ---- Who serves when
select vvtest.as_('daniel');
insert into public.events (church_id, title, kind, starts_at, booth_service_id) values (:'grace', 'Sunday service', 'sunday', '2027-01-03 10:00+00', 'svc-1');
select id as sunday from public.events \gset
select vvtest.refused(format($$insert into public.events (church_id, title, starts_at, booth_service_id) values (%L, 'Again', now(), 'svc-1')$$, :'grace'), 'a service from the booth is kept once');

select vvtest.as_('ruth');
select vvtest.refused(format($$insert into public.events (church_id, title, starts_at) values (%L, 'Party', now())$$, :'grace'), 'a volunteer can''t add events');
select vvtest.ok(vvtest.rows('select 1 from public.events') = 1, 'everyone in the church sees the services');

select vvtest.as_('samuel');
insert into public.assignments (event_id, team_id, position_id, member_id, status)
  select :'sunday', :'media', :'presentation', id, 'asked' from public.members where name = 'Ruth';
insert into public.assignments (event_id, team_id, position_id, member_id, status)
  select :'sunday', :'media', :'camera', id, 'asked' from public.members where name = 'David';
insert into public.assignments (event_id, team_id, position_id) values (:'sunday', :'media', :'camera');
select vvtest.refused(format($$insert into public.assignments (event_id, team_id, position_id, member_id) select %L, %L, %L, id from public.members where name = 'Esther'$$, :'sunday', :'media', :'camera'), 'only someone on the team can be given a place');
select vvtest.refused(format($$insert into public.assignments (event_id, team_id, position_id) values (%L, %L, %L)$$, :'sunday', :'media', :'kitchen'), 'a place is a position of that team');
select vvtest.refused(format($$insert into public.assignments (event_id, team_id, position_id) values (%L, %L, %L)$$, :'sunday', :'hosp', :'kitchen'), 'a leader can''t plan another team');
select id as ruth_place from public.assignments where member_id = (select id from public.members where name = 'Ruth') \gset
select id as david_place from public.assignments where member_id = (select id from public.members where name = 'David') \gset

select vvtest.as_('ruth');
select vvtest.ok(vvtest.rows('select 1 from public.assignments') = 2, 'a volunteer sees her team''s schedule, once sent (not the open place still planned)');
update public.assignments set status = 'yes' where id = :'david_place';
select vvtest.ok((select status = 'asked' from public.assignments where id = :'david_place'), 'a volunteer can''t answer by changing the schedule');
select vvtest.refused(format($$select public.answer_place(%L, true)$$, :'david_place'), 'a volunteer can''t answer someone else''s place', 'isn’t yours');
select public.answer_place(:'ruth_place', true);
select vvtest.ok((select status = 'yes' and answered_by = private.my_member(:'grace') and answered_at is not null from public.assignments where id = :'ruth_place'), 'Ruth says she''ll be there');
select public.answer_place(:'ruth_place', false, 'Travelling');
select vvtest.ok((select status = 'no' and note = 'Travelling' from public.assignments where id = :'ruth_place'), 'and can change her answer');

select vvtest.as_('samuel');
update public.assignments set member_id = (select id from public.members where name = 'Samuel') where id = :'ruth_place';
select vvtest.ok((select status = 'draft' and answered_at is null from public.assignments where id = :'ruth_place'), 'someone else in the place starts the asking again');
update public.assignments set member_id = (select id from public.members where name = 'Ruth'), status = 'asked' where id = :'ruth_place';

-- ---- Who sees whom
select vvtest.as_('ruth');
select vvtest.ok((select array_agg(name order by name) from public.members) = array['David', 'Ruth', 'Samuel'], 'a volunteer sees the people on her teams, not the whole church');
select vvtest.ok((select array_agg(email) from public.member_contacts) = array['ruth@example.org'], 'and only her own email');
select vvtest.as_('samuel');
select vvtest.ok(vvtest.rows('select 1 from public.members') = 6, 'a leader sees everyone in the church, to add them');
select vvtest.ok((select array_agg(email order by email) from public.member_contacts) = array['david@example.org', 'ruth@example.org', 'samuel@example.org'], 'a leader sees the emails of his own team only');
select vvtest.as_('daniel');
select vvtest.ok(vvtest.rows('select 1 from public.member_contacts') = 5, 'an admin sees every email');

-- ---- Someone with no phone: their leader answers for them
select vvtest.as_('esther');
select vvtest.ok((select string_agg(name, ',') from public.members where status = 'added') = 'Mama Comfort', 'Esther sees Mama Comfort, who has no phone');
insert into public.away_days (member_id, starts_on, ends_on) select id, '2027-01-03', '2027-01-03' from public.members where name = 'Mama Comfort' returning id as comfort_away \gset
insert into public.away_reasons (away_day_id, reason) values (:'comfort_away', 'Visiting family');
select vvtest.ok(vvtest.rows('select 1 from public.away_reasons') = 1, 'her leader adds Mama Comfort''s away day and its reason');
select vvtest.refused($$insert into public.away_days (member_id, starts_on, ends_on) select id, '2027-01-03', '2027-01-03' from public.members where name = 'Samuel'$$, 'nobody adds away days for someone who has the app themselves');

-- ---- Away days: dates for leaders, the reason only if shared
select vvtest.as_('ruth');
insert into public.away_days (member_id, starts_on, ends_on, repeat, repeat_until) values (private.my_member(:'grace'), '2027-02-07', '2027-02-07', 'monthly_same_weekday', '2027-06-30') returning id as ruth_away \gset
insert into public.away_reasons (away_day_id, reason) values (:'ruth_away', 'Night shifts');
select vvtest.as_('samuel');
select vvtest.ok(vvtest.rows(format('select 1 from public.away_days where id = %L', :'ruth_away')) = 1, 'her leader sees Ruth''s away dates');
select vvtest.ok(vvtest.rows('select 1 from public.away_reasons') = 0, 'but not her reason');
select vvtest.as_('esther');
select vvtest.ok(vvtest.rows(format('select 1 from public.away_days where id = %L', :'ruth_away')) = 0, 'another team''s leader doesn''t see her away days');
select vvtest.as_('david');
select vvtest.ok(vvtest.rows('select 1 from public.away_days') = 0, 'nor does someone who hasn''t joined');
select vvtest.as_('ruth');
update public.away_days set share_reason = true where id = :'ruth_away';
select vvtest.as_('samuel');
select vvtest.ok((select reason from public.away_reasons) = 'Night shifts', 'once Ruth shares it, her leader sees why');
update public.away_days set ends_on = '2027-03-01' where id = :'ruth_away';
select vvtest.ok((select ends_on = '2027-02-07' from public.away_days where id = :'ruth_away'), 'a leader can''t change her away days');

-- ---- Asking to join with the church's link
select vvtest.as_('kemi');
select public.ask_to_join(:'code', 'Kemi') as kemi \gset
select vvtest.ok((select string_agg(name, ',') from public.churches) = 'Grace Chapel', 'someone who asked sees the church''s name');
select vvtest.ok(vvtest.rows('select 1 from public.teams') + vvtest.rows('select 1 from public.events') + vvtest.rows('select 1 from public.positions') = 0, 'and nothing else of it yet');
select vvtest.ok(vvtest.rows('select 1 from public.members') = 1, 'only that she asked');
select vvtest.refused($$select public.ask_to_join('0000000000000000', 'Kemi')$$, 'a wrong link is said in words', 'join link');
select vvtest.as_('ruth');
select vvtest.refused(format('select public.let_in(%L)', :'kemi'), 'a volunteer can''t let people in', 'only an admin');
select vvtest.as_('samuel');
select public.let_in(:'kemi');
select vvtest.as_('kemi');
select vvtest.ok(vvtest.rows('select 1 from public.teams') = 2, 'let in by a leader, Kemi sees the church''s teams');

-- ---- Another church sees nothing of this one
select vvtest.as_('stranger');
select public.ask_to_join(:'code', 'Someone') as waiting \gset
select vvtest.as_('olu');
select public.create_church('Hope Church', 'Olu') as hope \gset
select vvtest.ok((select array_agg(name) from public.churches) = array['Hope Church'], 'another church sees only its own church');
select vvtest.ok(vvtest.rows('select 1 from public.members') = 1, 'and only its own people');
select vvtest.ok(vvtest.rows('select 1 from public.teams') + vvtest.rows('select 1 from public.events') + vvtest.rows('select 1 from public.assignments') + vvtest.rows('select 1 from public.away_days') + vvtest.rows('select 1 from public.member_contacts where email <> ''olu@hopechurch.example''') = 0, 'no teams, services, places, away days or emails of Grace Chapel');
select vvtest.refused(format($$insert into public.teams (church_id, name) values (%L, 'Takeover')$$, :'grace'), 'can''t add a team to Grace Chapel');
select vvtest.refused(format($$insert into public.members (church_id, name, status, invited_by) values (%L, 'Spy', 'invited', null)$$, :'grace'), 'can''t invite people into Grace Chapel');
insert into public.teams (church_id, name) values (:'hope', 'Media');
select vvtest.refused(format($$insert into public.team_members (team_id, member_id) select id, %L from public.teams$$, :'ruth_member'), 'nobody from another church can be put on his team');
insert into public.positions (team_id, name) select id, 'Camera' from public.teams;
select vvtest.refused(format($$insert into public.assignments (event_id, team_id, position_id) select %L, t.id, p.id from public.teams t join public.positions p on p.team_id = t.id$$, :'sunday'), 'nor his team into Grace Chapel''s service');
select vvtest.refused(format($$insert into public.events (church_id, title, starts_at) values (%L, 'Fake', now())$$, :'grace'), 'can''t add a service to Grace Chapel');
select vvtest.refused(format($$select public.let_in(%L)$$, :'waiting'), 'can''t let people into Grace Chapel', 'only an admin');
select vvtest.refused(format($$select public.turn_away(%L)$$, :'waiting'), 'nor turn them away', 'only an admin');

-- ---- Roles: at most two super admins, never none
select vvtest.as_('daniel');
select public.set_role((select id from public.members where name = 'Samuel'), 'super_admin');
select vvtest.ok(vvtest.rows($$select 1 from public.members where role = 'super_admin'$$) = 2, 'a second super admin');
select vvtest.refused($$select public.set_role((select id from public.members where name = 'Esther'), 'super_admin')$$, 'never a third', 'at most two');
select public.set_role((select id from public.members where name = 'Samuel'), 'admin');
select vvtest.refused($$select public.set_role(private.my_member(current_setting('vv.grace')::uuid), 'member')$$, 'the last super admin can''t step down', 'needs a super admin');
select vvtest.refused($$select public.remove_member(private.my_member(current_setting('vv.grace')::uuid))$$, 'nor leave', 'needs a super admin');
select vvtest.as_('samuel');
select vvtest.refused($$select public.remove_member((select id from public.members where name = 'Pastor Daniel'))$$, 'an admin can''t take a super admin off', 'only a super admin');
select vvtest.refused($$select public.new_join_link(current_setting('vv.grace')::uuid)$$, 'only a super admin makes a new join link', 'super admin');

-- ---- A booth sends its services, and removes only its own
select vvtest.as_('daniel');
insert into public.booths (church_id, name, connected_by) values (:'grace', 'Main booth', private.my_member(:'grace')) returning id as booth \gset
update public.events set booth_id = :'booth' where id = :'sunday';
select vvtest.ok((select booth_id = :'booth' from public.events where id = :'sunday'), 'a booth''s services carry its id');
select vvtest.as_('ruth');
select vvtest.ok(vvtest.rows('select 1 from public.booths') = 0, 'volunteers don''t see the booths');
select vvtest.as_('olu');
select vvtest.refused(format($$insert into public.events (church_id, title, starts_at, booth_id) select %L, 'x', now(), %L$$, :'hope', :'booth'), 'another church can''t use Grace Chapel''s booth');

-- ---- Leaving
select vvtest.as_('ruth');
select public.remove_member(private.my_member(:'grace'));
select vvtest.ok(vvtest.rows('select 1 from public.churches') = 0, 'Ruth left: she no longer sees the church');
select vvtest.as_('samuel');
select vvtest.ok((select member_id is null and status = 'draft' from public.assignments where id = :'ruth_place'), 'and her place is open again');
select vvtest.ok((select status = 'left' and user_id is null from public.members where name = 'Ruth'), 'her name stays for what she served');
delete from public.team_members where member_id = (select id from public.members where name = 'David');
select vvtest.ok((select member_id is null and status = 'draft' from public.assignments where id = :'david_place'), 'taken off the team, David''s place opens again');

-- ---- A new join link
select vvtest.as_('daniel');
select public.new_join_link(:'grace') as code2 \gset
select vvtest.ok(:'code2' <> :'code', 'a new join link');
select vvtest.as_('tobi');
select vvtest.refused(format($$select public.ask_to_join(%L, 'Tobi')$$, :'code'), 'the old link stops working', 'join link');

-- ---- Inviting someone who already asked: one of them, never two
select public.ask_to_join(:'code2', 'Tobi') as tobi_asked \gset
select vvtest.as_('samuel');
insert into public.members (church_id, name, status, invited_by) values (:'grace', 'Tobi', 'invited', private.my_member(:'grace')) returning id as tobi \gset
select vvtest.refused(format($$insert into public.member_contacts (member_id, email) values (%L, 'TOBI@example.org')$$, :'tobi'), 'an email already asking to join can''t be invited twice', 'member_contacts_email');
select public.withdraw_invitation(:'tobi');
select public.let_in(:'tobi_asked');
insert into public.members (church_id, name, status, invited_by) values (:'grace', 'Bisi', 'invited', private.my_member(:'grace')) returning id as bisi \gset
insert into public.member_contacts (member_id, email) values (:'bisi', 'bisi@example.org');
select vvtest.ok((select email from public.member_contacts where member_id = :'bisi') = 'bisi@example.org', 'the leader who invited Bisi sees her email before she joins a team');
select vvtest.as_('tobi');
select vvtest.ok((select string_agg(status::text, ',') from public.members where user_id = auth.uid()) = 'joined', 'Tobi is in once, as joined');
select vvtest.ok(vvtest.rows('select * from public.claim_invitations()') = 0, 'and has no invitation left to claim');

select vvtest.as_('daniel');
update public.churches set name = 'Grace Chapel Lagos';
select vvtest.ok((select name from public.churches) = 'Grace Chapel Lagos', 'an admin renames the church');

reset role;
\echo 'all passed'
