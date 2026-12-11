# ThreeStack Website

Official source repository: https://github.com/Xedri/Threestack-Website

## Upload
1. Extract this ZIP.
2. Upload the extracted contents, including the public folder, to the `main` branch of `Xedri/Threestack-Website`. Do not upload this ZIP as a single GitHub file.
3. Keep `public/js/config.js` and `public/_headers` as packaged. The config contains public keys only.
4. On Cloudflare Pages choose Connect to Git and select `Xedri/Threestack-Website`. Framework: None. Build command: blank. Build output: `public`. Production branch: `main`.
5. Once deployed, copy the real *.pages.dev URL. Add its hostname to Turnstile, set Supabase `SITE_ORIGIN` to the exact https:// origin, and configure Supabase Auth site/redirect URLs.
6. Test a full customer inquiry, CRM login, and lead updates before public launch.

Never upload a Supabase service_role key, Turnstile Secret Key, or .env files to the website.
Do not redeploy older Edge Function source over the currently deployed Supabase function.


## Founder CRM — free-tier magic link login

The CRM at `/admin/` uses Supabase Auth email magic links (no password or SMS code).

Supabase changed new free-tier projects using its default email provider on June 3, 2026: the email templates cannot be customized, so the default Magic Link template sends a clickable email link, not a six-digit OTP.

Required settings:
1. Supabase Authentication → URL Configuration: Site URL `https://threestack-website.echanocedrick.workers.dev` and redirect allowlist containing `https://threestack-website.echanocedrick.workers.dev/admin/`.
2. Authentication → Providers → Email enabled; public sign-ups and anonymous logins disabled. The client also requests `create_user:false` to prevent adding accounts.
3. Founder accounts must be invited in Supabase Auth, confirmed, and explicitly registered in `public.founders`. Row Level Security—not frontend code—protects CRM customer records.
4. Open `/admin/`, enter your founder email, request a magic link, then click the email link. Check that the CRM loads and that changes to a test lead can be saved.

Tokens returned by the email link are removed from browser history as soon as the page loads. The CRM holds the access token only in page memory; refreshing requires a new link. No service-role key belongs in frontend code.

If you eventually need numeric OTP codes, connect a supported custom SMTP provider, then customize the template to include `{{ .Token }}`. Do not attempt to circumvent Supabase template restrictions.


## Customer inquiry alerts (Resend)

The live Supabase `submit-inquiry` Edge Function (source: `supabase/functions/submit-inquiry/index.ts`) sends a **best-effort** notification after inserting a verified lead. Deployment and website hosting are separate; Cloudflare deploys only the `public` directory.

- Supabase Edge Function secret: `RESEND_API_KEY` (never commit the actual value).
- Test sender: `ThreeStack Lead Alerts <onboarding@resend.dev>`.
- Recipient: `echanocedrick@gmail.com`. With Resend's test sender, this recipient must match the Resend account owner.
- Email contains only the lead ID and private CRM URL; view details after founder login.
- The alert API is called **after** the database has saved the inquiry. Resend errors don't undo the inquiry; they are recorded in Supabase function logs.
- The existing origin check, Turnstile verification, field validation, email-based hourly rate limit and founder-only RLS are unchanged.
- This is not a guaranteed delivery queue. For reliable retry/reconciliation in the future, add an outbox/queue and a scheduled worker with delivery status tracking.

**To verify:** Submit one new test inquiry on the live site with Turnstile. Confirm an inquiry reference displays, check Resend Emails for accepted/delivered status, check the founder inbox, and confirm the new row in the CRM. Do not send customer PII to a third-party email provider unnecessarily.
