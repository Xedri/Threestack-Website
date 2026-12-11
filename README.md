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


## Founder CRM — passwordless email OTP

The CRM at `/admin/` uses Supabase Auth email OTP (not password sign-in).

**Required Supabase dashboard configuration (not adjustable by this repository):**
1. Go to Authentication → Email Templates → **Magic Link**: https://supabase.com/dashboard/project/rwbybjmetiowxgbiebli/auth/templates
2. Replace the Magic Link body with an OTP code template such as `<h2>ThreeStack founder sign-in</h2><p>Your one-time verification code: <strong>{{ .Token }}</strong></p><p>If you did not request this code, ignore this email.</p>` and save. Keep the `{{ .Token }}` placeholder intact; a template using `{{ .ConfirmationURL }}` sends a link instead of a six-digit code.
3. Ensure Authentication → Providers → Email is enabled, and public signups remain disabled. Founders must already exist in Supabase Auth and be explicitly listed in `public.founders`. The client uses `create_user:false`.
4. Request a code at `/admin/`, check the founder email, enter the six-digit code, and verify an existing test lead can be read and updated. This requires a real mailbox; it cannot be validated by source inspection alone.

**Security:** The code never puts a service-role key in the browser. Founder authorization is enforced by Supabase RLS; receiving a valid OTP without a matching `public.founders` row does not confer CRM access. Login sessions are held in page memory, so refreshing requires signing in again. Supabase's built-in email OTP limits and email delivery limits still apply.
