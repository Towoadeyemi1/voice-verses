/**
 * Checks sermons (1.19.30, D44) in Node: what a sermon sends to the booth (its points, scriptures
 * and pictures, the words to say going with the item before them), how they become the sermon part of
 * a service (in the part they were in before, else the sermon part, else a new part "The Word"),
 * sent again replacing only what the sermon put there, a sermon package checked, and the pulpit's
 * parts. The connection and the screens are in tools/e2e/sermon.cjs. CI CHECK 17:
 *   npx esbuild tools/checks/sermon-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/sermon-check.cjs && node /tmp/sermon-check.cjs
 */
const store = new Map<string, string>();
(globalThis as unknown as Record<string, unknown>).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
(globalThis as unknown as Record<string, unknown>).window = globalThis;
import { itemsOf, packageOf, parseSermonPackage, putSermon, slideId, SERMON_APP } from '@/lib/sermons/toService';
import { partsOf, summary, type Sermon } from '@/lib/sermons/sermon';
import { needsSending, sentWords, sigOf } from '@/lib/sermons/send';
import type { ScriptureSlide, ServiceSection } from '@/types/service';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const sermon: Sermon = {
  id: 's1',
  title: '  Hope that holds ',
  date: '2026-12-06',
  services: [{ id: 'svc9', name: 'Sunday Celebration', time: '09:00' }],
  blocks: [
    { id: 'w0', kind: 'words', text: 'Good morning, church.' },
    { id: 'p1', kind: 'point', text: 'Hope holds us' },
    { id: 'w1', kind: 'words', text: 'An anchor does not stop the wind.' },
    { id: 'r1', kind: 'scripture', reference: 'Hebrews 6:19' },
    { id: 'w2', kind: 'words', text: 'It holds the boat.' },
    { id: 'w3', kind: 'words', text: '   ' },
    { id: 'p2', kind: 'point', text: '' },
    { id: 'r2', kind: 'scripture', reference: 'Romans 5:3-5' },
    { id: 'i1', kind: 'picture', name: 'Anchor', dataUrl: PNG },
    { id: 'i2', kind: 'picture', name: 'Not chosen', dataUrl: '' },
  ],
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
};

// What a sermon sends
const pkg = packageOf(sermon);
check('the title is trimmed, the services by id', pkg.title === 'Hope that holds' && pkg.services.join() === 'svc9');
check('points, scriptures and pictures, in order; empty ones left out', pkg.items.map((i) => i.id).join() === 'p1,r1,r2,i1', pkg.items.map((i) => i.id).join());
check('words before anything go with the first item', pkg.items[0].notes?.startsWith('Good morning, church.') === true, pkg.items[0].notes);
check('words go with the item before them', pkg.items[0].notes === 'Good morning, church.\n\nAn anchor does not stop the wind.', pkg.items[0].notes);
check('…several, kept apart', pkg.items[1].notes === 'It holds the boat.', pkg.items[1].notes);
check('…and blank words are left out', !pkg.items.some((i) => i.notes?.includes('   ')));
check('it reads as a sermon package', parseSermonPackage(JSON.parse(JSON.stringify(pkg))).items.length === 4);

// Whether the booth has it
check('a sermon never sent needs sending', needsSending(sermon));
const sent = { ...sermon, sentSig: sigOf(sermon), sentAt: new Date().toISOString() };
check('…sent, it doesn’t', !needsSending(sent) && sentWords(sent, true).startsWith('✓ Sent to the booth just now'));
check('…changed after, it does again', needsSending({ ...sent, blocks: [...sent.blocks, { id: 'p9', kind: 'point', text: 'Hope fills us' }] }));
check('…but not when only its date of saving changes', !needsSending({ ...sent, updatedAt: '2027-01-01T00:00:00Z' }));
check('without a service it isn’t sent, and says so', !needsSending({ ...sermon, services: [] }) && sentWords({ ...sermon, services: [] }, true) === 'Choose its service to send it to the booth');
check('not connected: it goes when connected', sentWords(sermon, false) === 'Goes to the booth when it is connected');
check('what it holds, in words', summary(sermon) === '2 scriptures · 2 points · 2 pictures', summary(sermon));

// Into a service
const verses: Record<string, number> = { 'Hebrews 6:19': 1, 'Romans 5:3-5': 3 };
const scriptureSlides = async (reference: string, newId: () => string) =>
  Array.from({ length: verses[reference] ?? 0 }, (_, n) => ({ id: newId(), type: 'scripture', title: reference, verse: { book: 'Romans', chapter: 5, verse: 3 + n, text: 'And not only so' } }) as ScriptureSlide);
