-- Voice Verses Online: our podcast (C3a, D61). Runs after the members' app tests, in Bethel:
-- Pastor Joy (super admin), James (leads Media, not an admin), Nina (a volunteer). Pastor Daniel is
-- Grace Chapel's super admin. Podcast apps read the feed signed out.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;

reset role;
select id as bethel from public.churches where name = 'Bethel' \gset
select id as grace from public.churches where name like 'Grace Chapel%' \gset

-- ---- Making the podcast
select vvtest.as_('james');
select vvtest.refused(format($$insert into public.podcasts (church_id, title, author) values (%L, 'Mine', 'James')$$, :'bethel'), 'a team leader can''t make the church''s podcast');
select vvtest.as_('joy');
insert into public.podcasts (church_id, title, author, description, owner_email)
  values (:'bethel', ' Bethel Sermons ', 'Bethel', 'Sunday by Sunday.', ' office@bethel.example ')
  returning id as podcast, code as feed_code \gset
select vvtest.ok((select title = 'Bethel Sermons' and owner_email = 'office@bethel.example' and language = 'en' and category = 'Religion & Spirituality' and subcategory = 'Christianity' from public.podcasts where id = :'podcast'), 'Pastor Joy makes the podcast: tidied, in English, Religion & Spirituality › Christianity');
select vvtest.ok(:'feed_code' ~ '^[a-z0-9]{16}$', 'it has its feed''s link');
select vvtest.refused(format($$insert into public.podcasts (church_id, title, author) values (%L, 'Second', 'Bethel')$$, :'bethel'), 'one podcast for each church');
select vvtest.refused(format($$update public.podcasts set cover_path = %L where id = %L$$, :'grace' || '/podcast/cover.jpg', :'podcast'), 'its cover is always in the church''s own folder');
select vvtest.refused(format($$update public.podcasts set owner_email = 'not an email' where id = %L$$, :'podcast'), 'the owner''s email is an email');
select vvtest.refused(format($$update public.podcasts set code = 'abcdefabcdefabcd' where id = %L$$, :'podcast'), 'the feed''s link never changes');
update public.podcasts set cover_path = :'bethel' || '/podcast/cover-1.jpg', listed = '{"apple": {"at": "2026-11-02"}}' where id = :'podcast';
select vvtest.ok((select cover_path like '%cover-1.jpg' and listed ? 'apple' from public.podcasts where id = :'podcast'), 'a cover, and Apple Podcasts marked as listed');

-- ---- Sending episodes (the booth signs in as an admin)
insert into public.episodes (podcast_id, church_id, source_id, title, description, preached_at, audio_path, bytes, seconds)
  values (:'podcast', :'bethel', 'rec-1', ' Hope that holds ', 'Hope holds us.', now() - interval '1 day', :'bethel' || '/podcast/rec-1.mp3', 19800000, 2472)
  returning id as ep1, guid as guid1 \gset
select vvtest.ok((select title = 'Hope that holds' and state = 'published' and published_at is not null and made_by = private.my_member(:'bethel') from public.episodes where id = :'ep1'), 'Pastor Joy sends an episode: published at once, and hers');
insert into public.episodes (podcast_id, church_id, source_id, title, preached_at, audio_path, bytes, seconds, state)
  values (:'podcast', :'bethel', 'rec-2', 'Faith for the next step', now(), :'bethel' || '/podcast/rec-2.mp3', 17000000, 2160, 'waiting')
  returning id as ep2 \gset
select vvtest.ok((select state = 'waiting' and published_at is null from public.episodes where id = :'ep2'), 'another waits to be approved');
select vvtest.refused(format($$insert into public.episodes (podcast_id, church_id, source_id, title, preached_at, audio_path, bytes, seconds) values (%L, %L, 'rec-1', 'Again', now(), %L, 10, 10)$$, :'podcast', :'bethel', :'bethel' || '/podcast/again.mp3'), 'one episode per recording: sending again changes it');
select vvtest.refused(format($$insert into public.episodes (podcast_id, church_id, source_id, title, preached_at, audio_path, bytes, seconds) values (%L, %L, 'rec-x', 'Elsewhere', now(), %L, 10, 10)$$, :'podcast', :'bethel', :'grace' || '/x.mp3'), 'its sound is always in the church''s own folder');
select vvtest.refused(format($$insert into public.episodes (podcast_id, church_id, source_id, title, preached_at, audio_path, bytes, seconds, state) values (%L, %L, 'rec-y', 'Odd', now(), %L, 10, 10, 'draft')$$, :'podcast', :'bethel', :'bethel' || '/y.mp3'), 'published or waiting, nothing else');
select published_at as first_published from public.episodes where id = :'ep1' \gset
update public.episodes set audio_path = :'bethel' || '/podcast/rec-1.mp3', bytes = 19900000, title = 'Hope that holds (again)' where id = :'ep1';
select vvtest.ok((select guid = :'guid1' and published_at = :'first_published'::timestamptz and bytes = 19900000 from public.episodes where id = :'ep1'), 'sent again: the same episode in podcast apps, never twice');

