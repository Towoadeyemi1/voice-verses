-- Voice Verses Online, part 3c: on the day (D57). Runs after online_teams_planning.test.sql, in its
-- church (Bethel): Pastor Joy (super admin), James (leads Media), Kofi and Lara (Media, Camera 1),
-- Nina (Media, Stream; Choir, Tenor), Mo (leads Choir), Comfort (Media, no phone).
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;

reset role;
select id as bethel from public.churches where name = 'Bethel' \gset
select id as media from public.teams where name = 'Media' and church_id = :'bethel' \gset
select id as camera from public.positions where name = 'Camera 1' and team_id = :'media' \gset
select id as stream from public.positions where name = 'Stream' and team_id = :'media' \gset
insert into public.events (church_id, title, kind, starts_at) values (:'bethel', 'Today''s service', 'Sunday service', now() + interval '1 hour') returning id as today \gset
insert into public.events (church_id, title, kind, starts_at) values (:'bethel', 'Next week', 'Sunday service', now() + interval '7 days') returning id as later \gset
update public.members set resting_until = null where church_id = :'bethel';
insert into public.assignments (church_id, event_id, team_id, position_id, member_id, status) values
  (:'bethel', :'today', :'media', :'camera', vvtest.m('kofi'), 'yes') returning id as kofi_place \gset
insert into public.assignments (church_id, event_id, team_id, position_id, member_id, status) values
  (:'bethel', :'today', :'media', :'stream', vvtest.m('nina'), 'asked') returning id as nina_place \gset
insert into public.assignments (church_id, event_id, team_id, position_id, member_id, status) values
  (:'bethel', :'later', :'media', :'camera', vvtest.m('kofi'), 'yes') returning id as kofi_later \gset
insert into public.assignments (church_id, event_id, team_id, position_id, member_id, status) values
  (:'bethel', :'today', :'media', :'camera', vvtest.m('lara'), 'draft') returning id as lara_draft \gset

-- ---- Checking in
select vvtest.as_('kofi');
select public.check_in(:'kofi_place');
select vvtest.ok((select checked_in_at is not null and checked_in_by = vvtest.m('kofi') from public.assignments where id = :'kofi_place'), 'Kofi checks in on his phone');
select vvtest.refused(format($$select public.check_in(%L)$$, :'kofi_later'), 'not a week early', '4 hours before');
select vvtest.refused(format($$select public.check_in(%L)$$, :'nina_place'), 'not for Nina', 'isn’t yours');
update public.assignments set checked_in_at = now() where id = :'nina_place';
reset role;
select vvtest.ok((select checked_in_at is null from public.assignments where id = :'nina_place'), 'a volunteer can''t tick someone directly: Nina is still not here');
select vvtest.as_('kofi');

select vvtest.as_('nina');
select public.check_in(:'nina_place');
select vvtest.ok((select status = 'yes' and checked_in_at is not null from public.assignments where id = :'nina_place'), 'Nina hadn''t answered: checking in says she''s serving');
select public.check_in(:'nina_place', false);
select vvtest.ok((select checked_in_at is null from public.assignments where id = :'nina_place'), 'and she can take it back');

select vvtest.as_('james');
select public.check_in(:'nina_place');
select vvtest.ok((select checked_in_by = vvtest.m('james') from public.assignments where id = :'nina_place'), 'James ticks Nina at the booth, and it says he did');
select vvtest.refused(format($$select public.check_in(%L)$$, :'lara_draft'), 'a place never sent can''t be checked in', 'Only someone asked');
select vvtest.as_('mo');
select vvtest.refused(format($$select public.check_in(%L)$$, :'kofi_place', false), 'another team''s leader can''t', 'isn’t yours');

-- ---- A stand-in: Kofi isn't here after all
reset role;
delete from public.assignments where id = :'lara_draft';
update public.assignments set checked_in_at = null, checked_in_by = null where id = :'kofi_place';
select vvtest.as_('kofi');
select vvtest.refused(format($$select public.ask_stand_in(%L)$$, :'kofi_place'), 'a volunteer can''t ask for a stand-in', 'Only the team');
select vvtest.as_('james');
select vvtest.refused(format($$select public.ask_stand_in(%L)$$, :'kofi_later'), 'not before the day', 'on the day');
select public.ask_stand_in(:'kofi_place', 'Kofi isn''t here yet') as stand_in \gset
select vvtest.ok((select kind = 'stand_in' and for_member = vvtest.m('kofi') and asked_by = vvtest.m('james') and state = 'open' from public.swaps where id = :'stand_in'), 'James asks for a stand-in for Kofi''s Camera 1');
select vvtest.as_('nina');
select vvtest.refused(format($$select public.take_swap(%L)$$, :'stand_in'), 'Nina doesn''t serve on Camera 1', 'isn’t one you can take');
select vvtest.as_('lara');
select vvtest.ok(vvtest.rows(format('select 1 from public.swaps where id = %L', :'stand_in')) = 1, 'Lara sees it');
select public.take_swap(:'stand_in');
select vvtest.as_('james');
select vvtest.ok((select member_id = vvtest.m('lara') and status = 'yes' and checked_in_at is not null and checked_in_by = vvtest.m('lara') from public.assignments where id = :'kofi_place'), 'Lara stands in: the place is hers, and she''s here');
select vvtest.ok((select state = 'taken' and taken_by = vvtest.m('lara') from public.swaps where id = :'stand_in'), 'James sees she took it');
select vvtest.refused(format($$select public.ask_stand_in(%L)$$, :'kofi_place'), 'no stand-in for someone already here', 'already here');

-- Someone else put in the place hasn't arrived
update public.assignments set member_id = vvtest.m('kofi') where id = :'kofi_place';
select vvtest.ok((select checked_in_at is null from public.assignments where id = :'kofi_place'), 'putting someone else in the place clears the check-in');

-- An ordinary swap still asks as before, and isn't checked in when taken
select vvtest.as_('kofi');
select public.ask_for_swap(:'kofi_later') as later_swap \gset
select vvtest.as_('lara');
select public.take_swap(:'later_swap');
select vvtest.ok((select member_id = vvtest.m('lara') and checked_in_at is null from public.assignments where id = :'kofi_later'), 'a swap next week isn''t a check-in');
select vvtest.ok((select kind = 'swap' and for_member is null from public.swaps where id = :'later_swap'), 'and stays a swap');

reset role;
\echo 'all passed'
