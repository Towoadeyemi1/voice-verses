-- Voice Verses Online, part 2: teams, who serves when, answers and away days (D53, D54). Runs
-- after online_start.test.sql (its helpers in vvtest), in a church of its own: Bethel.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;

reset role;
insert into vvtest.people values
  ('joy',   '00000000-0000-4000-8000-000000000101', 'joy@bethel.example'),
  ('james', '00000000-0000-4000-8000-000000000102', 'james@example.org'),
  ('kofi',  '00000000-0000-4000-8000-000000000103', 'kofi@example.org'),
  ('lara',  '00000000-0000-4000-8000-000000000104', 'lara@example.org'),
  ('mo',    '00000000-0000-4000-8000-000000000105', 'mo@example.org'),
  ('nina',  '00000000-0000-4000-8000-000000000106', 'nina@example.org');
insert into auth.users (id, email, aud, role) select id, email, 'authenticated', 'authenticated' from vvtest.people where name in ('joy', 'james', 'kofi', 'lara', 'mo', 'nina');

select vvtest.as_('joy');
select public.create_church('Bethel', 'Pastor Joy') as bethel \gset
reset role;
insert into public.members (church_id, name, status, user_id)
  select :'bethel', initcap(name), 'joined', id from vvtest.people where name in ('james', 'kofi', 'lara', 'mo', 'nina');
create function vvtest.m(who text) returns uuid language sql stable security definer as $$
  select id from public.members where name = initcap(who) and church_id = (select id from public.churches where name = 'Bethel')
$$;
grant execute on function vvtest.m(text) to authenticated;

select vvtest.as_('joy');
insert into public.teams (church_id, name) values (:'bethel', 'Media') returning id as media \gset
insert into public.teams (church_id, name) values (:'bethel', 'Choir') returning id as choir \gset
insert into public.positions (team_id, name) values (:'media', 'Camera 1') returning id as camera \gset
insert into public.positions (team_id, name) values (:'media', 'Stream') returning id as stream \gset
insert into public.positions (team_id, name) values (:'choir', 'Tenor') returning id as tenor \gset
insert into public.team_members (team_id, member_id, is_leader) values
  (:'media', vvtest.m('james'), true), (:'media', vvtest.m('kofi'), false), (:'media', vvtest.m('lara'), false), (:'media', vvtest.m('nina'), false),
  (:'choir', vvtest.m('mo'), true), (:'choir', vvtest.m('nina'), false);
insert into public.member_positions (team_id, member_id, position_id) values
  (:'media', vvtest.m('kofi'), :'camera'), (:'media', vvtest.m('lara'), :'camera'), (:'media', vvtest.m('nina'), :'stream'), (:'choir', vvtest.m('nina'), :'tenor');
insert into public.events (church_id, title, kind, starts_at) values (:'bethel', 'Sunday Celebration', 'Sunday service', '2027-01-10 09:00+00') returning id as sunday \gset
insert into public.events (church_id, title, kind, starts_at) values (:'bethel', 'Bible study', 'Midweek', '2027-01-13 19:00+00') returning id as midweek \gset

-- ---- The team's rules
select vvtest.ok((select most_a_month = 2 and ask_weeks_ahead = 2 from public.teams where id = :'media'), 'a new team asks each person at most twice a month, two weeks ahead');
select vvtest.as_('james');
update public.teams set most_a_month = 3, ask_weeks_ahead = 3 where id = :'media';
select vvtest.ok((select most_a_month = 3 and ask_weeks_ahead = 3 from public.teams where id = :'media'), 'the team''s leader changes its rules');
select vvtest.refused(format($$update public.teams set most_a_month = 0 where id = %L$$, :'media'), 'at least once a month');
select vvtest.as_('kofi');
update public.teams set most_a_month = 9 where id = :'media';
select vvtest.ok((select most_a_month = 3 from public.teams where id = :'media'), 'a volunteer can''t change the team''s rules');

-- ---- The most a person will serve: their own choice
update public.members set most_a_month = 1 where id = vvtest.m('kofi');
select vvtest.ok((select most_a_month = 1 from public.members where id = vvtest.m('kofi')), 'Kofi says he serves at most once a month');
update public.members set most_a_month = 5 where id = vvtest.m('lara');
select vvtest.as_('lara');
select vvtest.ok((select most_a_month is null from public.members where id = vvtest.m('lara')), 'and can''t say it for Lara');

