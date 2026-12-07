/**
 * Checks the members' app without the database (D60, src/lib/online/memberWords.ts): which day
 * each devotional shows on, where in the sermon Pastor says a day's scripture, verses per chapter,
 * "8 of 11 checked", that only checked days are published, the words before Publish the week and
 * on the phone, and that the migration lets anyone with the link only read through the two page
 * functions. Who may read and write what is checked in the database (CHECK 26). CI CHECK 34:
 *   npx esbuild tools/checks/online-members-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/online-members-check.cjs && node /tmp/online-members-check.cjs
 */
import { readFileSync } from 'fs';
import type { DevotionalDay } from '@/ai/sermonWriter';
import { chapterAt, clipAt, clockOf, dayLabel, daysToPublish, minutes, nextLine, publishWords, quoteText, showsOn, versesPerChapter, weekChecked } from '@/lib/online/memberWords';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

// ---- Which day each devotional shows on: day 1 the Monday after, day 7 the Sunday
const sunday = new Date(2026, 11, 6, 11, 30); // Sunday 6 December 2026, mid-morning
check('a Sunday sermon’s day 1 is the next day (Monday)', showsOn(sunday, 1) === '2026-12-07', showsOn(sunday, 1));
check('day 7 is the Sunday after', showsOn(sunday, 7) === '2026-12-13', showsOn(sunday, 7));
check('a Friday sermon starts on the Monday after', showsOn(new Date(2026, 11, 4, 19), 1) === '2026-12-07');
check('a Monday sermon starts the next Monday, never the same day', showsOn(new Date(2026, 11, 7, 19), 1) === '2026-12-14');
check('across the year’s end', showsOn(new Date(2026, 11, 27), 7) === '2027-01-03', showsOn(new Date(2026, 11, 27), 7));
check('the day’s label', dayLabel({ day: 2, showsOn: '2026-12-08' }, 7) === 'Tuesday · Day 2 of 7', dayLabel({ day: 2, showsOn: '2026-12-08' }, 7));

// ---- Where Pastor says it: the first time the scripture went up between the handles
const marks = [
  { at: 100, kind: 'verse' as const, title: 'John 3:1' },
  { at: 700, kind: 'verse' as const, title: 'John 3:16' },
  { at: 900, kind: 'verse' as const, title: 'John 3:16' },
  { at: 1300, kind: 'verse' as const, title: 'Romans 8:28–30' },
  { at: 1500, kind: 'song' as const, title: 'Psalm 23' },
  { at: 4000, kind: 'verse' as const, title: 'Psalm 23:1' },
];
const trim = { from: 300, to: 3000 };
check('the first time between the handles, from the sermon’s start', clipAt('John 3:16', marks, trim) === 400, String(clipAt('John 3:16', marks, trim)));
check('"John 3:1" is not "John 3:16"', clipAt('John 3:1', marks, trim) === null, String(clipAt('John 3:1', marks, trim)));
check('a range shown counts for its first verse', clipAt('Romans 8:28', marks, trim) === 1000, String(clipAt('Romans 8:28', marks, trim)));
check('"Romans 8:2" is not "Romans 8:28"', clipAt('Romans 8:2', marks, trim) === null);
check('a song’s title is never a verse', clipAt('Psalm 23', marks, trim) === null);
check('after the end handle doesn’t count', clipAt('Psalm 23:1', marks, trim) === null);
check('no reference, no moment', clipAt(undefined, marks, trim) === null);

const chapters = versesPerChapter(
  [
    { at: 0, title: 'Born again' },
    { at: 600, title: 'For God so loved' },
    { at: 1800, title: 'Going home' },
  ],
  marks,
  trim,
);
check('verses counted in each chapter, from the sermon’s start', chapters.map((c) => c.verses ?? 0).join(',') === '1,2,0', chapters.map((c) => c.verses ?? 0).join(','));
check('the chapter playing', chapterAt(chapters, 650) === 1 && chapterAt(chapters, 0) === 0 && chapterAt(chapters, 5000) === 2);
check('times in words', clockOf(370) === '6:10' && clockOf(3725) === '1:02:05' && minutes(2460) === '41 min' && minutes(3900) === '1 hr 5 min');

