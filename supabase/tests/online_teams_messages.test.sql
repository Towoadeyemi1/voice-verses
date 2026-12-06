-- Voice Verses Online, part 3a: messages to a team, who read them, who is coming, and swaps (D55).
-- Runs after online_teams.test.sql, in its church (Bethel): Pastor Joy (super admin), James
-- (leads Media), Kofi and Lara (Media, Camera 1), Nina (Media, Stream; Choir, Tenor), Mo (leads Choir).
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;

reset role;
select id as bethel from public.churches where name = 'Bethel' \gset
select id as media from public.teams where name = 'Media' and church_id = :'bethel' \gset
select id as choir from public.teams where name = 'Choir' and church_id = :'bethel' \gset
select id as camera from public.positions where name = 'Camera 1' and team_id = :'media' \gset
select id as stream from public.positions where name = 'Stream' and team_id = :'media' \gset
insert into public.events (church_id, title, kind, starts_at, parts) values (:'bethel', 'Carols by candlelight', 'Special', now() + interval '10 days',
  '[{"name":"Welcome","section":"Opening","about":"","start":0,"minutes":5},{"name":"O Come, All Ye Faithful","section":"Worship","about":"","start":5,"minutes":6}]')
  returning id as carols \gset
-- Lara, then Kofi: Lara is already on Camera 1 at another service, so start clean for this one
delete from public.assignments where team_id = :'media';
select vvtest.as_('james');
insert into public.assignments (event_id, team_id, position_id, member_id) values (:'carols', :'media', :'camera', vvtest.m('kofi')) returning id as kofi_place \gset
insert into public.assignments (event_id, team_id, position_id, member_id) values (:'carols', :'media', :'stream', vvtest.m('nina')) returning id as nina_place \gset
select public.send_requests(:'media', array[:'kofi_place', :'nina_place']::uuid[]);

-- ---- Writing to the team
select public.send_message(:'media', 'team', 'Training for new camera volunteers: Thursday, 19:00 in the booth.', pinned => true, ask_coming => true) as training \gset
select vvtest.ok((select count(*) = 3 from public.message_recipients where message_id = :'training'), 'to the whole team: Kofi, Lara and Nina (not James himself)');
select public.send_message(:'media', 'serving', 'Sound check moves to 8:00.', for_event => :'carols', run_sheet => true) as serving \gset
select vvtest.ok((select string_agg(m.name, ',' order by m.name) = 'Kofi,Nina' from public.message_recipients r join public.members m on m.id = r.member_id where r.message_id = :'serving'), 'to everyone serving at Carols: Kofi and Nina');
select public.send_message(:'media', 'position', 'Cameras: new batteries are in the drawer.', for_position => :'camera') as cams \gset
select vvtest.ok((select string_agg(m.name, ',' order by m.name) = 'Kofi,Lara' from public.message_recipients r join public.members m on m.id = r.member_id where r.message_id = :'cams'), 'to one position: Kofi and Lara');
select public.send_message(:'media', 'person', 'Can you come at 7:45?', for_person => vvtest.m('lara')) as to_lara \gset
select vvtest.refused(format($$select public.send_message(%L, 'person', 'Hello', for_person => %L)$$, :'media', vvtest.m('mo')), 'only to someone on the team', 'someone on the team');
select vvtest.refused(format($$select public.send_message(%L, 'serving', 'Hello')$$, :'media'), 'serving needs the service', 'Choose the service');
select vvtest.refused(format($$select public.send_message(%L, 'leaders', 'Hello')$$, :'media'), 'nobody else leads Media yet', 'Nobody is in that group');
select vvtest.refused(format($$insert into public.messages (team_id, sent_to, body) values (%L, 'team', 'Sneaky')$$, :'media'), 'messages are written through send_message only');