select vvtest.as_('james');
select vvtest.ok(vvtest.rows('select 1 from public.podcasts') = 0 and vvtest.rows('select 1 from public.episodes') = 0, 'a team leader doesn''t see the podcast''s workings');
update public.episodes set state = 'published' where id = :'ep2';
select vvtest.refused(format($$insert into public.episodes (podcast_id, church_id, source_id, title, preached_at, audio_path, bytes, seconds) values (%L, %L, 'rec-3', 'Mine', now(), %L, 10, 10)$$, :'podcast', :'bethel', :'bethel' || '/podcast/rec-3.mp3'), 'nor sends one');
select vvtest.as_('nina');
update public.episodes set state = 'published' where id = :'ep2';
select vvtest.as_('daniel');
select vvtest.ok(vvtest.rows('select 1 from public.podcasts') = 0, 'another church sees none');
update public.episodes set state = 'published' where id = :'ep2';
delete from public.episodes where id = :'ep1';
select vvtest.refused(format($$insert into public.episodes (podcast_id, church_id, source_id, title, preached_at, audio_path, bytes, seconds) values (%L, %L, 'rec-4', 'Not ours', now(), %L, 10, 10)$$, :'podcast', :'grace', :'grace' || '/podcast/rec-4.mp3'), 'nor sends to Bethel''s podcast from Grace Chapel');
reset role;
select vvtest.ok((select state = 'waiting' from public.episodes where id = :'ep2') and exists (select 1 from public.episodes where id = :'ep1'), 'nobody but an admin approved or took one off');

-- ---- The feed, as podcast apps read it
select vvtest.as_(null);
select vvtest.refused('select * from public.podcasts', 'signed out: the tables can''t be read');
select public.podcast_feed(:'feed_code') as feed \gset
select vvtest.ok((:'feed'::jsonb ->> 'title') = 'Bethel Sermons' and (:'feed'::jsonb ->> 'ownerEmail') = 'office@bethel.example' and (:'feed'::jsonb ->> 'coverPath') like '%cover-1.jpg', 'the feed: the podcast, its email and its cover');
select vvtest.ok(jsonb_array_length(:'feed'::jsonb -> 'episodes') = 1 and (:'feed'::jsonb #>> '{episodes,0,guid}') = :'guid1' and (:'feed'::jsonb #>> '{episodes,0,bytes}')::bigint = 19900000, 'only published episodes, each with its own lasting id and size');
select vvtest.ok((:'feed'::jsonb ->> 'pageCode') is null or exists (select 1 from public.church_pages where church_id = :'bethel' and open), 'the church''s page only when it is open');
select vvtest.ok(public.podcast_feed(upper(:'feed_code')) is not null, 'the link works in capitals too');
select vvtest.ok(public.podcast_feed('nothing1nothing1') is null, 'a made-up link shows nothing');

-- ---- Approving
select vvtest.as_('joy');
update public.episodes set state = 'published' where id = :'ep2';
select vvtest.ok((select published_at is not null from public.episodes where id = :'ep2'), 'Pastor Joy approves it: published now');
select vvtest.as_(null);
select vvtest.ok(jsonb_array_length(public.podcast_feed(:'feed_code') -> 'episodes') = 2 and (public.podcast_feed(:'feed_code') #>> '{episodes,0,title}') = 'Faith for the next step', 'it is in the feed, newest first');
select vvtest.as_('joy');
update public.episodes set state = 'waiting' where id = :'ep2';
select vvtest.ok((select published_at is null from public.episodes where id = :'ep2'), 'taken back to waiting, it leaves the feed');
delete from public.episodes where id = :'ep2';
select vvtest.ok(vvtest.rows('select 1 from public.episodes') = 1, 'an admin takes one off');
