// Supabase Edge Function: email requests, team messages and swaps (D55). The logic is in
// ../_shared/handlers.ts. Deploy: supabase functions deploy notify. Secrets: VV_SITE_URL, and the
// church's email service: VV_EMAIL_KEY, VV_EMAIL_FROM (e.g. "Grace Chapel <serving@gracechapel.org>"),
// VV_EMAIL_API when it isn't Resend's address.
import { notify } from '../_shared/handlers.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): void };

Deno.serve((req) =>
  notify(req, {
    url: Deno.env.get('SUPABASE_URL') ?? '',
    serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    anonKey: Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    siteUrl: Deno.env.get('VV_SITE_URL') ?? '',
    emailApi: Deno.env.get('VV_EMAIL_API'),
    emailKey: Deno.env.get('VV_EMAIL_KEY'),
    emailFrom: Deno.env.get('VV_EMAIL_FROM'),
  }),
);