select vvtest.as_('kofi');
select vvtest.refused(format($$select public.send_message(%L, 'team', 'Hi all')$$, :'media'), 'a volunteer can''t write to the whole team', 'Only the team');
select vvtest.ok(vvtest.rows('select 1 from public.messages where team_id = ''' || :'media' || '''') = 3, 'Kofi sees the three that went to him');
select vvtest.ok(vvtest.rows(format('select 1 from public.messages where id = %L', :'to_lara')) = 0, 'not the one to Lara');
select vvtest.ok(vvtest.rows(format('select 1 from public.message_recipients where message_id = %L', :'training')) = 1, 'and only his own line of who read it');
select vvtest.ok((select parts->1->>'name' = 'O Come, All Ye Faithful' from public.events where id = :'carols'), 'the run sheet is the service''s parts');
select public.read_message(:'training');
select public.answer_message(:'training', true);
select vvtest.refused(format($$select public.answer_message(%L, true)$$, :'serving'), 'that one doesn''t ask who is coming', 'doesn’t ask');
update public.messages set pinned = false where id = :'training';
select vvtest.ok((select pinned from public.messages where id = :'training'), 'a volunteer can''t unpin it');
select vvtest.refused(format($$update public.message_recipients set read_at = now() where message_id = %L$$, :'serving'), 'reading goes through read_message');

select vvtest.as_('nina');
select public.reply(:'serving', 'I’ll bring the new clicker.') as nina_reply \gset
select vvtest.as_('mo');
select vvtest.ok(vvtest.rows('select 1 from public.messages where team_id = ''' || :'media' || '''') = 0, 'the Choir''s leader sees none of Media''s messages');
select vvtest.refused(format($$select public.reply(%L, 'Me too')$$, :'serving'), 'nor replies to them', 'isn’t one of yours');

select vvtest.as_('james');
select vvtest.ok((select count(*) filter (where read_at is not null) = 1 and count(*) = 3 and count(*) filter (where coming) = 1 from public.message_recipients where message_id = :'training'), 'James sees 1 of 3 read, 1 coming');
select vvtest.ok((select r.member_id = vvtest.m('james') from public.message_recipients r where r.message_id = :'nina_reply' and r.member_id = vvtest.m('james')), 'Nina''s reply comes to James');
select vvtest.ok((select count(*) = 2 from public.message_recipients where message_id = :'nina_reply'), 'and to Kofi, who the message went to (not Nina herself)');
select vvtest.as_('kofi');
select public.read_message(:'serving');
select vvtest.ok((select read_at is not null from public.message_recipients where message_id = :'nina_reply' and member_id = vvtest.m('kofi')), 'reading a message reads its replies');
select vvtest.as_('joy');
select vvtest.ok(vvtest.rows('select 1 from public.messages where team_id = ''' || :'media' || '''') = 5, 'an admin sees all of the team''s messages');
update public.messages set pinned = false where id = :'training';
select vvtest.ok((select not pinned from public.messages where id = :'training'), 'and unpins one');

-- ---- Swaps
select vvtest.as_('kofi');
select public.answer_place(:'kofi_place', true);
select vvtest.refused(format($$select public.ask_for_swap(%L)$$, :'nina_place'), 'Kofi can''t ask a swap for Nina''s place', 'isn’t yours');
select vvtest.refused(format($$select public.ask_for_swap(%L, %L)$$, :'kofi_place', vvtest.m('nina')), 'only with someone in the same position', 'same position');
select public.ask_for_swap(:'kofi_place', note => 'Family visit') as swap \gset
select vvtest.as_('lara');
select vvtest.ok((select state = 'open' and note = 'Family visit' from public.swaps where id = :'swap'), 'Lara sees Kofi''s swap');
select vvtest.as_('nina');
select vvtest.refused(format($$select public.take_swap(%L)$$, :'swap'), 'Nina doesn''t hold Camera 1', 'isn’t one you can take');
select vvtest.as_('mo');
select vvtest.ok(vvtest.rows(format('select 1 from public.swaps where id = %L', :'swap')) = 0, 'another team doesn''t see it');
select vvtest.as_('lara');
select public.take_swap(:'swap');
select vvtest.as_('james');
select vvtest.ok((select member_id = vvtest.m('lara') and status = 'yes' and answered_by = vvtest.m('lara') from public.assignments where id = :'kofi_place'), 'Lara has the place, and is coming');
select vvtest.ok((select state = 'taken' and taken_by = vvtest.m('lara') from public.swaps where id = :'swap'), 'James sees the swap taken, by Lara');
select vvtest.as_('kofi');
select vvtest.refused(format($$select public.take_swap(%L)$$, :'swap'), 'a swap is taken once', 'taken');

-- A swap offered to one person; a leader ends it to find someone themselves
select vvtest.as_('lara');
select public.ask_for_swap(:'kofi_place', vvtest.m('kofi')) as swap2 \gset
select vvtest.as_('james');
select public.withdraw_swap(:'swap2');
select vvtest.ok((select state = 'withdrawn' from public.swaps where id = :'swap2'), 'James ends Lara''s swap');
select vvtest.as_('lara');
select public.ask_for_swap(:'kofi_place') as swap3 \gset
select vvtest.as_('james');
update public.assignments set member_id = vvtest.m('kofi') where id = :'kofi_place';
select vvtest.ok((select state = 'withdrawn' from public.swaps where id = :'swap3'), 'a leader putting someone else in the place ends its swap');
select vvtest.ok((select status = 'draft' from public.assignments where id = :'kofi_place'), 'and that place is planned again, not yet asked');

reset role;
\echo 'all passed'
