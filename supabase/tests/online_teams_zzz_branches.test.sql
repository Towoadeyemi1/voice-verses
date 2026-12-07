-- Voice Verses Online: branches (C3b, D62). Runs after the podcast tests, in Bethel: Pastor Joy
-- (super admin), James (leads Media, not an admin), Nina (a volunteer). Pastor Daniel is Grace
-- Chapel's super admin.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;

reset role;
select id as bethel from public.churches where name = 'Bethel' \gset
select id as grace from public.churches where name like 'Grace Chapel%' \gset
select id as podcast from public.podcasts where church_id = :'bethel' \gset

-- ---- Adding branches
select vvtest.as_('james');
select vvtest.refused(format($$insert into public.branches (church_id, name) values (%L, 'Mine')$$, :'bethel'), 'a team leader can''t add a branch');
select vvtest.as_('joy');
insert into public.branches (church_id, name, places) values (:'bethel', ' Main church ', '[{"kind": "ours", "publish": true}, {"kind": "computer"}]') returning id as main \gset
select vvtest.ok((select is_main and name = 'Main church' from public.branches where id = :'main'), 'Pastor Joy adds the first branch: it is the main church');
insert into public.branches (church_id, name, places) values (:'bethel', 'North campus', '[{"kind": "ours", "publish": false}]') returning id as north \gset
select vvtest.ok((select not is_main from public.branches where id = :'north'), 'the next is a branch, not the main church');
select vvtest.refused(format($$insert into public.branches (church_id, name) values (%L, 'north campus')$$, :'bethel'), 'each branch has its own name');
select vvtest.refused(format($$update public.branches set places = '[{"kind": "myspace"}]' where id = %L$$, :'north'), 'a place Voice Verses doesn''t know is refused', 'kind Voice Verses knows');
select vvtest.refused(format($$update public.branches set places = '[{"kind": "ours", "publish": "yes"}]' where id = %L$$, :'north'), 'published or not, nothing else', 'kind Voice Verses knows');
select vvtest.refused(format($$update public.branches set places = '[{"kind": "ours", "key": "secret"}]' where id = %L$$, :'north'), 'a place carries no keys or anything else', 'kind Voice Verses knows');
select vvtest.refused(format($$update public.branches set places = '[{"kind": "ours"}, {"kind": "ours"}]' where id = %L$$, :'north'), 'each place once', 'Each place once');
update public.branches set places = '[{"kind": "ours", "publish": false}, {"kind": "podbean", "name": "Youth Nights", "publish": true}]' where id = :'north';
select vvtest.ok((select places -> 1 ->> 'name' = 'Youth Nights' from public.branches where id = :'north'), 'the admin sets where a branch''s sermons go');

-- ---- The licence's limit, set only by the owner
select vvtest.refused(format($$update public.churches set branch_limit = 99 where id = %L$$, :'bethel'), 'an admin can''t raise the limit');
reset role;
update public.churches set branch_limit = 2 where id = :'bethel';
select vvtest.as_('joy');
select vvtest.ok((select branch_limit = 2 from public.churches where id = :'bethel'), 'the church sees its limit');
select vvtest.refused(format($$insert into public.branches (church_id, name) values (%L, 'Youth church')$$, :'bethel'), 'no more branches than the licence allows', 'allows 2 branches');
reset role;
update public.churches set branch_limit = null where id = :'bethel';
select vvtest.as_('joy');
insert into public.branches (church_id, name) values (:'bethel', 'Youth church') returning id as youth \gset
select vvtest.ok(:'youth' is not null, 'without a limit, as many as they need');

-- ---- The main church stays
select vvtest.refused(format($$update public.branches set is_main = false where id = %L$$, :'main'), 'which one is main can''t be changed directly');
select vvtest.refused(format($$delete from public.branches where id = %L$$, :'main'), 'the main church can''t go while branches remain', 'only go once');
delete from public.branches where id = :'youth';
select vvtest.ok(vvtest.rows('select 1 from public.branches') = 2, 'an admin removes a branch');

-- ---- Booths and episodes belong to a branch
select vvtest.refused(format($$insert into public.booths (church_id, name, branch_id) values (%L, 'Elsewhere', (select id from public.branches where church_id = %L limit 1))$$, :'grace', :'bethel'), 'a booth is only at its own church''s branch');
insert into public.booths (church_id, name, branch_id) values (:'bethel', 'North booth', :'north') returning id as booth \gset
insert into public.episodes (podcast_id, church_id, source_id, title, preached_at, audio_path, bytes, seconds, state, branch_id)
  values (:'podcast', :'bethel', 'rec-north', 'Faith for the next step', now(), :'bethel' || '/podcast/rec-north.mp3', 1000, 2160, 'waiting', :'north')
  returning id as ep \gset
select vvtest.ok((select branch_id = :'north' and state = 'waiting' from public.episodes where id = :'ep'), 'a branch''s sermon waits for the main church, marked with its branch');

-- ---- Who sees them
select vvtest.as_('nina');
select vvtest.ok(vvtest.rows('select 1 from public.branches') = 2, 'members see the church''s branches');
update public.branches set name = 'Mine' where id = :'north';
delete from public.branches where id = :'north';
reset role;
select vvtest.ok((select name = 'North campus' from public.branches where id = :'north'), '…and can''t change or remove them');
select vvtest.as_('daniel');
select vvtest.ok(vvtest.rows('select 1 from public.branches') = 0, 'another church sees none');
select vvtest.as_(null);
select vvtest.refused('select * from public.branches', 'signed out: nothing');

-- ---- A branch removed: its booth and episodes stay, without it
select vvtest.as_('joy');
delete from public.branches where id = :'north';
select vvtest.ok((select branch_id is null from public.booths where id = :'booth') and (select branch_id is null from public.episodes where id = :'ep'), 'removing a branch keeps its booth and its sermons');
delete from public.episodes where id = :'ep';
delete from public.booths where id = :'booth';
delete from public.branches where id = :'main';
select vvtest.ok(vvtest.rows('select 1 from public.branches') = 0, 'the main church goes once it is the only one');

-- ---- A church that goes takes all its branches with it
reset role;
insert into public.churches (name) values ('Closing church') returning id as closing \gset
insert into public.branches (church_id, name) values (:'closing', 'Main'), (:'closing', 'East');
delete from public.churches where id = :'closing';
select vvtest.ok(not exists (select 1 from public.branches where church_id = :'closing'), 'a church removed takes every branch with it, the main church too');
