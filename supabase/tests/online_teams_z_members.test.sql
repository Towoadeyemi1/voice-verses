-- Voice Verses Online, part 4c: the members' app (D60). Runs after the checklist tests, in Bethel:
-- Pastor Joy (super admin), James (leads Media, not an admin), Nina (a volunteer). Pastor Daniel is
-- Grace Chapel's super admin. Signed out is anyone with the page's link.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;

reset role;
select id as bethel from public.churches where name = 'Bethel' \gset
select id as grace from public.churches where name like 'Grace Chapel%' \gset
update public.churches set time_zone = 'Africa/Lagos' where id = :'bethel';

-- ---- The church's page
select vvtest.as_('james');
select vvtest.refused(format($$insert into public.church_pages (church_id, open) values (%L, true)$$, :'bethel'), 'a team leader can''t open the church''s page');
select vvtest.refused(format($$select public.new_page_code(%L)$$, :'bethel'), 'nor make its link', 'Only an admin');
select vvtest.as_('joy');
insert into public.church_pages (church_id) values (:'bethel');
select vvtest.ok((select not open and code ~ '^[a-z0-9]{10}$' and morning = '06:00' from public.church_pages where church_id = :'bethel'), 'Pastor Joy makes the page: closed until opened, a link, 6:00 mornings');
select code as old_code from public.church_pages where church_id = :'bethel' \gset
select public.new_page_code(:'bethel') as code \gset
select vvtest.ok(:'code' <> :'old_code', 'a new link replaces the old one');
select vvtest.as_('daniel');
select vvtest.ok(vvtest.rows('select 1 from public.church_pages') = 0, 'Grace Chapel''s admin doesn''t see Bethel''s page');
select vvtest.refused(format($$select public.new_page_code(%L)$$, :'bethel'), 'nor change its link', 'Only an admin');

-- ---- Publishing a sermon (the booth signs in as an admin)
select vvtest.as_('joy');
insert into public.sermons (church_id, source_id, title, preacher, preached_at, seconds, description, audio_path, chapters, notes, transcript)
  values (:'bethel', 'rec-1', ' Hope that holds ', 'Pastor Joy', now() - interval '2 days', 2472, 'Hope holds us.', :'bethel' || '/rec-1.mp3',
    '[{"at": 370, "title": "Hope holds us", "verses": 2}, {"at": 1185, "title": "Hope does not put us to shame", "verses": 1}]',
    '{"points": [{"title": "Hope holds us"}], "scriptures": [{"reference": "Hebrews 6:19", "text": "Which hope we have as an anchor of the soul"}]}',
    '[{"at": 12.5, "text": "Turn with me to Hebrews six."}]')
  returning id as sermon \gset
select vvtest.ok((select title = 'Hope that holds' and made_by = private.my_member(:'bethel') from public.sermons where id = :'sermon'), 'Pastor Joy publishes a sermon; it is hers');
select vvtest.refused(format($$insert into public.sermons (church_id, source_id, title, preached_at, seconds, audio_path) values (%L, 'rec-x', 'Elsewhere', now(), 60, %L)$$, :'bethel', :'grace' || '/x.mp3'), 'its sound is always in the church''s own folder');
select vvtest.refused(format($$insert into public.sermons (church_id, source_id, title, preached_at, seconds, chapters) values (%L, 'rec-y', 'Bad', now(), 60, '[{"title": "No time"}]')$$, :'bethel'), 'a chapter needs its time', 'its time');
select vvtest.refused(format($$insert into public.sermons (church_id, source_id, title, preached_at, seconds) values (%L, 'rec-1', 'Again', now(), 60)$$, :'bethel'), 'one sermon per recording: publishing again changes it');
-- The week: Monday to Sunday after the sermon; Monday has come, Sunday has not
insert into public.devotionals (sermon_id, church_id, day, shows_on, title, reference, verse, bible, thought, today, clip_at) values
  (:'sermon', :'bethel', 1, current_date - 1, 'An anchor in the storm', 'Hebrews 6:19', 'Which hope we have as an anchor of the soul', 'KJV', 'An anchor holds the boat.', 'Name your storm.', 370),
  (:'sermon', :'bethel', 7, current_date + 3, 'Ready for Sunday', null, null, null, 'Come ready.', null, null);

