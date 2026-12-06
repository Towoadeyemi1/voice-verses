-- Voice Verses Online, part 3b: planning a month (D56). Runs after online_teams_messages.test.sql,
-- in its church (Bethel): Pastor Joy (super admin), James (leads Media), Kofi and Lara (Media,
-- Camera 1), Nina (Media, Stream; Choir, Tenor), Mo (leads Choir). Mama Comfort joins Media with
-- no phone: James answers for her.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;

reset role;
select id as bethel from public.churches where name = 'Bethel' \gset
select id as media from public.teams where name = 'Media' and church_id = :'bethel' \gset
select id as choir from public.teams where name = 'Choir' and church_id = :'bethel' \gset
select id as camera from public.positions where name = 'Camera 1' and team_id = :'media' \gset
select to_char(date_trunc('month', current_date) + interval '1 month', 'YYYY-MM-DD') as next_month \gset
select to_char(date_trunc('month', current_date) - interval '1 month', 'YYYY-MM-DD') as last_month \gset

select vvtest.as_('james');
insert into public.members (church_id, name, status, invited_by) values (:'bethel', 'Comfort', 'added', vvtest.m('james')) returning id as comfort \gset
insert into public.team_members (team_id, member_id) values (:'media', :'comfort');

-- ---- The day the team plans
select vvtest.ok((select plan_day = 20 from public.teams where id = :'media'), 'a team plans on the 20th unless it says otherwise');
update public.teams set plan_day = 18 where id = :'media';
select vvtest.ok((select plan_day = 18 from public.teams where id = :'media'), 'its leader moves it to the 18th');
select vvtest.refused(format($$update public.teams set plan_day = 31 where id = %L$$, :'media'), 'a day every month has (1 to 28)');
select vvtest.as_('kofi');
update public.teams set plan_day = 2 where id = :'media';
select vvtest.ok((select plan_day = 18 from public.teams where id = :'media'), 'a volunteer can''t change it');

-- ---- Asking everyone to check next month
select vvtest.as_('kofi');
select vvtest.refused(format($$select public.ask_to_check(%L, %L)$$, :'media', :'next_month'), 'only the team''s leaders ask', 'Only the team');
select vvtest.as_('james');
select vvtest.refused(format($$select public.ask_to_check(%L, %L)$$, :'media', :'last_month'), 'not for a month that has gone', 'gone');
select vvtest.ok((select string_agg(m.name, ',' order by m.name) = 'Kofi,Lara,Nina' from public.ask_to_check(:'media', :'next_month') x join public.members m on m.id = x), 'asks Kofi, Lara and Nina (not James, nor Comfort with no phone)');
select vvtest.ok((select asked_by = vvtest.m('james') and reminded_at is null from public.month_asks where team_id = :'media' and month = :'next_month'), 'it''s noted that James asked');

select vvtest.as_('kofi');
select public.check_month(vvtest.m('kofi'), (:'next_month')::date + 14);
select vvtest.ok((select month = :'next_month' and checked_by = vvtest.m('kofi') from public.month_checks where member_id = vvtest.m('kofi')), 'Kofi checks next month (any day in it counts as the month)');
select vvtest.refused(format($$select public.check_month(%L, %L)$$, vvtest.m('lara'), :'next_month'), 'not for Lara', 'Only they');
select vvtest.refused(format($$select public.check_month(%L, %L)$$, :'comfort', :'next_month'), 'nor for Comfort: only her leaders answer for her', 'Only they');
select vvtest.ok(vvtest.rows(format('select 1 from public.month_asks where team_id = %L', :'media')) = 1, 'Kofi sees when his team was asked');
select vvtest.refused(format($$insert into public.month_checks (member_id, church_id, month) values (%L, %L, %L)$$, vvtest.m('lara'), :'bethel', :'next_month'), 'checks go through check_month only');

select vvtest.as_('james');
select public.check_month(:'comfort', :'next_month');
select vvtest.ok((select checked_by = vvtest.m('james') from public.month_checks where member_id = :'comfort'), 'James checks for Comfort, and it says he did');
select vvtest.ok((select string_agg(m.name, ',' order by m.name) = 'Lara,Nina' from public.ask_to_check(:'media', :'next_month') x join public.members m on m.id = x), 'a reminder goes to Lara and Nina only');
select vvtest.ok((select reminded_at is not null from public.month_asks where team_id = :'media' and month = :'next_month'), 'and the reminder is noted');
select vvtest.ok(vvtest.rows('select 1 from public.month_checks') = 2, 'James sees who has checked');
select vvtest.as_('mo');
select vvtest.ok(vvtest.rows(format('select 1 from public.month_checks where member_id = %L', vvtest.m('kofi'))) = 0, 'the Choir''s leader doesn''t see Media''s Kofi checking');
select vvtest.ok(vvtest.rows(format('select 1 from public.month_asks where team_id = %L', :'media')) = 0, 'nor when Media asked');
select vvtest.as_('kofi');
select public.check_month(vvtest.m('kofi'), :'next_month', false);
select vvtest.ok(vvtest.rows('select 1 from public.month_checks where member_id = vvtest.m(''kofi'')') = 0, 'Kofi takes it back');

