/**
 * Checks the Planning Center connector (1.19.27, D42) in Node: a plan becomes a service (parts,
 * songs with words in their order and credits, readings, notes, times, pictures waiting to download),
 * a later version of the plan merges in (what changed there comes in, what was changed here stays),
 * and changes wait from an hour before the service. The connection, the checks and the screens are
 * in tools/e2e/planning-center.cjs. CI CHECK 16:
 *   npx esbuild tools/checks/planning-center.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/pco-check.cjs && node /tmp/pco-check.cjs
 */
const store = new Map<string, string>();
(globalThis as unknown as Record<string, unknown>).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
(globalThis as unknown as Record<string, unknown>).window = globalThis;
import { arrangementFor, convertPlan, localSig, plainText, summaryOf, type ConvertHelp, type Doc } from '@/lib/planningCenter/convert';
import { changesWait, mergeSections } from '@/lib/planningCenter/merge';
import { likeness, songChoices } from '@/lib/planningCenter/songChoices';
import type { MediaItem } from '@/types/service';
import type { LyricsSlide, ScriptureSlide, ServiceSection } from '@/types/service';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { planItems } = require('./fixtures/planning-center-plan.cjs');

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

const help: ConvertHelp = {
  scriptureSlides: async (ref) => [{ id: 'x', type: 'scripture', title: ref, verse: { book: 'John', chapter: 3, verse: 16, text: 'For God so loved the world' } } as ScriptureSlide],
  librarySong: (title) => (title === 'Morning Has Broken' && store.get('library-has-words') ? { title, lyrics: 'Verse 1\nMorning has broken like the first morning' } : null),
  licence: '123456',
};
const names = (sections: ServiceSection[]) => sections.map((s) => `${s.name}: ${s.subsections.map((x) => x.name).join(', ')}`).join(' | ');

