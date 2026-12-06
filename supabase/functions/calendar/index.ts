// Supabase Edge Function: each person's serving days as a calendar link (D56). The logic is in
// ../_shared/handlers.ts. A calendar app can't sign in, so deploy it without the sign-in check:
// supabase functions deploy calendar --no-verify-jwt. The link's long private token is the key.
import { calendar } from '../_shared/handlers.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): void };

Deno.serve((req) =>
  calendar(req, {
    url: Deno.env.get('SUPABASE_URL') ?? '',
    serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    anonKey: Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    siteUrl: Deno.env.get('VV_SITE_URL') ?? '',
  }),
);