// ---- The booth's week: only checked days go out
const day = (n: number, more: Partial<DevotionalDay> = {}): DevotionalDay => ({
  day: n,
  title: `Day ${n}`,
  reference: 'John 3:16',
  verse: 'For God so loved the world, ',
  thought: 'A thought.',
  today: 'One thing.',
  checked: true,
  ...more,
});
const days = [day(1), day(2, { checked: false }), day(3, { reference: 'Romans 8:28' }), day(4, { thought: '  ' }), day(9)];
check('"N of M checked" counts the sermon too', weekChecked(true, days).words === '5 of 6 checked' && weekChecked(false, days.slice(0, 2)).words === '1 of 3 checked', weekChecked(true, days).words);
const out = daysToPublish(days, sunday, marks, trim);
check('only checked days with a title and a thought, days 1 to 7', out.map((d) => d.day).join(',') === '1,3', out.map((d) => d.day).join(','));
check('each on its own morning', out[1].shows_on === '2026-12-09', out[1].shows_on);
check('each with where Pastor says it', out[0].clip_at === 400 && out[1].clip_at === 1000);
check('the verse’s marks taken out and spaces tidied', out[0].verse === 'For God so loved the world,');

check(
  'the words before Publish the week',
  publishWords(5, 7, '06:00', true) === 'Members get the sermon now, and each checked day at 6:00 on its morning. 2 days aren’t checked, so they stay here.',
  publishWords(5, 7, '06:00', true),
);
check('a closed page is said', publishWords(7, 7, '06:00', false).endsWith('Your church’s page is closed: open it in Voice Verses Online → Members.'));
check('one day not checked', publishWords(6, 7, '07:30', true).includes('at 7:30') && publishWords(6, 7, '07:30', true).includes('1 day isn’t checked, so it stays here.'));

// ---- On the phone
const today = new Date(2026, 11, 8, 20);
check('tomorrow’s comes at', nextLine('2026-12-09', '06:00', today) === 'Tomorrow’s comes at 6:00', String(nextLine('2026-12-09', '06:00', today)));
check('today’s, before its morning', nextLine('2026-12-08', '06:00', today) === 'Today’s comes at 6:00');
check('a later day by name', nextLine('2026-12-11', '06:00', today) === 'Friday’s comes at 6:00');
check('nothing when the week is done', nextLine(null, '06:00', today) === null);
check(
  'a shared quote says where it came from',
  quoteText(' Grace finds you ', { title: 'Born again', preacher: 'Pastor Joy' }, 'Grace Chapel') === '“Grace finds you” Pastor Joy, Born again · Grace Chapel',
);

// ---- The migration: the link reads through the two page functions only
const sql = readFileSync('supabase/migrations/20261213000000_online_members.sql', 'utf8');
check('the tables are closed to anyone signed out', /revoke all on public\.church_pages, public\.sermons, public\.devotionals from anon, authenticated;/.test(sql));
check(
  'the page functions are taken from anon before being given back',
  /revoke execute on function public\.new_page_code\(uuid\), public\.members_page\(text\), public\.members_sermon\(text, uuid\) from public, anon;/.test(sql),
);
check(
  'only the two page functions are given to anon',
  (sql.match(/to anon/g) ?? []).length === 1 && /grant execute on function public\.members_page\(text\), public\.members_sermon\(text, uuid\) to anon, authenticated;/.test(sql),
);
check('a day never shows before its morning', /private\.day_shown/.test(sql) && /time_zone/.test(sql));
check('the sound only in the church’s own folder', /audio_path[^\n]*church_id/.test(sql) || /starts_with\(audio_path/.test(sql) || /audio_path like/.test(sql));

console.log(failed ? `\n${failed} failed` : '\nAll the members’ app checks pass');
process.exit(failed ? 1 : 0);