(async () => {
  // ---- A plan as a service
  const first = await convertPlan(planItems() as Doc, help);
  const parts = first.sections;
  check('headers are the parts, before and after the service on their own', names(parts) === 'Before the service: Countdown | Worship: Holy, Holy, Holy, Be Thou My Vision, Morning Has Broken | The Word: Scripture Reading: John 3:16-18, Hope that holds | Notices: Announcements | After the service: Dismissal', names(parts));
  const holy = parts[1].subsections[0];
  const holySlides = holy.slides as LyricsSlide[];
  check('a song: its words in the arrangement’s order ("Chorus 1" is the lyrics’ CHORUS)', holySlides.map((s) => s.sectionLabel).join(',') === 'VERSE 1,CHORUS,VERSE 2,CHORUS', holySlides.map((s) => s.sectionLabel).join(','));
  check('…with its credits and the church’s licence on the first slide', /Holy, Holy, Holy · Reginald Heber, John B\. Dykes · © Public Domain · CCLI Song # 1156 · CCLI Licence # 123456/.test(holySlides[0].credits ?? ''), holySlides[0].credits);
  check('…and its time', holy.countdown?.durationMinutes === 5);
  check('a song with no sequence: its sections in order', (parts[1].subsections[1].slides as LyricsSlide[]).map((s) => s.sectionLabel).join(',') === 'Verse 1,Verse 2');
  check('a song with no words: no slides, and it needs a look', parts[1].subsections[2].slides.length === 0 && first.attention.some((a) => a.song === 'Morning Has Broken'), JSON.stringify(first.attention));
  check('songs with words are offered to the song library', first.songs.map((s) => s.title).join(',') === 'Holy, Holy, Holy,Be Thou My Vision');
  const reading = parts[2].subsections[0];
  check('a reading written in an item becomes scripture slides', reading.slides.length === 1 && reading.slides[0].type === 'scripture' && (reading.slides[0] as ScriptureSlide).title === 'John 3:16-18', JSON.stringify(reading.slides.map((s) => s.title)));
  check('…its description goes on the stage monitor', reading.presenterNotes === 'Read by the youth.', reading.presenterNotes);
  const sermon = parts[2].subsections[1];
  check('a chapter alone in a description is a mention, not a reading', sermon.slides.length === 0);
  check('item notes go on the stage monitor with their category', /Preacher: Three points: hope, help, home\./.test(sermon.presenterNotes ?? ''), sermon.presenterNotes);
  check('…and its length is its time (35 minutes)', sermon.countdown?.durationMinutes === 35);
  const notices = parts[3].subsections[0];
  check('pictures and a video wait to download', notices.slides.map((s) => (s.type === 'image' ? s.imageUrl : s.type === 'video' ? s.mediaId : s.type)).join(',') === 'pco-file:m1/f1,pco-file:m1/f2,pco-file:m1/f3');
  check('what came, in words', summaryOf(first.counts) === '8 items, 3 songs, 1 reading, 3 pictures and videos', summaryOf(first.counts));
  check('every item knows where it came from', parts.every((s) => s.subsections.every((x) => x.origin?.app === 'Planning Center' && x.origin.made === localSig(x))));
  check('sequence names matched without minding case or a "1"', arrangementFor(['verse 1', 'Chorus 1', 'Bridge'], 'Verse 1\na\n\nChorus\nb').join(',') === 'Verse 1,Chorus');
  check('HTML in descriptions as plain lines', plainText('<p>One</p><p>Two &amp; three<br>four</p>') === 'One\nTwo & three\nfour');

  // ---- The same plan again: nothing changed
  const again = await convertPlan(planItems() as Doc, help);
  const same = mergeSections(parts, again.sections);
  check('the same plan again: no changes, and what is here is kept as it is', same.changes.length === 0 && same.sections[1].subsections[0] === parts[1].subsections[0], JSON.stringify(same.changes));

  // ---- Changed in Planning Center: a song added, the sermon longer
  const later = await convertPlan(planItems({ changed: true }) as Doc, help);
  const m1 = mergeSections(parts, later.sections);
  check('a song added there comes in, after the one it follows', m1.changes.some((c) => c.kind === 'added' && c.text === '“It Is Well with My Soul”, after “Be Thou My Vision”'), JSON.stringify(m1.changes));
  check('a longer sermon: its time changes', m1.changes.some((c) => c.kind === 'changed' && c.text === 'Hope that holds: 35 → 40 minutes'), JSON.stringify(m1.changes));
  check('…and the changed item keeps its place here (same id)', m1.sections[2].subsections[1].id === sermon.id && m1.sections[2].subsections[1].countdown?.durationMinutes === 40);
  check('nothing else is listed', m1.changes.length === 2, JSON.stringify(m1.changes));

  // ---- Something added here stays where it was put
  const mine: ServiceSection[] = parts.map((s) => ({ ...s, subsections: [...s.subsections] }));
  mine[1].subsections.splice(1, 0, { id: 'welcome-here', name: 'Welcome slide', slides: [{ id: 'w', type: 'announcement', title: 'Welcome', content: 'Welcome' }] });
  const m2 = mergeSections(mine, later.sections);
  check('an item added here stays after the item it followed', m2.sections[1].subsections.map((s) => s.name).join(', ') === 'Holy, Holy, Holy, Welcome slide, Be Thou My Vision, It Is Well with My Soul, Morning Has Broken', m2.sections[1].subsections.map((s) => s.name).join(', '));
  check('…and is listed as kept when something else changed', m2.changes.some((c) => c.kind === 'kept' && /Welcome slide/.test(c.text)));
  mine.push({ id: 'part-here', name: 'Baptisms', subsections: [{ id: 'b', name: 'Baptisms', slides: [] }] });
  const m3 = mergeSections(mine, later.sections);
  check('a part added here stays after the part it followed', m3.sections.map((s) => s.name).join(', ') === 'Before the service, Worship, The Word, Notices, After the service, Baptisms', m3.sections.map((s) => s.name).join(', '));

  // ---- Changed here: stays; changed in both: yours kept, theirs offered
  const edited: ServiceSection[] = parts.map((s) => ({ ...s, subsections: s.subsections.map((x) => ({ ...x })) }));
  edited[2].subsections[1].presenterNotes = 'My own notes for the preacher';
  const m4 = mergeSections(edited, later.sections);
  check('an item changed here and in Planning Center: yours is kept', m4.sections[2].subsections[1].presenterNotes === 'My own notes for the preacher' && m4.changes.some((c) => c.kind === 'yours' && c.itemId === '107'), JSON.stringify(m4.changes));
  const m5 = mergeSections(edited, later.sections, { useTheirs: new Set(['107']) });
  check('…or theirs, when chosen', m5.sections[2].subsections[1].countdown?.durationMinutes === 40 && !/My own/.test(m5.sections[2].subsections[1].presenterNotes ?? ''));
  const m6 = mergeSections(m4.sections, later.sections);
  check('…and isn’t offered again until Planning Center changes it again', !m6.changes.some((c) => c.kind === 'yours'), JSON.stringify(m6.changes));
  const m6b = mergeSections(m4.sections, later.sections, { useTheirs: new Set(['107']) });
  check('…but Use Planning Center’s still works after yours was kept', m6b.sections[2].subsections[1].countdown?.durationMinutes === 40 && !/My own/.test(m6b.sections[2].subsections[1].presenterNotes ?? ''), JSON.stringify(m6b.changes));
  const editedOnlyHere: ServiceSection[] = parts.map((s) => ({ ...s, subsections: s.subsections.map((x) => ({ ...x })) }));
  editedOnlyHere[1].subsections[0].name = 'Holy, Holy, Holy (two verses)';
  const m7 = mergeSections(editedOnlyHere, again.sections);
  check('an item changed only here stays, with nothing to say', m7.changes.length === 0 && m7.sections[1].subsections[0].name === 'Holy, Holy, Holy (two verses)');

  // ---- Removed in Planning Center
  const fewer = await convertPlan(planItems({ withPictures: false }) as Doc, help);
  const m8 = mergeSections(parts, fewer.sections);
  check('an item removed there goes', m8.changes.some((c) => c.kind === 'removed' && c.text === '“Announcements”') && !m8.sections.some((s) => s.name === 'Notices'), names(m8.sections));

  // ---- Words added in the library: the song gets them on the next check
  store.set('library-has-words', '1');
  const withWords = await convertPlan(planItems() as Doc, help);
  const m9 = mergeSections(parts, withWords.sections);
  check('a song whose words were added in the library: they come in', m9.changes.some((c) => c.text === 'Morning Has Broken: its words came in') && m9.sections[1].subsections[2].slides.length > 0, JSON.stringify(m9.changes));

  // ---- Songs that may be it (1.19.28): offered when Planning Center has no words
  store.delete('library-has-words');
  const library = [
    { id: 'lib1', type: 'song', name: 'Morning Has Broken (Choir)', lyrics: 'Verse 1\nWords written for this test\n\nVerse 2\nMore test words', createdAt: new Date() },
    { id: 'ss1', type: 'song', name: 'Morning Has Broken', category: 'SongSelect', author: 'Eleanor Farjeon', ccliNumber: '99999', lyrics: 'Verse 1\nTest words from a SongSelect file', createdAt: new Date() },
    { id: 'lib2', type: 'song', name: 'Amazing Grace', lyrics: 'Verse 1\nAmazing grace how sweet the sound', createdAt: new Date() },
    { id: 'lib3', type: 'song', name: 'Morning Has Broken (no words yet)', lyrics: '', createdAt: new Date() },
  ] as MediaItem[];
  const offered = songChoices('Morning Has Broken!', undefined, library);
  check('songs that may be it: nearly the same title, SongSelect first, only songs with words', offered.map((c) => `${c.id}:${c.source}`).join(',') === 'ss1:songselect,lib1:library', JSON.stringify(offered));
  check('…each with its writers, CCLI number, sections and first line', offered[0].about === 'Eleanor Farjeon · CCLI Song # 99999 · 1 section' && offered[0].firstLine === 'Test words from a SongSelect file', JSON.stringify(offered[0]));
  check('…not a different song', !offered.some((c) => c.id === 'lib2') && likeness('Morning Has Broken', undefined, { name: 'Morning Star' }) < 0.6);
  check('…the same writers count too', likeness('Hymn of the Morning', 'Eleanor Farjeon', { name: 'Morning Hymn', author: 'Eleanor Farjeon' }) >= 0.6);
  const withChoices = await convertPlan(planItems() as Doc, { ...help, choicesFor: (t, a) => songChoices(t, a, library) });
  const morning = withChoices.attention.find((a) => a.song === 'Morning Has Broken');
  check('a song with no words lists the songs that may be it', morning?.choices?.map((c) => c.id).join(',') === 'ss1,lib1' && morning.songId === 's3', JSON.stringify(morning ?? withChoices.attention));
  const noWordsItem = withChoices.sections[1].subsections[2];
  check('…and keeps what is needed to put words in later, offline', noWordsItem.origin?.song?.id === 's3' && noWordsItem.origin.song.title === 'Morning Has Broken' && !!noWordsItem.origin.song.base);
  const chosenHelp: ConvertHelp = { ...help, librarySong: (t, c, id) => (id === 's3' ? { title: 'Morning Has Broken', lyrics: library[1].lyrics!, author: 'Eleanor Farjeon', ccliNumber: '99999', chosen: true, source: 'songselect' } : null) };
  const chosen = await convertPlan(planItems() as Doc, chosenHelp);
  const chosenItem = chosen.sections[1].subsections[2];
  check('words chosen for it: its slides, with its credits', chosenItem.slides.length === 1 && /Eleanor Farjeon/.test((chosenItem.slides[0] as LyricsSlide).credits ?? ''), JSON.stringify(chosenItem.slides.map((s) => (s as LyricsSlide).credits)));
  check('…and said so, not as a problem', chosen.attention.some((a) => a.chosen?.source === 'songselect' && a.songId === 's3') && !chosen.attention.some((a) => a.song === 'Morning Has Broken' && !a.chosen));
  const chosenAgain = await convertPlan(planItems() as Doc, chosenHelp);
  check('…the same next time (nothing to report)', mergeSections(chosen.sections, chosenAgain.sections).changes.length === 0, JSON.stringify(mergeSections(chosen.sections, chosenAgain.sections).changes));

  // ---- When changes wait
  const start = new Date(2026, 11, 6, 9, 0);
  check('2 hours before the service: changes come in by themselves', !changesWait(start, new Date(2026, 11, 6, 7, 0)));
  check('45 minutes before: they wait for the operator', changesWait(start, new Date(2026, 11, 6, 8, 15)));
  check('during the service and later that day: they wait', changesWait(start, new Date(2026, 11, 6, 10, 30)) && changesWait(start, new Date(2026, 11, 6, 22, 0)));
  check('the day before: by themselves', !changesWait(start, new Date(2026, 11, 5, 20, 0)));

  console.log(failed ? `\n${failed} Planning Center check(s) failed` : '\nAll Planning Center checks passed');
  process.exit(failed ? 1 : 0);
})();
