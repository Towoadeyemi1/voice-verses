-- Voice Verses Online, part 4a: groups, several teams and moving (D58). Runs last, in Bethel:
-- Pastor Joy (super admin), James (leads Media), Kofi and Lara (Media, Camera 1), Nina (Media,
-- Stream; Choir, Tenor), Mo (leads Choir), Comfort (Media, no phone).
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;

reset role;
select id as bethel from public.churches where name = 'Bethel' \gset
select id as media from public.teams where name = 'Media' and church_id = :'bethel' \gset
select id as choir from public.teams where name = 'Choir' and church_id = :'bethel' \gset
select id as camera from public.positions where name = 'Camera 1' and team_id = :'media' \gset
select id as tenor from public.positions where name = 'Tenor' and team_id = :'choir' \gset
select id as all_workers from public.groups where church_id = :'bethel' and kind = 'all_workers' \gset
select id as heads from public.groups where church_id = :'bethel' and kind = 'heads' \gset

-- ---- The two groups that keep up by themselves
select vvtest.ok(vvtest.rows(format('select 1 from public.groups where church_id = %L', :'bethel')) = 2, 'every church has All workers and Heads of department');
select vvtest.ok((select count(*) from private.group_people(:'all_workers')) = (select count(distinct member_id) from public.team_members where church_id = :'bethel'), 'All workers: everyone on any team');
select vvtest.ok((select array_agg(m.name order by m.name) from private.group_people(:'heads') x join public.members m on m.id = x) = array['James', 'Mo'], 'Heads of department: every team''s leaders');
select vvtest.as_('kofi');
select vvtest.ok(vvtest.rows('select 1 from public.groups') = 1, 'Kofi sees the one group he is in (All workers), not Heads of department');
select vvtest.refused(format($$insert into public.groups (church_id, name) values (%L, 'Kofi''s friends')$$, :'bethel'), 'a volunteer can''t make a group');
select vvtest.as_('james');
select vvtest.refused(format($$insert into public.groups (church_id, name) values (%L, 'Media and friends')$$, :'bethel'), 'nor can a team''s leader');

-- ---- Pastor Joy makes one, by name and a whole team
select vvtest.as_('joy');
insert into public.groups (church_id, name, created_by) values (:'bethel', 'Ministers and pastors', vvtest.m('joy')) returning id as ministers \gset
insert into public.group_people (group_id, member_id) values (:'ministers', vvtest.m('james'));
insert into public.group_teams (group_id, team_id) values (:'ministers', :'choir');
select vvtest.ok((select array_agg(m.name order by m.name) from private.group_people(:'ministers') x join public.members m on m.id = x) = array['James', 'Mo', 'Nina'], 'chosen by name, and the whole Choir');
select vvtest.refused(format($$insert into public.group_people (group_id, member_id) values (%L, %L)$$, :'all_workers', vvtest.m('joy')), 'nobody is chosen into All workers: it keeps up by itself');
delete from public.groups where id = :'all_workers';
select vvtest.ok(vvtest.rows(format('select 1 from public.groups where id = %L', :'all_workers')) = 1, 'All workers can''t be removed');
update public.groups set name = 'Everyone' where id = :'all_workers';
select vvtest.ok((select name = 'All workers' from public.groups where id = :'all_workers'), 'or renamed');
select vvtest.as_('lara');
select vvtest.ok(vvtest.rows(format('select 1 from public.groups where id = %L', :'ministers')) = 0, 'Lara isn''t in it and doesn''t see it');
select vvtest.refused(format($$insert into public.group_people (group_id, member_id) values (%L, %L)$$, :'ministers', vvtest.m('lara')), 'nor put herself in it');

