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
