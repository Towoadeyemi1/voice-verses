import { chat } from './providers';
import { AiAssistantSettings, isCloudProvider, PROVIDER_LABELS } from './settings';
import { hasSecret } from '@/lib/secrets';

/**
 * Write with AI (After the service, 1.19.36): drafts from one sermon, for the pastor to check: the
 * episode's summary, key quotes, small-group questions and the week's devotional. It writes only
 * from the sermon itself (what the preacher said, and the scriptures and points that went on the
 * screens). Two guards keep it honest whatever the model does:
 *  - a quote is kept only when the preacher said those words (found in the transcript);
 *  - a devotional day's scripture must be one the sermon used, and its words come from the Bible
 *    the booth showed, never from the AI.
 * Plain functions apart from `writeForSermon`; checked by tools/checks/sermon-writer-check.ts.
 */

export interface SermonSource {
  title: string;
  service: string;
  /** What the preacher said, in order */
  words: string[];
  scriptures: { reference: string; text?: string }[];
  points: { title: string; text?: string }[];
}

export interface DevotionalDay {
  day: number;
  title: string;
  /** A reference the sermon used; its words are the sermon's, not the AI's */
  reference?: string;
  verse?: string;
  thought: string;
  /** One thing to do or pray today */
  today: string;
  checked?: boolean;
}

export interface Writing {
  summary: string;
  quotes: string[];
  questions: string[];
  days: DevotionalDay[];
  /** Which AI wrote it, and when */
  by: string;
  at: string;
  checked?: { summary?: boolean; quotes?: boolean; questions?: boolean };
}

/** Whether an AI is set up to write: a model chosen, and for Claude or OpenAI a key kept */
export async function aiReady(settings: AiAssistantSettings): Promise<boolean> {
  if (!settings.model) return false;
  if (isCloudProvider(settings.provider)) return hasSecret(settings.provider).catch(() => false);
  return !!settings.baseUrl;
}

/** Where the sermon's words go to be written up, in plain words */
export const whereItGoes = (settings: AiAssistantSettings) =>
  isCloudProvider(settings.provider)
    ? `The sermon’s words are sent to ${PROVIDER_LABELS[settings.provider]} to write these.`
    : `Written on this computer by ${settings.model}; the sermon stays here.`;

/** At most this many words of the sermon go to the AI (about a 70-minute sermon) */
export const MAX_WORDS = 9000;

/** The sermon as the AI reads it: its title, scriptures, points, and the preacher's words */
export function sourceText(s: SermonSource): string {
  let words = s.words.join(' ').replace(/\s+/g, ' ').trim();
  const all = words.split(' ');
  if (all.length > MAX_WORDS) words = `${all.slice(0, MAX_WORDS).join(' ')} …`;
  const out = [`Sermon: ${s.title}`, s.service ? `Service: ${s.service}` : ''];
  if (s.scriptures.length) out.push(`Scriptures shown during the sermon:\n${s.scriptures.map((x) => `- ${x.reference}${x.text ? `: ${plain(x.text)}` : ''}`).join('\n')}`);
  if (s.points.length) out.push(`The sermon's points:\n${s.points.map((p) => `- ${p.title}${p.text ? `: ${p.text}` : ''}`).join('\n')}`);
  out.push(`What the preacher said (from speech recognition, so some words may be misheard):\n${words}`);
  return out.filter(Boolean).join('\n\n');
}

const plain = (t = '') => t.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();

const GROUND = `Write only from this sermon: what the preacher said, and the scriptures and points shown. Never add teaching, stories, facts or Bible verses that are not in it. Write warmly and plainly, for church members. No emoji, no hashtags.`;

export const EPISODE_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    quotes: { type: 'array', items: { type: 'string' } },
    questions: { type: 'array', items: { type: 'string' } },
  },
  required: ['summary', 'quotes', 'questions'],
  additionalProperties: false,
};

export const EPISODE_PROMPT = `You help a church share last Sunday's sermon. ${GROUND}
Reply with JSON only: {"summary":"...","quotes":["..."],"questions":["..."]}.
- summary: 2 to 4 sentences for a podcast episode, saying what the sermon teaches and which scriptures it opens. Do not start with "In this sermon".
- quotes: 3 or 4 short sentences the preacher actually said, copied word for word from what the preacher said. Pick the ones worth sharing.
- questions: 5 questions for a small group to discuss this week, going from the scriptures to everyday life.`;

export const DEVOTIONAL_SCHEMA = {
  type: 'object',
  properties: {
    days: {
      type: 'array',
      items: {
        type: 'object',
        properties: { title: { type: 'string' }, reference: { type: 'string' }, thought: { type: 'string' }, today: { type: 'string' } },
        required: ['title', 'thought', 'today'],
        additionalProperties: false,
      },
    },
  },
  required: ['days'],
  additionalProperties: false,
};