select vvtest.as_('james');
select vvtest.refused(format($$insert into public.sermons (church_id, source_id, title, preached_at, seconds) values (%L, 'rec-2', 'Mine', now(), 60)$$, :'bethel'), 'a team leader can''t publish');
update public.sermons set title = 'Changed' where id = :'sermon';
select vvtest.ok((select title = 'Hope that holds' from public.sermons where id = :'sermon'), 'nor change one');
select vvtest.ok(vvtest.rows('select 1 from public.sermons') = 1, 'members signed in see the church''s sermons');
select vvtest.ok(vvtest.rows('select 1 from public.devotionals') = 1, '…and only the days whose morning has come');
select vvtest.as_('daniel');
select vvtest.ok(vvtest.rows('select 1 from public.sermons') = 0, 'another church sees none');
select vvtest.refused(format($$insert into public.sermons (church_id, source_id, title, preached_at, seconds) values (%L, 'rec-3', 'Not ours', now(), 60)$$, :'bethel'), 'nor publishes to Bethel');

-- ---- Anyone with the link
select vvtest.as_(null);
select vvtest.refused('select * from public.sermons', 'signed out: no table can be read');
select vvtest.ok(public.members_page(:'code') is null, 'the page shows nothing until an admin opens it');
reset role;
update public.church_pages set open = true where church_id = :'bethel';
select vvtest.as_(null);
select public.members_page(:'code') as page \gset
select vvtest.ok((:'page'::jsonb #>> '{church,name}') = 'Bethel' and (:'page'::jsonb #>> '{church,morning}') = '06:00', 'open: the church''s name and its mornings');
select vvtest.ok(jsonb_array_length(:'page'::jsonb -> 'sermons') = 1 and not (:'page'::jsonb #> '{sermons,0}' ? 'transcript'), 'its sermons, without their transcripts');
select vvtest.ok((:'page'::jsonb #>> '{week,total}')::int = 2 and jsonb_array_length(:'page'::jsonb #> '{week,days}') = 1 and (:'page'::jsonb #>> '{week,nextOn}')::date = current_date + 3, 'this week: one day shown of two, and when the next one comes');
select vvtest.ok(public.members_page(upper(:'code')) is not null, 'the link works in capitals too');
select vvtest.ok(public.members_page(:'old_code') is null, 'the old link shows nothing');
select vvtest.ok(public.members_page('nothing1') is null, 'nor a made-up one');
select vvtest.ok((public.members_sermon(:'code', :'sermon') #>> '{transcript,0,text}') = 'Turn with me to Hebrews six.' and jsonb_array_length(public.members_sermon(:'code', :'sermon') -> 'days') = 1, 'one sermon in full: its transcript and its shown days');
select vvtest.ok(public.members_sermon(:'old_code', :'sermon') is null, 'not with the old link');

-- ---- The church's time zone decides the morning
reset role;
update public.church_pages set morning = '23:59' where church_id = :'bethel';
update public.devotionals set shows_on = (now() at time zone 'Africa/Lagos')::date where sermon_id = :'sermon' and day = 1;
select vvtest.as_(null);
select vvtest.ok(jsonb_array_length(public.members_page(:'code') #> '{week,days}') = 0 or (now() at time zone 'Africa/Lagos')::time >= '23:59', 'a day shows only from its morning, in the church''s time zone');
reset role;
update public.church_pages set morning = '00:00' where church_id = :'bethel';
select vvtest.as_(null);
select vvtest.ok(jsonb_array_length(public.members_page(:'code') #> '{week,days}') = 1, '…and is there once that morning has come');

-- ---- Publishing again, closing, removing
select vvtest.as_('joy');
update public.sermons set title = 'Hope that holds (again)' where id = :'sermon';
select vvtest.ok((select title = 'Hope that holds (again)' from public.sermons where id = :'sermon'), 'publishing again changes it');
update public.church_pages set open = false where church_id = :'bethel';
select vvtest.as_(null);
select vvtest.ok(public.members_page(:'code') is null and public.members_sermon(:'code', :'sermon') is null, 'closed: the link shows nothing at once');
select vvtest.as_('joy');
delete from public.sermons where id = :'sermon';
select vvtest.ok(vvtest.rows('select 1 from public.devotionals') = 0, 'removing a sermon takes its week with it');

reset role;
\echo 'all passed'
