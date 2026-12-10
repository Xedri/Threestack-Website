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