export const DEVOTIONAL_PROMPT = `You write a 7-day devotional from last Sunday's sermon, so church members keep living it through the week. ${GROUND}
Reply with JSON only: {"days":[{"title":"...","reference":"...","thought":"...","today":"..."}]} with exactly 7 days, Monday to Sunday.
- title: at most 7 words.
- reference: one of the scriptures shown during the sermon, written exactly as listed, or "" when the day uses none. Never any other reference.
- thought: 60 to 100 words drawn from what the preacher said about it.
- today: one sentence, something to do or to pray today.`;

const json = (reply: string) => JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1));
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
/** Letters and digits only, for finding a quote in the transcript */
const squash = (t: string) => t.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Only the quotes the preacher said, word for word (punctuation aside), each once */
export function keepSaidQuotes(quotes: unknown, words: string[]): string[] {
  const heard = ` ${squash(words.join(' '))} `;
  const out: string[] = [];
  for (const q of Array.isArray(quotes) ? quotes : []) {
    const t = text(q, 300).replace(/^["“”]+|["“”]+$/g, '');
    const s = squash(t);
    if (s.split(' ').length >= 4 && heard.includes(` ${s} `) && !out.some((o) => squash(o) === s)) out.push(t);
  }
  return out.slice(0, 4);
}

/** The episode's summary, quotes and questions from the AI's reply, with the quotes checked */
export function readEpisode(reply: string, source: SermonSource): Pick<Writing, 'summary' | 'quotes' | 'questions'> {
  const data = json(reply) as { summary?: unknown; quotes?: unknown; questions?: unknown };
  const summary = text(data.summary, 900);
  if (!summary) throw new Error('The AI didn’t write a summary. Try again.');
  const questions = (Array.isArray(data.questions) ? data.questions : []).map((q) => text(q, 300)).filter(Boolean).slice(0, 6);
  return { summary, quotes: keepSaidQuotes(data.quotes, source.words), questions };
}

/** The week's devotional from the AI's reply: a scripture only when the sermon used it, with the sermon's words */
export function readDevotional(reply: string, source: SermonSource): DevotionalDay[] {
  const data = json(reply) as { days?: unknown };
  const days = Array.isArray(data.days) ? data.days : [];
  const known = (ref: unknown) => {
    const r = squash(text(ref, 60));
    return r ? source.scriptures.find((s) => squash(s.reference) === r) : undefined;
  };
  const out = days
    .map((d: Record<string, unknown>, i: number): DevotionalDay => {
      const s = known(d?.reference);
      return { day: i + 1, title: text(d?.title, 80), reference: s?.reference, verse: s?.text ? plain(s.text) : undefined, thought: text(d?.thought, 1200), today: text(d?.today, 300) };
    })
    .filter((d) => d.title && d.thought)
    .slice(0, 7);
  if (out.length < 3) throw new Error('The AI didn’t write the week’s devotional. Try again.');
  return out.map((d, i) => ({ ...d, day: i + 1 }));
}

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** The devotional as a text file */
export function devotionalText(title: string, days: DevotionalDay[]): string {
  const out = [`${title}: the week’s devotional`, ''];
  for (const d of days) {
    out.push(`${DAY_NAMES[d.day - 1] ?? `Day ${d.day}`}: ${d.title}`);
    if (d.reference) out.push(d.verse ? `${d.verse} (${d.reference})` : d.reference);
    out.push(d.thought, `Today: ${d.today}`, '');
  }
  return `${out.join('\n').trim()}\n`;
}

/** The small-group questions as a text file */
export const questionsText = (title: string, questions: string[]) => `${title}: for small groups\n\n${questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}\n`;

/** Writes all four, in two requests (the episode, then the week), saying which it is on */
export async function writeForSermon(settings: AiAssistantSettings, source: SermonSource, onStep: (step: 'episode' | 'devotional') => void, signal?: AbortSignal): Promise<Writing> {
  const content = sourceText(source);
  onStep('episode');
  const episode = readEpisode(await chat(settings, { system: EPISODE_PROMPT, messages: [{ role: 'user', content }], jsonSchema: EPISODE_SCHEMA, signal, long: true }), source);
  onStep('devotional');
  const days = readDevotional(await chat(settings, { system: DEVOTIONAL_PROMPT, messages: [{ role: 'user', content }], jsonSchema: DEVOTIONAL_SCHEMA, signal, long: true }), source);
  return { ...episode, days, by: isCloudProvider(settings.provider) ? PROVIDER_LABELS[settings.provider] : settings.model, at: new Date().toISOString(), checked: {} };
}
