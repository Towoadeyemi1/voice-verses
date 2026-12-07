import { online, onlineConfig, inWords } from './client';
import { BUCKET } from './members';
import { episodePath, listedFrom, type ListenPlace, type Listed } from './podcastWords';

/**
 * Our podcast (D61): for a church with no podcast host, Voice Verses Online keeps the podcast, its
 * episodes and its feed. Admins make and change it (the booth signs in as one); the booth sends each
 * finished episode after the service; podcast apps read the feed (the `feed` Edge Function).
 */

const need = () => {
  const c = online();
  if (!c) throw new Error('Voice Verses Online isn’t open yet.');
  return c;
};
const ok = <T>(r: { data: T; error: unknown }): T => {
  if (r.error) throw new Error(inWords(r.error));
  return r.data;
};

export interface OurPodcast {
  id: string;
  code: string;
  title: string;
  author: string;
  description: string;
  language: string;
  ownerEmail: string;
  coverPath: string | null;
  listed: Partial<Record<ListenPlace, Listed>>;
}

export interface Episode {
  id: string;
  sourceId: string;
  title: string;
  preachedAt: string;
  seconds: number;
  state: 'published' | 'waiting';
  audioPath: string;
  /** The branch it was preached at, when the church has branches */
  branch: string | null;
}

type Row = { id: string; code: string; title: string; author: string; description: string; language: string; owner_email: string | null; cover_path: string | null; listed: unknown };
const fromRow = (r: Row): OurPodcast => ({
  id: r.id,
  code: r.code,
  title: r.title,
  author: r.author,
  description: r.description ?? '',
  language: r.language,
  ownerEmail: r.owner_email ?? '',
  coverPath: r.cover_path,
  listed: listedFrom(r.listed),
});
const COLUMNS = 'id, code, title, author, description, language, owner_email, cover_path, listed';

/** The church's podcast, or null before it is made */
export async function ourPodcast(churchId: string): Promise<OurPodcast | null> {
  const row = ok(await need().from('podcasts').select(COLUMNS).eq('church_id', churchId).maybeSingle()) as Row | null;
  return row ? fromRow(row) : null;
}

/** Makes the podcast (once; made already, it is the one there) */
export async function makeOurPodcast(churchId: string, first: { title: string; author: string }): Promise<OurPodcast> {
  const c = need();
  const made = await c.from('podcasts').insert({ church_id: churchId, title: first.title, author: first.author }).select(COLUMNS).single();
  if (made.error) {
    if (/duplicate/i.test(String(made.error.message))) {
      const there = await ourPodcast(churchId);
      if (there) return there;
    }
    if (/row-level|policy/i.test(String(made.error.message))) throw new Error('Only an admin can make the church’s podcast.');
    throw new Error(inWords(made.error));
  }
  return fromRow(made.data as Row);
}

export async function changeOurPodcast(id: string, change: Partial<Pick<OurPodcast, 'title' | 'author' | 'description' | 'language' | 'ownerEmail' | 'coverPath' | 'listed'>>) {
  const row: Record<string, unknown> = {};
  if (change.title !== undefined) row.title = change.title.trim().slice(0, 200);
  if (change.author !== undefined) row.author = change.author.trim().slice(0, 120);
  if (change.description !== undefined) row.description = change.description.slice(0, 4000);
  if (change.language !== undefined) row.language = change.language;
  if (change.ownerEmail !== undefined) row.owner_email = change.ownerEmail.trim() || null;
  if (change.coverPath !== undefined) row.cover_path = change.coverPath;
  if (change.listed !== undefined) row.listed = change.listed;
  ok(await need().from('podcasts').update(row).eq('id', id));
}

/** The cover: a square JPEG put in the church's folder (a new name each time, so apps see the change) */
export async function putCover(churchId: string, podcast: OurPodcast, jpeg: Blob): Promise<string> {
  const c = need();
  const path = `${churchId}/podcast/cover-${Date.now().toString(36)}.jpg`;
  const up = await c.storage.from(BUCKET).upload(path, jpeg, { contentType: 'image/jpeg', cacheControl: '86400', upsert: false });
  if (up.error) {
    if (/row-level|policy|unauthor/i.test(up.error.message)) throw new Error('Only an admin can change the podcast’s cover.');
    if (/mime|type/i.test(up.error.message)) throw new Error('Voice Verses Online doesn’t take pictures yet: its database needs the latest update (supabase/migrations).');
    throw new Error(`The cover couldn’t be put up: ${up.error.message}`);
  }
  await changeOurPodcast(podcast.id, { coverPath: path });
  if (podcast.coverPath)
    await c.storage
      .from(BUCKET)
      .remove([podcast.coverPath])
      .catch(() => undefined);
  return path;
}