-- ---- Writing to a group
select vvtest.as_('james');
select vvtest.refused(format($$select public.send_group_message(%L, 'Hello')$$, :'all_workers'), 'only an admin writes to a group', 'Only an admin');
select vvtest.as_('joy');
select public.send_group_message(:'all_workers', 'Workers'' meeting on Saturday at 10') as msg \gset
select vvtest.ok((select array_agg(m.name order by m.name) from public.message_recipients r join public.members m on m.id = r.member_id where r.message_id = :'msg') = array['James', 'Kofi', 'Lara', 'Mo', 'Nina'], 'every worker who has joined gets it (Comfort has no phone; not Joy herself)');
select vvtest.as_('kofi');
select vvtest.ok(vvtest.rows(format('select 1 from public.messages where id = %L', :'msg')) = 1, 'Kofi reads it');
select public.reply(:'msg', 'I''ll be there') as kofi_reply \gset
select vvtest.ok((select group_id = :'all_workers' and team_id is null from public.messages where id = :'kofi_reply'), 'his reply stays with the group');
select vvtest.as_('joy');
select vvtest.ok(vvtest.rows(format('select 1 from public.message_recipients where message_id = %L', :'msg')) = 5, 'Joy sees who read it');
select vvtest.ok(vvtest.rows(format('select 1 from public.messages where id = %L', :'kofi_reply')) = 1, 'and Kofi''s reply');

-- ---- Moving Nina from the Choir to Protocol
reset role;
insert into public.teams (church_id, name) values (:'bethel', 'Protocol') returning id as protocol \gset
insert into public.positions (team_id, name) values (:'protocol', 'Usher at the front') returning id as usher \gset
insert into public.events (church_id, title, starts_at) values (:'bethel', 'Carols', now() + interval '18 days') returning id as carols \gset
insert into public.events (church_id, title, starts_at) values (:'bethel', 'Last month', now() - interval '20 days') returning id as before \gset
select id as soon from public.events where church_id = :'bethel' and title = 'Next week' \gset
insert into public.assignments (event_id, team_id, position_id, member_id, status) values (:'soon', :'choir', :'tenor', vvtest.m('nina'), 'yes') returning id as nina_soon \gset
insert into public.assignments (event_id, team_id, position_id, member_id, status) values (:'carols', :'choir', :'tenor', vvtest.m('nina'), 'asked') returning id as nina_carols \gset
insert into public.assignments (event_id, team_id, position_id, member_id, status) values (:'before', :'choir', :'tenor', vvtest.m('nina'), 'yes') returning id as nina_before \gset

select vvtest.as_('kofi');
select vvtest.refused(format($$select public.move_to_team(%L, %L, %L)$$, vvtest.m('nina'), :'choir', :'protocol'), 'a volunteer can''t move anyone', 'Only an admin');
select vvtest.as_('mo');
select vvtest.refused(format($$select public.move_to_team(%L, %L, %L)$$, vvtest.m('nina'), :'choir', :'protocol'), 'Mo leads the Choir but not Protocol', 'Only an admin');
select vvtest.as_('joy');
select vvtest.refused(format($$select public.move_to_team(%L, %L, %L, %L)$$, vvtest.m('nina'), :'choir', :'protocol', :'camera'), 'a position on another team', 'Choose a position');
select public.move_to_team(vvtest.m('nina'), :'choir', :'protocol', :'usher', true) as moved \gset
select vvtest.ok(((:'moved')::jsonb -> 'handed_back') ? :'nina_soon' and ((:'moved')::jsonb -> 'handed_back') ? :'nina_carols' and not ((:'moved')::jsonb -> 'handed_back') ? :'nina_before' and (:'moved')::jsonb -> 'keeps_until' = 'null'::jsonb, 'handed back: her Choir dates still to come, not last month''s');
select vvtest.ok((select member_id is null and status = 'draft' from public.assignments where id = :'nina_soon') and (select member_id is null from public.assignments where id = :'nina_carols'), 'both places are open for Mo now');
select vvtest.ok((select member_id = vvtest.m('nina') and status = 'yes' from public.assignments where id = :'nina_before'), 'what she served last month stays hers');
select vvtest.ok(not exists (select 1 from public.team_members where team_id = :'choir' and member_id = vvtest.m('nina')), 'she has left the Choir');
select vvtest.ok(exists (select 1 from public.member_positions where team_id = :'protocol' and member_id = vvtest.m('nina') and position_id = :'usher'), 'and is in Protocol, Usher at the front');
select vvtest.ok(exists (select 1 from public.team_members where team_id = :'media' and member_id = vvtest.m('nina')), 'she stays in Media');
select vvtest.as_('nina');
select vvtest.ok(vvtest.rows(format('select 1 from public.assignments where id = %L', :'nina_before')) = 1, 'off the Choir, Nina still sees what she served there');
select vvtest.ok(vvtest.rows(format('select 1 from public.assignments where id = %L', :'nina_soon')) = 0, 'but not the places handed back');