-- ---- Planning: nobody is told before Send
select vvtest.as_('james');
insert into public.assignments (event_id, team_id, position_id, member_id) values (:'sunday', :'media', :'camera', vvtest.m('kofi')) returning id as kofi_place \gset
insert into public.assignments (event_id, team_id, position_id, not_needed) values (:'midweek', :'media', :'stream', true) returning id as no_stream \gset
select vvtest.refused(format($$insert into public.assignments (event_id, team_id, position_id, member_id, not_needed) values (%L, %L, %L, %L, true)$$, :'midweek', :'media', :'camera', vvtest.m('lara')), 'a place someone has is needed');
select vvtest.refused(format($$insert into public.assignments (event_id, team_id, position_id, not_needed) values (%L, %L, %L, true)$$, :'midweek', :'media', :'stream'), 'a position is marked not needed once per service');
select vvtest.as_('kofi');
select vvtest.ok(vvtest.rows('select 1 from public.assignments') = 0, 'a volunteer doesn''t see places still being planned');
select vvtest.refused(format($$select public.answer_place(%L, true)$$, :'kofi_place'), 'nor answer one', 'isn’t yours');
select vvtest.refused(format($$select public.send_requests(%L, array[%L]::uuid[])$$, :'media', :'kofi_place'), 'a volunteer can''t send requests', 'only the team’s leaders');
select vvtest.as_('mo');
select vvtest.refused(format($$select public.send_requests(%L, array[%L]::uuid[])$$, :'media', :'kofi_place'), 'another team''s leader can''t send Media''s requests', 'only the team’s leaders');

select vvtest.as_('james');
select vvtest.ok(public.send_requests(:'media', array[:'kofi_place', :'no_stream']::uuid[]) = 1, 'Send asks the one person planned, not the place that isn''t needed');
select vvtest.ok((select status = 'asked' and asked_by = vvtest.m('james') and asked_at is not null from public.assignments where id = :'kofi_place'), 'Kofi is asked, by James, now');
select vvtest.ok(public.send_requests(:'media', array[:'kofi_place']::uuid[]) = 0, 'sending again asks nobody twice');

-- ---- Answering on the phone
select vvtest.as_('kofi');
select vvtest.ok((select string_agg(status::text, ',') from public.assignments) = 'asked', 'once sent, Kofi sees his place');
select vvtest.ok((select name from public.members where id = (select asked_by from public.assignments where id = :'kofi_place')) = 'James', 'and who asked him');
select public.answer_place(:'kofi_place', false, 'Family visit');
select vvtest.ok((select status = 'no' and note = 'Family visit' from public.assignments where id = :'kofi_place'), 'Kofi can''t: family visit');

select vvtest.as_('james');
update public.assignments set member_id = vvtest.m('lara') where id = :'kofi_place';
select vvtest.ok((select status = 'draft' and note is null and asked_at is null and asked_by is null and answered_at is null from public.assignments where id = :'kofi_place'), 'Lara in his place starts again: planned, not asked, Kofi''s reason gone');
update public.assignments set member_id = vvtest.m('lara') where id = :'no_stream';
select vvtest.ok((select not not_needed from public.assignments where id = :'no_stream'), 'giving a not-needed place to someone makes it needed again');

-- ---- Serving elsewhere at the same time
select vvtest.as_('mo');
insert into public.assignments (event_id, team_id, position_id, member_id) values (:'sunday', :'choir', :'tenor', vvtest.m('nina'));
select vvtest.as_('james');
select vvtest.ok((select string_agg(team_name, ',') from public.serving_elsewhere(:'media', '2027-01-01', '2027-02-01')) = 'Choir', 'James sees Nina is already on Choir that Sunday');
select vvtest.ok(vvtest.rows(format($$select 1 from public.serving_elsewhere(%L, '2027-02-01', '2027-03-01')$$, :'media')) = 0, 'only in the weeks asked about');
select vvtest.ok(vvtest.rows('select 1 from public.assignments where team_id = ''' || :'choir' || '''') = 0, 'but not Choir''s schedule itself');
select vvtest.as_('kofi');
select vvtest.ok(vvtest.rows(format($$select 1 from public.serving_elsewhere(%L, '2027-01-01', '2027-02-01')$$, :'media')) = 0, 'a volunteer can''t ask who serves where');
select vvtest.as_('daniel');
select vvtest.ok(vvtest.rows(format($$select 1 from public.serving_elsewhere(%L, '2027-01-01', '2027-02-01')$$, :'media')) = 0, 'nor can another church');

-- ---- Away days: Kofi's own, his leader sees the dates
select vvtest.as_('kofi');
insert into public.away_days (member_id, team_id, starts_on, ends_on, part) values (vvtest.m('kofi'), :'media', '2027-01-13', '2027-01-13', 'evening') returning id as kofi_away \gset
insert into public.away_reasons (away_day_id, reason) values (:'kofi_away', 'Classes');
select vvtest.as_('james');
select vvtest.ok((select part = 'evening' from public.away_days where id = :'kofi_away'), 'James sees Kofi is away on Wednesday evening');
select vvtest.ok(vvtest.rows('select 1 from public.away_reasons') = 0, 'not why');
select vvtest.as_('mo');
select vvtest.ok(vvtest.rows(format('select 1 from public.away_days where id = %L', :'kofi_away')) = 0, 'the Choir''s leader doesn''t see Kofi''s away days');

reset role;
\echo 'all passed'
