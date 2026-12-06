-- Voice Verses Online, part 4b: checklists on phones (D59). Runs after the groups tests, in
-- Bethel: Pastor Joy (super admin), James (leads Media), Nina (Media, Stream; now Protocol), Mo
-- (leads Choir), Comfort (Media, Camera 1, no phone), Kofi (on no team now). "Ministers and
-- pastors" is James by name and the whole Choir.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;

reset role;
select id as bethel from public.churches where name = 'Bethel' \gset
select id as media from public.teams where name = 'Media' and church_id = :'bethel' \gset
select id as choir from public.teams where name = 'Choir' and church_id = :'bethel' \gset
select id as camera from public.positions where name = 'Camera 1' and team_id = :'media' \gset
select id as stream from public.positions where name = 'Stream' and team_id = :'media' \gset
select id as tenor from public.positions where name = 'Tenor' and team_id = :'choir' \gset
select id as ministers from public.groups where name = 'Ministers and pastors' and church_id = :'bethel' \gset
insert into public.events (church_id, title, kind, starts_at) values (:'bethel', 'Sunday morning', 'Sunday service', now() + interval '2 hours') returning id as sunday \gset
insert into public.events (church_id, title, kind, starts_at) values (:'bethel', 'Midweek', 'Midweek', now() + interval '2 hours') returning id as midweek \gset
insert into public.events (church_id, title, kind, starts_at) values (:'bethel', 'Next Sunday', 'Sunday service', now() + interval '5 days') returning id as next_sunday \gset
insert into public.assignments (event_id, team_id, position_id, member_id, status) values (:'sunday', :'media', :'camera', vvtest.m('comfort'), 'yes');
insert into public.assignments (event_id, team_id, position_id, member_id, status) values (:'sunday', :'media', :'stream', vvtest.m('nina'), 'asked');
insert into public.assignments (event_id, team_id, position_id, member_id, status) values (:'midweek', :'media', :'camera', vvtest.m('comfort'), 'yes');
insert into public.assignments (event_id, team_id, position_id, member_id, status) values (:'next_sunday', :'media', :'stream', vvtest.m('nina'), 'yes');
insert into public.assignments (event_id, team_id, position_id, member_id, status) values (:'sunday', :'choir', :'tenor', vvtest.m('mo'), 'yes');

-- ---- Making a checklist
select vvtest.as_('james');
insert into public.checklists (church_id, name, team_id, position_ids, kinds, due_before, steps)
  values (:'bethel', ' Camera before the service ', :'media', array[:'camera']::uuid[], array['Sunday service'], 15,
    '[{"id":"battery","text":"Battery charged, and the spare in the bag","kind":"tick"},{"id":"headset","text":"Headset: talk to the booth","kind":"note"}]')
  returning id as camera_list \gset
select vvtest.ok((select name = 'Camera before the service' and made_by = vvtest.m('james') from public.checklists where id = :'camera_list'), 'James makes one for Camera 1, on Sundays; it is his');
insert into public.checklists (church_id, name, team_id, steps)
  values (:'bethel', 'Media before the service', :'media', '[{"id":"s1","text":"Phones on silent","kind":"tick"},{"id":"s2","text":"Who you handed over to","kind":"note"}]')
  returning id as media_list \gset
select vvtest.refused(format($$insert into public.checklists (church_id, name, team_id, position_ids, steps) values (%L, 'Wrong', %L, array[%L]::uuid[], '[]')$$, :'bethel', :'media', :'tenor'), 'not a position from another team', 'positions on this team');
select vvtest.refused(format($$insert into public.checklists (church_id, name, team_id, steps) values (%L, 'Bad', %L, '[{"id":"x","text":"","kind":"tick"}]')$$, :'bethel', :'media'), 'every step needs its words', 'Each step needs its words');
select vvtest.refused(format($$insert into public.checklists (church_id, name, team_id, steps) values (%L, 'Bad', %L, '[{"id":"x","text":"One","kind":"tick"},{"id":"x","text":"Two","kind":"tick"}]')$$, :'bethel', :'media'), 'each step its own id', 'its own id');
select vvtest.refused(format($$insert into public.checklists (church_id, name, group_id, steps) values (%L, 'Mine', %L, '[]')$$, :'bethel', :'ministers'), 'a leader can''t make a group''s list');
select vvtest.as_('mo');
select vvtest.refused(format($$insert into public.checklists (church_id, name, team_id, steps) values (%L, 'Not mine', %L, '[]')$$, :'bethel', :'media'), 'Mo leads the Choir, not Media');
select vvtest.as_('kofi');
select vvtest.refused(format($$insert into public.checklists (church_id, name, team_id, steps) values (%L, 'Kofi''s', %L, '[]')$$, :'bethel', :'media'), 'a volunteer can''t make one');
select vvtest.as_('joy');
insert into public.checklists (church_id, name, group_id, steps)
  values (:'bethel', 'Ministers before the service', :'ministers', '[{"id":"robe","text":"Robes ready","kind":"tick"}]')
  returning id as group_list \gset
select vvtest.ok((select position_ids = '{}' and team_id is null from public.checklists where id = :'group_list'), 'Pastor Joy makes one for a group');