-- ---- Moving Lara, keeping her date
reset role;
insert into public.assignments (event_id, team_id, position_id, member_id, status) values (:'carols', :'media', :'camera', vvtest.m('lara'), 'yes') returning id as lara_carols \gset
select vvtest.as_('joy');
reset role;
select max((e.starts_at at time zone 'UTC')::date) as lara_last from public.assignments a join public.events e on e.id = a.event_id
  where a.team_id = :'media' and a.member_id = vvtest.m('lara') and e.starts_at > now() \gset
select vvtest.as_('joy');
select public.move_to_team(vvtest.m('lara'), :'media', :'protocol', :'usher', false) as kept \gset
select vvtest.ok(((:'kept')::jsonb ->> 'keeps_until')::date = :'lara_last'::date and :'lara_last'::date >= (select (starts_at at time zone 'UTC')::date from public.events where id = :'carols'), 'kept: she serves until her last Media date');
select vvtest.ok((select member_id = vvtest.m('lara') from public.assignments where id = :'lara_carols'), 'her Carols place is still hers');
select vvtest.ok((select leaving_after is not null and moving_to = :'protocol' from public.team_members where team_id = :'media' and member_id = vvtest.m('lara')), 'Media sees she is moving to Protocol');
select vvtest.as_('james');
select vvtest.refused(format($$insert into public.assignments (event_id, team_id, position_id, member_id) values (%L, %L, %L, %L)$$, :'before', :'media', :'camera', vvtest.m('lara')), 'she isn''t put in new Media places', 'Only someone on the team');
select vvtest.as_('lara');
select public.tidy_moves(:'bethel');
select vvtest.ok(exists (select 1 from public.team_members where team_id = :'media' and member_id = vvtest.m('lara')), 'still on Media before her last date');
reset role;
update public.team_members set leaving_after = current_date - 1 where team_id = :'media' and member_id = vvtest.m('lara');
select vvtest.as_('lara');
select vvtest.ok(public.tidy_moves(:'bethel') = 1, 'after it, she leaves Media by herself');

-- ---- Taking someone off a team keeps what they served
reset role;
insert into public.assignments (event_id, team_id, position_id, member_id, status) values (:'before', :'media', :'camera', vvtest.m('kofi'), 'yes') returning id as kofi_before \gset
select a.id as kofi_soon from public.assignments a join public.events e on e.id = a.event_id where e.title = 'Today''s service' and a.team_id = :'media' and a.member_id = vvtest.m('kofi') \gset
select vvtest.as_('james');
delete from public.team_members where team_id = :'media' and member_id = vvtest.m('kofi');
select vvtest.ok((select member_id = vvtest.m('kofi') from public.assignments where id = :'kofi_before'), 'Kofi off Media: what he served stays his');
select vvtest.ok((select member_id is null from public.assignments where id = :'kofi_soon'), 'and his place next week is open');
select vvtest.refused(format($$insert into public.assignments (event_id, team_id, position_id, member_id) values (%L, %L, %L, %L)$$, :'carols', :'media', :'camera', vvtest.m('mo')), 'someone not on the team can''t be put in a place', 'Only someone on the team');

reset role;
\echo 'all passed'