const run = async () => {
  const { items, missing } = await itemsOf(pkg, scriptureSlides);
  check('each item becomes a service item, from the sermon', items.length === 4 && items.every((i) => i.origin?.app === SERMON_APP && i.origin.id.startsWith('s1:')));
  check('a point is a slide of its words', items[0].slides[0].type === 'announcement' && (items[0].slides[0] as { content?: string }).content === 'Hope holds us');
  check('…with the words to say for the stage monitor', items[0].presenterNotes?.includes('An anchor does not stop the wind.') === true);
  check('a scripture is its verses, a slide each', items[2].slides.length === 3 && items[2].slides.every((s) => s.type === 'scripture'));
  check('a picture is a picture slide', items[3].slides[0].type === 'image');
  check('slide ids are known to the pulpit', items[0].slides[0].id === slideId('s1', 'p1') && items[2].slides[2].id === slideId('s1', 'r2', 2), items[2].slides.map((s) => s.id).join());
  const { items: none, missing: lost } = await itemsOf({ ...pkg, items: [{ id: 'x', kind: 'scripture', reference: 'Hezekiah 4:1' }] }, scriptureSlides);
  check('a reference the Bible doesn’t know is left out, and named', none.length === 0 && lost.join() === 'Hezekiah 4:1' && missing.length === 0);

  const service: ServiceSection[] = [
    { id: 'a', name: 'Welcome', subsections: [{ id: 'a1', name: 'Announcements', slides: [] }] },
    { id: 'b', name: 'Praise and worship', subsections: [{ id: 'b1', name: 'Song', slides: [] }] },
    { id: 'c', name: 'The Message', subsections: [{ id: 'c1', name: 'Offering', slides: [] }] },
    { id: 'd', name: 'Closing', subsections: [] },
  ];
  const once = putSermon(service, 's1', items);
  check('it goes at the end of the sermon part', once[2].subsections.map((s) => s.id).join() === `c1,${items.map((i) => i.id).join()}`, once[2].subsections.map((s) => s.id).join());
  check('…and nothing else changes', once[0].subsections.length === 1 && once[1].subsections.length === 1 && once[3].subsections.length === 0);
  // The booth moved it to Closing, before what is there; then the sermon changed and was sent again
  const moved = once.map((sec) => ({ ...sec, subsections: sec.name === 'The Message' ? sec.subsections.filter((s) => s.origin?.app !== SERMON_APP) : sec.name === 'Closing' ? [...items.slice(0, 2), { id: 'd1', name: 'Benediction', slides: [] }] : sec.subsections }));
  const again = putSermon(moved, 's1', items.slice(0, 3));
  check('sent again, it goes where it is now', again[3].subsections.map((s) => s.id).join() === `${items.slice(0, 3).map((i) => i.id).join()},d1`, again[3].subsections.map((s) => s.id).join());
  check('…replacing what it put there (a picture taken out is gone)', !again.some((sec) => sec.subsections.some((s) => s.id === items[3].id)));
  check('…and leaving the booth’s own items', again[2].subsections.map((s) => s.id).join() === 'c1' && again[3].subsections.some((s) => s.id === 'd1'));
  const other = putSermon(again, 's2', items.slice(0, 1).map((i) => ({ ...i, id: 'other', origin: { ...i.origin!, id: 's2:p1' } })));
  check('another sermon doesn’t touch this one', other.flatMap((sec) => sec.subsections).filter((s) => s.origin?.id.startsWith('s1:')).length === 3);
  const noPart = putSermon([{ id: 'a', name: 'Welcome', subsections: [] }], 's1', items);
  check('a service without a sermon part gets "The Word"', noPart.length === 2 && noPart[1].name === 'The Word' && noPart[1].subsections.length === 4);

  // A package checked
  const refuses = (input: unknown) => {
    try {
      parseSermonPackage(input);
      return false;
    } catch (e) {
      return /isn’t a sermon/.test((e as Error).message);
    }
  };
  check('a picture that isn’t a picture is refused', refuses({ ...pkg, items: [{ id: 'x', kind: 'picture', name: 'x', dataUrl: 'javascript:alert(1)' }] }));
  check('more than 10 services is refused', refuses({ ...pkg, services: Array.from({ length: 11 }, (_, i) => `s${i}`) }));
  check('an unknown kind is refused', refuses({ ...pkg, items: [{ id: 'x', kind: 'video', reference: 'x' }] }));
  check('no id is refused', refuses({ ...pkg, id: '' }));

  // In the pulpit, a part per point
  const parts = partsOf(sermon);
  check('the pulpit: the opening, then a part per point', parts.map((p) => p.title).join('|') === 'Opening|Hope holds us|A point', parts.map((p) => p.title).join('|'));
  check('…each with what follows its point', parts[1].blocks.map((b) => b.id).join() === 'p1,w1,r1,w2,w3' && parts[2].blocks[0].id === 'p2');
  check('a sermon that starts with a point has no opening', partsOf({ ...sermon, blocks: sermon.blocks.slice(1) })[0].title === 'Hope holds us');

  console.log(failed ? `\n❌ ${failed} sermon check${failed === 1 ? '' : 's'} failed` : '\n✅ Sermon checks passed');
  process.exit(failed ? 1 : 0);
};
void run();