/** The podcast's link, which podcast apps, the church's app and its website read */
export function feedLink(code: string): string {
  const url = onlineConfig()?.url ?? '';
  return `${url.replace(/\/$/, '')}/functions/v1/feed?p=${code}`;
}

/** A file in the public bucket (the cover) */
export const publicUrl = (path: string | null) => (path ? need().storage.from(BUCKET).getPublicUrl(path).data.publicUrl : null);

/** The episodes, newest first */
export async function ourEpisodes(podcastId: string): Promise<Episode[]> {
  const rows = ok(
    await need().from('episodes').select('id, source_id, title, preached_at, seconds, state, audio_path, branches(name)').eq('podcast_id', podcastId).order('preached_at', { ascending: false }).limit(200),
  ) as unknown as { id: string; source_id: string; title: string; preached_at: string; seconds: number; state: 'published' | 'waiting'; audio_path: string; branches: { name: string } | { name: string }[] | null }[];
  return rows.map((r) => ({ id: r.id, sourceId: r.source_id, title: r.title, preachedAt: r.preached_at, seconds: r.seconds, state: r.state, audioPath: r.audio_path, branch: (Array.isArray(r.branches) ? r.branches[0]?.name : r.branches?.name) ?? null }));
}

export const approveEpisode = async (id: string) => void ok(await need().from('episodes').update({ state: 'published' }).eq('id', id));

/** Takes an episode out of the podcast (and its sound off Voice Verses Online) */
export async function takeOffEpisode(e: Pick<Episode, 'id' | 'audioPath'>) {
  const c = need();
  ok(await c.from('episodes').delete().eq('id', e.id));
  await c.storage
    .from(BUCKET)
    .remove([e.audioPath])
    .catch(() => undefined);
}

export interface EpisodeToSend {
  churchId: string;
  podcastId: string;
  /** The booth's recording: sending it again replaces it */
  sourceId: string;
  title: string;
  description: string;
  preachedAt: string;
  seconds: number;
  mp3: Uint8Array;
  publish: boolean;
  /** The branch it was preached at (D62) */
  branchId?: string | null;
}

/** Sends the finished episode: its sound to Storage, then the episode (published, or waiting) */
export async function sendToOurPodcast(e: EpisodeToSend, onStep?: (step: 'sound' | 'episode') => void): Promise<'published' | 'waiting'> {
  const c = need();
  const path = episodePath(e.churchId, e.sourceId);
  onStep?.('sound');
  const up = await c.storage.from(BUCKET).upload(path, new Blob([e.mp3], { type: 'audio/mpeg' }), { upsert: true, contentType: 'audio/mpeg', cacheControl: '3600' });
  if (up.error) {
    const m = up.error.message;
    if (/row-level|policy|unauthor/i.test(m)) throw new Error('Only an admin can send to the church’s podcast. Connect this computer with an admin’s sign-in (Settings → Online).');
    if (/size|too large|413|payload/i.test(m))
      throw new Error(
        'The episode is bigger than your Supabase project lets one file be (50 MB on the free plan, about 1 hour 40 minutes). Raise the limit in Supabase under Storage, Settings, or trim the sermon shorter.',
      );
    throw new Error(`The episode couldn’t be put up: ${m}`);
  }
  onStep?.('episode');
  const fields = {
    title: e.title.trim().slice(0, 200) || 'Sermon',
    description: e.description.slice(0, 4000),
    preached_at: e.preachedAt,
    audio_path: path,
    bytes: e.mp3.byteLength,
    seconds: Math.max(1, Math.round(e.seconds)),
  };
  const existing = ok(await c.from('episodes').select('id, state').eq('podcast_id', e.podcastId).eq('source_id', e.sourceId).maybeSingle()) as { id: string; state: 'published' | 'waiting' } | null;
  // Sent again: an episode already published stays published
  const state: 'published' | 'waiting' = e.publish || existing?.state === 'published' ? 'published' : 'waiting';
  if (existing)
    ok(
      await c
        .from('episodes')
        .update({ ...fields, state })
        .eq('id', existing.id),
    );
  else ok(await c.from('episodes').insert({ podcast_id: e.podcastId, church_id: e.churchId, source_id: e.sourceId, ...fields, state, branch_id: e.branchId ?? null }));
  return state;
}
