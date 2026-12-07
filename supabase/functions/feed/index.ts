// Supabase Edge Function: the church's own podcast feed (D61). The logic is in
// ../_shared/handlers.ts. Podcast apps can't sign in, so deploy it without the sign-in check:
// supabase functions deploy feed --no-verify-jwt. It reads only what podcast_feed() shows.
import { feed } from '../_shared/handlers.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): void };

Deno.serve((req) =>
  feed(req, {
    url: Deno.env.get('SUPABASE_URL') ?? '',
    serviceKey: '',
    anonKey: Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    siteUrl: Deno.env.get('VV_SITE_URL') ?? '',
  }),
);
