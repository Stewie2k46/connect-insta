# PocketSocial

PocketSocial is an original, local-first photo-sharing prototype inspired by familiar social feeds. It is not affiliated with Instagram.

## Run locally

1. Install Node.js (LTS).
2. From this folder, run `npm install`.
3. Run `npm run dev` and open the local address printed by Vite.

Useful checks:

- `npm run typecheck` — TypeScript checks
- `npm run lint` — Oxlint
- `npm run build` — production build

## Current features

- Responsive feed with demo posts and story strip
- Add a post from a local image, with browser-side resize/compression
- Like, bookmark, comment, search, explore, and profile views
- Posts and interactions saved in this browser’s `localStorage`
- Email signup/login UI, powered by Supabase when configured

Uploaded photos are reduced to a maximum 1440px edge and stored in this browser. Clearing site data removes local posts. Demo photography and profile pictures are loaded from Unsplash URLs, so those sample images need an internet connection; images you upload remain local to your browser.

## Configure real accounts

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the Supabase project API settings.
3. In Supabase Authentication settings, enable email/password sign-in and set the site URL to your local URL while developing (`http://localhost:5173`). Add your deployed site URL to the allowed redirect URLs.
4. Restart `npm run dev`. Signup and login now use Supabase Auth; email confirmation follows your Supabase email settings.

Only use the publishable/anon key in the browser app. Never put a Supabase `service_role` secret in a `VITE_` variable or commit real `.env` files. `.env.local` is git-ignored.

## Publish the frontend

1. Push this project to a GitHub repository.
2. Import the repository in Vercel and keep the detected Vite defaults (`npm run build`, output folder `dist`).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel’s project environment variables, then deploy.
4. Add the public Vercel URL to Supabase’s Site URL and allowed redirect URLs. Redeploy after changing environment variables.

You can use another static host that supports Vite and environment variables, such as Netlify. A hosted frontend makes the interface publicly reachable, but **posts, likes, comments, and uploads are still stored only in each browser**. They do not sync between people or devices yet. A shared social feed needs database tables, access policies, and object storage; those are not connected in this prototype.

## About Bluetooth / sharing between devices

This version is a single-device prototype. Bluetooth is not a practical replacement for a social-network backend: browsers do not provide a dependable cross-platform way to host a live feed and synchronize accounts over Bluetooth. For nearby sharing, a later version could add QR-based local-network pairing or Web Bluetooth for small transfers where supported. To share feeds between devices reliably, the next step would be a small backend or a peer-to-peer sync service.