-- ---- Who sees which
select vvtest.as_('nina');
select vvtest.ok(vvtest.rows('select 1 from public.checklists') = 2, 'Nina (Media) sees Media''s two lists, not the ministers''');
select vvtest.as_('mo');
select vvtest.ok(vvtest.rows('select 1 from public.checklists') = 1, 'Mo sees the ministers'' list (he is in the group with the Choir), not Media''s');
select vvtest.as_('kofi');
select vvtest.ok(vvtest.rows('select 1 from public.checklists') = 0, 'Kofi, on no team now, sees none');

-- ---- Ticking on the day
select vvtest.as_('nina');
select vvtest.refused(format($$select public.mark_step(%L, %L, 'battery', 'done')$$, :'camera_list', :'sunday'), 'Nina is on Stream: the camera list isn''t hers', 'isn’t theirs');
select public.mark_step(:'media_list', :'sunday', 's1', 'done');
select vvtest.ok((select state = 'done' and marked_by = vvtest.m('nina') from public.checklist_marks where checklist_id = :'media_list' and member_id = vvtest.m('nina') and step_id = 's1'), 'Nina ticks a step of Media''s list (every position)');
select vvtest.refused(format($$select public.mark_step(%L, %L, 's2', 'done')$$, :'media_list', :'sunday'), 'a note step needs its note', 'Write the note');
select public.mark_step(:'media_list', :'sunday', 's2', 'done', 'Handed over to James');
select vvtest.refused(format($$select public.mark_step(%L, %L, 's1', 'cant')$$, :'media_list', :'sunday'), 'can''t needs why', 'Say why');
select public.mark_step(:'media_list', :'sunday', 's1', 'cant', 'My phone is broken');
select vvtest.ok((select state = 'cant' and note = 'My phone is broken' from public.checklist_marks where checklist_id = :'media_list' and member_id = vvtest.m('nina') and step_id = 's1'), 'she changes it to can''t, with why');
select public.mark_step(:'media_list', :'sunday', 's1', null);
select vvtest.ok(vvtest.rows(format('select 1 from public.checklist_marks where checklist_id = %L and step_id = %L', :'media_list', 's1')) = 0, 'and takes it back');
select vvtest.refused(format($$select public.mark_step(%L, %L, 's1', 'done')$$, :'media_list', :'next_sunday'), 'not five days early', '4 hours before');
select vvtest.refused(format($$select public.mark_step(%L, %L, 's9', 'done')$$, :'media_list', :'sunday'), 'not a step that isn''t there', 'taken out');
select vvtest.refused(format($$select public.mark_step(%L, %L, 's1', 'done', null, %L)$$, :'media_list', :'sunday', vvtest.m('comfort')), 'a volunteer can''t tick for someone else', 'Only the person');
select vvtest.ok(vvtest.rows('select 1 from public.checklist_marks') = 1, 'Nina sees her own marks only');

select vvtest.as_('james');
select public.mark_step(:'camera_list', :'sunday', 'battery', 'done', null, vvtest.m('comfort'));
select vvtest.ok((select marked_by = vvtest.m('james') from public.checklist_marks where checklist_id = :'camera_list' and member_id = vvtest.m('comfort')), 'James ticks for Comfort, who has no phone (as the booth does)');
select vvtest.refused(format($$select public.mark_step(%L, %L, 'battery', 'done', null, %L)$$, :'camera_list', :'midweek', vvtest.m('comfort')), 'the Sunday list isn''t for Midweek', 'isn’t theirs');
select vvtest.ok(vvtest.rows('select 1 from public.checklist_marks') = 2, 'James sees every mark on Media''s lists');
select vvtest.refused(format($$select public.mark_step(%L, %L, 'robe', 'done', null, %L)$$, :'group_list', :'sunday', vvtest.m('mo')), 'James doesn''t look after the group''s list', 'Only the person');

select vvtest.as_('mo');
select public.mark_step(:'group_list', :'sunday', 'robe', 'done');
select vvtest.ok(vvtest.rows(format('select 1 from public.checklist_marks where checklist_id = %L', :'group_list')) = 1, 'Mo, serving and in the group, ticks the ministers'' list');
select vvtest.as_('james');
select vvtest.refused(format($$select public.mark_step(%L, %L, 'robe', 'done')$$, :'group_list', :'sunday'), 'James is in the group but not serving then', 'isn’t theirs');

-- ---- Changing and removing
update public.checklists set steps = '[{"id":"s2","text":"Who you handed over to","kind":"note"}]' where id = :'media_list';
select vvtest.ok((select made_by = vvtest.m('james') and jsonb_array_length(steps) = 1 from public.checklists where id = :'media_list'), 'James changes the steps; it stays his');
select vvtest.as_('nina');
update public.checklists set name = 'Nina''s now' where id = :'media_list';
select vvtest.ok((select name = 'Media before the service' from public.checklists where id = :'media_list'), 'Nina can''t change it');
delete from public.checklists where id = :'media_list';
select vvtest.as_('james');
select vvtest.ok(vvtest.rows(format('select 1 from public.checklists where id = %L', :'media_list')) = 1, 'nor remove it');
delete from public.checklists where id = :'media_list';
select vvtest.ok(vvtest.rows(format('select 1 from public.checklists where id = %L', :'media_list')) = 0, 'James removes it, with its marks');

reset role;
\echo 'all passed'
