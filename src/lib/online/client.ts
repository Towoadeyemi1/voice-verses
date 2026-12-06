import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { desktop } from '@/lib/desktop';

/**
 * Voice Verses Online (D46, D53): where it is and the one connection to it.
 *
 * The project's address and its anon key are public by design (D53): they only say which project,
 * and give nothing without a signed-in person and the database's rules. They come from the build
 * (VITE_VV_ONLINE_URL, VITE_VV_ONLINE_ANON_KEY) once the owner's project exists; the end-to-end
 * tests point a copy at a local stand-in with `voice-verses-online-config`.
 */
export interface OnlineConfig {
  url: string;
  anonKey: string;
}

export const CONFIG_KEY = 'voice-verses-online-config';
export const CHURCH_KEY = 'voice-verses-online-church';
const SESSION_KEY = 'voice-verses-online-session';

const ENV: Record<string, string | undefined> = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

/** Where people open Voice Verses Online in a browser (leaders at home, members' phones) */
export const ONLINE_SITE: string = ENV.VITE_VV_ONLINE_SITE || 'https://towoadeyemi1.github.io/voice-verses/';

export function onlineConfig(): OnlineConfig | null {
  try {
    const own = JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null');
    if (own && typeof own.url === 'string' && typeof own.anonKey === 'string' && /^https?:\/\//.test(own.url)) return own;
  } catch {
    // fall through to the build's
  }
  const url = ENV.VITE_VV_ONLINE_URL;
  const anonKey = ENV.VITE_VV_ONLINE_ANON_KEY;
  return url && anonKey ? { url, anonKey } : null;
}

/** The address of a page of Voice Verses Online, in a browser */
export function siteLink(route: string): string {
  if (!desktop && /^https?:/.test(location.protocol)) return `${location.origin}${location.pathname}#${route}`;
  return `${ONLINE_SITE.replace(/\/?$/, '/')}#${route}`;
}

/** On the booth the sign-in is kept locked on the computer (safeStorage); in a browser, in the browser */
const storage = () => {
  const locked = desktop?.online?.session;
  if (!locked) return undefined;
  return {
    getItem: (key: string) => locked.get(key),
    setItem: (key: string, value: string) => locked.set(key, value),
    removeItem: (key: string) => locked.remove(key),
  };
};

let made: { id: string; client: SupabaseClient } | null = null;

/** The connection, or null while Voice Verses Online isn't set up */
export function online(): SupabaseClient | null {
  const config = onlineConfig();
  if (!config) return null;
  const id = `${config.url}|${config.anonKey}`;
  if (made?.id === id) return made.client;
  const client = createClient(config.url, config.anonKey, {
    auth: {
      storage: storage(),
      storageKey: SESSION_KEY,
      persistSession: true,
      autoRefreshToken: true,
      // Sign-in links come to #/online/welcome with a token_hash; the hash router keeps the rest of the address
      detectSessionInUrl: false,
      flowType: 'implicit',
    },
  });
  made = { id, client };
  return client;
}

/** Problems from Voice Verses Online, in words */
export function inWords(error: unknown): string {
  const raw = error && typeof error === 'object' && 'message' in error ? String((error as { message: unknown }).message) : String(error ?? '');
  const status = error && typeof error === 'object' && 'status' in error ? Number((error as { status: unknown }).status) : 0;
  if (/expired|invalid|otp/i.test(raw) && /token|otp|code/i.test(raw)) return 'That code isn’t right, or it’s more than an hour old. Send a new code.';
  if (status === 429 || /rate limit|too many/i.test(raw)) return 'Too many codes were asked for. Wait a minute, then send a new code.';
  if (/fetch|network|failed to|load failed|ECONN|timed? ?out/i.test(raw) || status === 0 && !raw) return 'Can’t reach Voice Verses Online. Check the internet, then try again.';
  if (/email/i.test(raw) && /invalid|format/i.test(raw)) return 'That email doesn’t look right.';
  if (/member_contacts_email|duplicate key/i.test(raw)) return 'Someone in your church already has that email: they’re invited, asked to join, or joined.';
  if (/row-level security|permission denied/i.test(raw)) return 'Only a leader or an admin can do that.';
  // Our own database functions already speak in words
  if (raw && raw.length < 160 && /^[A-Z][^{}<>]*[.!?]$/.test(raw.trim())) return raw.trim();
  return 'Something went wrong with Voice Verses Online. Try again in a minute.';
}
