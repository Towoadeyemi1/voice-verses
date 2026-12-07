import { online, siteLink, inWords } from './client';
import type { FullSermon, MembersPage, PageChapter } from './memberWords';

/**
 * The members' app (D60): the church's page, the sermons the booth publishes, and the week's
 * devotional. Admins look after the page and publish (the booth signs in as one); anyone with the
 * page's link reads it through members_page() and members_sermon(), without signing in.
 */

export const BUCKET = 'sermons';

const need = () => {
  const c = online();
  if (!c) throw new Error('Voice Verses Online isn’t open yet.');
  return c;
};
const ok = <T>(r: { data: T; error: unknown }): T => {
  if (r.error) throw new Error(inWords(r.error));
  return r.data;
};

export interface ChurchPage {
  code: string;
  open: boolean;
  /** "06:00" */
  morning: string;
}

/** The church's page, made the first time an admin looks */
export async function churchPage(churchId: string): Promise<ChurchPage> {
  const c = need();
  const read = async () => ok(await c.from('church_pages').select('code, open, morning').eq('church_id', churchId).maybeSingle()) as { code: string; open: boolean; morning: string } | null;
  let row = await read();
  if (!row) {
    const made = await c.from('church_pages').insert({ church_id: churchId });
    if (made.error && !/duplicate/i.test(String(made.error.message))) throw new Error(inWords(made.error));
    row = await read();
  }
  if (!row) throw new Error('Only an admin can look after the church’s page.');
  return { code: row.code, open: row.open, morning: String(row.morning).slice(0, 5) };
}

export async function setPage(churchId: string, change: Partial<Pick<ChurchPage, 'open' | 'morning'>>) {
  ok(await need().from('church_pages').update(change).eq('church_id', churchId));
}

/** A new link; the old one stops working at once */
export const newPageLink = async (churchId: string) => String(ok(await need().rpc('new_page_code', { church: churchId })));

/** The page's address, for the link and the QR code */
export const pageLink = (code: string) => siteLink(`/c/${code}`);

export interface Published {
  id: string;
  sourceId: string;
  title: string;
  preachedAt: string;
  publishedAt: string;
  audioPath: string | null;
  days: number;
}

/** What the church has published, newest first */
export async function publishedSermons(churchId: string): Promise<Published[]> {
  const rows = ok(
    await need()
      .from('sermons')
      .select('id, source_id, title, preached_at, published_at, audio_path, devotionals(day)')
      .eq('church_id', churchId)
      .order('preached_at', { ascending: false })
      .limit(100),
  ) as { id: string; source_id: string; title: string; preached_at: string; published_at: string; audio_path: string | null; devotionals: { day: number }[] }[];
  return rows.map((r) => ({ id: r.id, sourceId: r.source_id, title: r.title, preachedAt: r.preached_at, publishedAt: r.published_at, audioPath: r.audio_path, days: r.devotionals?.length ?? 0 }));
}

/** Takes a sermon (and its week) off the church's page */
export async function removeSermon(s: Pick<Published, 'id' | 'audioPath'>) {
  const c = need();
  ok(await c.from('sermons').delete().eq('id', s.id));
  if (s.audioPath)
    await c.storage
      .from(BUCKET)
      .remove([s.audioPath])
      .catch(() => undefined);
}

export interface WeekToPublish {
  churchId: string;
  /** The booth's recording: publishing it again replaces it */
  sourceId: string;
  title: string;
  preacher: string;
  preachedAt: string;
  seconds: number;
  description: string;
  chapters: PageChapter[];
  notes: FullSermon['notes'];
  transcript: { at: number; text: string }[];
  /** The sermon's sound as an MP3 */
  mp3: Uint8Array | null;
  days: { day: number; shows_on: string; title: string; reference: string | null; verse: string | null; thought: string; today: string | null; clip_at: number | null }[];
  bible?: string;
}

/**
 * Publish the week: the sermon's sound to Storage, the sermon, and its checked days (replacing what
 * was published from this recording before). Returns the sermon's id.
 */
export async function publishWeek(w: WeekToPublish, onStep?: (step: 'sound' | 'sermon' | 'days') => void): Promise<string> {
  const c = need();
  let audioPath: string | null = null;
  if (w.mp3) {
    onStep?.('sound');
    audioPath = `${w.churchId}/${w.sourceId.replace(/[^\w-]/g, '-').slice(0, 80)}.mp3`;
    const up = await c.storage.from(BUCKET).upload(audioPath, new Blob([w.mp3], { type: 'audio/mpeg' }), { upsert: true, contentType: 'audio/mpeg', cacheControl: '3600' });
    if (up.error) {
      const m = up.error.message;
      if (/row-level|policy|unauthor/i.test(m)) throw new Error('Only an admin can publish sermons.');
      if (/size|too large|413|payload/i.test(m))
        throw new Error(
          'The sermon’s sound is bigger than your Supabase project lets one file be (50 MB on the free plan, about 1 hour 40 minutes). Raise the limit in Supabase under Storage, Settings, or trim the sermon shorter.',
        );
      throw new Error(`The sermon’s sound couldn’t be put up: ${m}`);
    }
  }
  onStep?.('sermon');
  const fields = {
    title: w.title.trim().slice(0, 200) || 'Sermon',
    preacher: w.preacher.trim().slice(0, 120) || null,
    preached_at: w.preachedAt,
    seconds: Math.max(1, Math.round(w.seconds)),
    description: w.description.trim().slice(0, 4000) || null,
    chapters: w.chapters.slice(0, 100),
    notes: w.notes,
    transcript: w.transcript.map((l) => ({ at: Math.round(l.at * 10) / 10, text: l.text })),
    ...(audioPath ? { audio_path: audioPath } : {}),
  };
  const existing = ok(await c.from('sermons').select('id').eq('church_id', w.churchId).eq('source_id', w.sourceId).maybeSingle()) as { id: string } | null;
  let id: string;
  if (existing) {
    ok(await c.from('sermons').update(fields).eq('id', existing.id));
    id = existing.id;
  } else {
    const made = ok(
      await c
        .from('sermons')
        .insert({ church_id: w.churchId, source_id: w.sourceId, ...fields })
        .select('id')
        .single(),
    ) as { id: string };
    id = made.id;
  }
  onStep?.('days');
  ok(await c.from('devotionals').delete().eq('sermon_id', id));
  if (w.days.length) ok(await c.from('devotionals').insert(w.days.map((d) => ({ ...d, sermon_id: id, church_id: w.churchId, bible: w.bible || null }))));
  return id;
}

// ---- The members' side (no sign-in)

export async function loadPage(code: string): Promise<MembersPage | null> {
  return ok(await need().rpc('members_page', { code })) as MembersPage | null;
}

export async function loadSermon(code: string, id: string): Promise<FullSermon | null> {
  return ok(await need().rpc('members_sermon', { code, sermon: id })) as FullSermon | null;
}

/** Where a sermon's sound is played from */
export const audioUrl = (path: string | null) => (path ? need().storage.from(BUCKET).getPublicUrl(path).data.publicUrl : null);