-- ---- Resting from serving
select vvtest.as_('lara');
select vvtest.refused(format($$select public.rest_until(%L, %L)$$, vvtest.m('lara'), current_date - 1), 'resting needs a day to come', 'next year');
select public.rest_until(vvtest.m('lara'), current_date + 40);
select vvtest.ok((select resting_until = current_date + 40 from public.members where id = vvtest.m('lara')), 'Lara rests for 40 days, her choice');
select vvtest.refused(format($$update public.members set resting_until = null where id = %L$$, vvtest.m('lara')), 'resting is changed through rest_until only');
select vvtest.as_('james');
select vvtest.refused(format($$select public.rest_until(%L, null)$$, vvtest.m('lara')), 'her leader can''t end her rest', 'Only they');
select public.rest_until(:'comfort', current_date + 10);
select vvtest.ok((select resting_until is not null from public.members where id = :'comfort'), 'but rests Comfort, who has no phone');
select vvtest.as_('lara');
select public.rest_until(vvtest.m('lara'), null);
select vvtest.ok((select resting_until is null from public.members where id = vvtest.m('lara')), 'Lara serves again when she chooses');

-- ---- Households
select vvtest.as_('kofi');
insert into public.households (member_a, member_b, together) values (vvtest.m('kofi'), vvtest.m('lara'), false);
select vvtest.ok((select count(*) = 1 and bool_and(member_a < member_b) and bool_and(set_by = vvtest.m('kofi')) and bool_and(church_id = :'bethel') from public.households), 'Kofi and Lara: apart, kept in one order, set by Kofi');
select vvtest.refused(format($$insert into public.households (member_a, member_b, together) values (%L, %L, true)$$, vvtest.m('lara'), vvtest.m('kofi')), 'the same two once, whichever way round');
select vvtest.refused(format($$insert into public.households (member_a, member_b, together) values (%L, %L, true)$$, vvtest.m('nina'), vvtest.m('mo')), 'Kofi can''t link two other people');
select vvtest.refused(format($$insert into public.households (member_a, member_b, together) values (%L, %L, true)$$, vvtest.m('kofi'), vvtest.m('kofi')), 'nor himself', 'someone else');
select vvtest.as_('nina');
select vvtest.ok(vvtest.rows('select 1 from public.households') = 0, 'Nina doesn''t see their household');
update public.households set together = true;
select vvtest.as_('james');
select vvtest.ok((select not together from public.households), 'nor change it');
select vvtest.ok(vvtest.rows('select 1 from public.households') = 1, 'their leader sees it');
insert into public.households (member_a, member_b, together) values (:'comfort', vvtest.m('nina'), true);
select vvtest.ok(vvtest.rows('select 1 from public.households') = 2, 'and links Comfort (no phone) with Nina, together');

reset role;
insert into public.events (church_id, title, kind, starts_at) values (:'bethel', 'Planning Sunday', 'Sunday service', (:'next_month')::date + interval '9 days 9 hours') returning id as plan_sunday \gset
insert into public.assignments (church_id, event_id, team_id, position_id, member_id, status)
  values (:'bethel', :'plan_sunday', :'media', :'camera', vvtest.m('lara'), 'yes');
select vvtest.as_('james');
select vvtest.ok((select count(*) = 4 from public.households_of_team(:'media', now(), now() + interval '90 days') where event_id is null), 'Media''s households: Kofi–Lara and Comfort–Nina, from both sides');
select vvtest.ok((select bool_and(partner_name = 'Lara' and not together) from public.households_of_team(:'media', now(), now() + interval '90 days') where event_id = :'plan_sunday' and member_id = vvtest.m('kofi')), 'Lara serves on Planning Sunday: Kofi is kept apart from it');
select vvtest.as_('kofi');
select vvtest.ok(vvtest.rows(format('select 1 from public.households_of_team(%L, now(), now() + interval ''90 days'')', :'media')) = 0, 'only leaders and admins see the team''s households');
select vvtest.as_('lara');
delete from public.households where member_b = vvtest.m('lara') or member_a = vvtest.m('lara');
select vvtest.as_('james');
select vvtest.ok(vvtest.rows('select 1 from public.households') = 1, 'Lara ends hers; Comfort and Nina''s stays');

-- ---- The calendar link
select vvtest.as_('kofi');
select public.calendar_link(:'bethel') as kofi_link \gset
select vvtest.ok(length(:'kofi_link') = 64, 'Kofi gets a long private link');
select vvtest.ok(public.calendar_link(:'bethel') = :'kofi_link', 'the same link next time');
select vvtest.ok(public.calendar_link(:'bethel', true) <> :'kofi_link', 'a new link when he asks for one (the old one stops)');
select vvtest.refused('select * from public.calendar_links', 'nobody reads the links directly');
select vvtest.as_('mo');
select vvtest.ok(public.calendar_link(:'bethel') <> :'kofi_link', 'Mo''s link is his own');
select vvtest.as_(null);
select vvtest.refused(format($$select public.calendar_link(%L)$$, :'bethel'), 'not signed in, no link');

reset role;
\echo 'all passed'
