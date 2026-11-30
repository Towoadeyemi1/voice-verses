/**
 * Talking to Planning Center (1.19.27, D42). Desktop only: every request goes through the main
 * process, which adds the church's Personal Access Token (kept locked with the computer's key
 * store) and sends it only to Planning Center's API. Requests are paths; the main process adds
 * the host. Read only, except `open`, which asks Planning Center for a file's download address.
 */
import { desktop } from '@/lib/desktop';
import type { Doc, Resource } from './convert';

export type { Doc };

/** What went wrong, in words for the person in the booth */
export class PcoError extends Error {
  constructor(message: string, readonly kind: 'key' | 'access' | 'offline' | 'busy' | 'other' = 'other') {
    super(message);
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function request(path: string, method = 'GET'): Promise<unknown> {
  if (!desktop) throw new PcoError('Planning Center needs the desktop app, which keeps its key locked on this computer.');
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await desktop.secrets.fetch('planningcenter', { url: path, method, headers: [['accept', 'application/json']] });
    } catch (e) {
      if (/No Planning Center key/i.test(String((e as Error)?.message))) throw new PcoError('Voice Verses isn’t connected to Planning Center.', 'key');
      throw new PcoError('Voice Verses couldn’t reach Planning Center. Check the internet connection; it will try again.', 'offline');
    }
    if (res.status === 401) throw new PcoError('Planning Center didn’t accept the Application ID and Secret. Copy both again from Planning Center’s page for apps.', 'key');
    if (res.status === 403) throw new PcoError('This Planning Center account can’t see your plans in Services. Ask your Planning Center administrator for access, or use another person’s key.', 'access');
    if (res.status === 429 && attempt < 3) {
      // Too many requests: wait as long as Planning Center asks (at most 30 seconds), then again
      const after = Number(res.headers.find(([h]) => h.toLowerCase() === 'retry-after')?.[1]) || 5;
      await wait(Math.min(30, after) * 1000);
      continue;
    }
    if (res.status === 404) throw new PcoError('Planning Center says that plan or file isn’t there any more.');
    if (res.status >= 400) throw new PcoError(`Planning Center isn’t answering properly right now (${res.status}). Voice Verses will try again.`, 'busy');
    try {
      return JSON.parse(res.body);
    } catch {
      throw new PcoError('Planning Center sent something Voice Verses can’t read.');
    }
  }
}

/** One request, and every page after it (links.next), as one document */
export async function getAll(path: string, maxPages = 10): Promise<Doc> {
  const all: Doc = { data: [], included: [] };
  let next: string | null = path;
  for (let page = 0; next && page < maxPages; page++) {
    const doc = (await request(next)) as Doc & { links?: { next?: string } };
    all.data.push(...(Array.isArray(doc.data) ? doc.data : [doc.data as unknown as Resource]));
    all.included!.push(...(doc.included ?? []));
    const link = doc.links?.next;
    next = link ? (() => { const u = new URL(link, 'https://api.planningcenteronline.com'); return `${u.pathname}${u.search}`; })() : null;
  }
  return all;
}

export const getOne = async (path: string) => ((await request(path)) as { data: Resource }).data;

/** Who the key belongs to: the church and the person */
export async function whoAmI(): Promise<{ org: string; person: string }> {
  const org = await getOne('/services/v2');
  const me = await getOne('/services/v2/me').catch(() => null);
  const a = me?.attributes ?? {};
  const person = String(a.full_name || [a.first_name, a.last_name].filter(Boolean).join(' ') || a.name || '').trim();
  return { org: String(org.attributes.name ?? 'your church'), person };
}

export interface ServiceTypeInfo {
  id: string;
  name: string;
}

export async function serviceTypes(): Promise<ServiceTypeInfo[]> {
  const doc = await getAll('/services/v2/service_types?per_page=100&order=sequence');
  return doc.data.filter((r) => !r.attributes.archived_at).map((r) => ({ id: r.id, name: String(r.attributes.name ?? 'Service') }));
}

export interface PlanInfo {
  id: string;
  serviceTypeId: string;
  title: string;
  seriesTitle: string;
  sortDate: string;
  updatedAt: string;
  itemsCount: number;
  /** Service times (not rehearsals), in order */
  times: { id: string; startsAt: string; name: string }[];
}

/** A service type's plans from today, for `days` days */
export async function upcomingPlans(serviceTypeId: string, days = 14, now = new Date()): Promise<PlanInfo[]> {
  const doc = await getAll(`/services/v2/service_types/${serviceTypeId}/plans?filter=future&order=sort_date&include=plan_times&per_page=25`, 2);
  const times = new Map((doc.included ?? []).filter((r) => r.type === 'PlanTime').map((r) => [r.id, r]));
  const until = now.getTime() + days * 86_400_000;
  return doc.data
    .filter((p) => new Date(String(p.attributes.sort_date)).getTime() <= until)
    .map((p) => ({
      id: p.id,
      serviceTypeId,
      title: String(p.attributes.title ?? ''),
      seriesTitle: String(p.attributes.series_title ?? ''),
      sortDate: String(p.attributes.sort_date),
      updatedAt: String(p.attributes.updated_at ?? ''),
      itemsCount: Number(p.attributes.items_count ?? 0),
      times: (Array.isArray(p.relationships?.plan_times?.data) ? (p.relationships!.plan_times!.data as { id: string }[]) : [])
        .map((r) => times.get(r.id))
        .filter((t): t is Resource => !!t && t.attributes.time_type === 'service')
        .map((t) => ({ id: t.id, startsAt: String(t.attributes.starts_at), name: String(t.attributes.name ?? '') }))
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    }));
}

/** A plan's items, with everything a service needs from them */
export const planItems = (serviceTypeId: string, planId: string) =>
  getAll(`/services/v2/service_types/${serviceTypeId}/plans/${planId}/items?per_page=100&include=song,arrangement,item_notes,media,media.attachments`);

/** A file's download address, which Planning Center makes when asked (it lasts a short while) */
export async function fileAddress(mediaId: string, attachmentId: string): Promise<string> {
  const res = (await request(`/services/v2/media/${mediaId}/attachments/${attachmentId}/open`, 'POST')) as { data?: { attributes?: { attachment_url?: string } } };
  const url = res.data?.attributes?.attachment_url;
  if (!url) throw new PcoError('Planning Center didn’t give an address for that file.');
  return url;
}
