// Supabase Edge Function: send invitation emails (D53). The logic is in ../_shared/handlers.ts.
// Deploy: supabase functions deploy invite. VV_SITE_URL is the Voice Verses Online address.
import { invite } from '../_shared/handlers.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): void };

Deno.serve((req) =>
  invite(req, {
    url: Deno.env.get('SUPABASE_URL') ?? '',
    serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    anonKey: Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    siteUrl: Deno.env.get('VV_SITE_URL') ?? '',
  }),
);
