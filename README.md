# ThreeStack — company website

Production source: https://github.com/Xedri/Threestack-Website

This is a static website for **Cloudflare Pages** with a **Supabase** inquiry backend and founder CRM.

## Deployment

1. Extract the prepared `ThreeStack-Xedri-Cloudflare-Ready.zip` website archive locally.
2. Upload its complete `public/` directory into this repository. Preserve the existing `public/js/config.js` public keys and `public/_headers`, and do not upload any private secrets or `.env` files.
3. In Cloudflare, choose **Workers & Pages → Create → Pages → Connect to Git**. Connect `Xedri/Threestack-Website`.
4. Set branch `main`, framework preset `None`, no build command, project root unchanged, and build output directory `public`.
5. Deploy, and note the actual `https://<project>.pages.dev` URL.
6. In Cloudflare Turnstile, add the actual Pages hostname to the widget's allowed hostnames.
7. In Supabase project `rwbybjmetiowxgbiebli`, set Edge Function secret `SITE_ORIGIN` to the exact URL origin (no trailing slash). Ensure `TURNSTILE_SECRET` stays a private environment secret. Update Authentication URL configuration (site and redirect URL) to the published domain.
8. Test Turnstile, public inquiries, founder login and CRM updates before public promotion. Do not assume successful deployment means a working backend.

## Public frontend configuration

`public/js/config.js` contains **public** Supabase project URL, publishable API key, and Cloudflare Turnstile Site Key. Keep any **service_role** key and Turnstile Secret Key out of GitHub and frontend JavaScript.

## Important

The Supabase Edge Function already exists as `submit-inquiry` in Supabase. Do not redeploy older copies bundled elsewhere over the currently deployed version. A Cloudflare Pages deployment is not live until the site files are uploaded and the Pages project is connected and deployed.
