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
- Local demo posts saved in this browser’s `localStorage` when Supabase is not configured
- Email signup/login UI, powered by Supabase when configured
- With Supabase configured: shared photo posts, per-post audience selection, account privacy, private object storage, and owner-only post deletion

Uploaded photos are reduced to a maximum 1440px edge. Without Supabase they remain local to the browser; with Supabase they are uploaded to the private `post-media` bucket. Demo photography and profile pictures are loaded from Unsplash URLs.

## Configure real accounts

Vercel is **not** required for signup or login while developing locally. Supabase is the account backend; Vercel only hosts the frontend. The app opens on the signup screen when there is no signed-in session. If email confirmation is enabled, signup switches to login after the user confirms their email; successful login opens the home feed.

1. Create a Supabase project.
2. In the project root, copy `.env.example` to `.env.local` and replace both placeholders with the Project URL and publishable/anon key from Supabase **Project Settings → API**. Without these values, account creation cannot connect to Supabase.
3. In Supabase Authentication settings, enable email/password sign-in and set the site URL to your local URL while developing (`http://localhost:5173`). Add your deployed site URL to the allowed redirect URLs.
4. Restart `npm run dev` after saving `.env.local`. Signup and login now use Supabase Auth; email confirmation follows your Supabase email settings. Enter your display name in **Your name** and a complete email address (for example, `you@example.com`) in **Email address**.

### Enable shared posts and privacy

1. Apply [supabase/migrations/202612180001_shared_posts.sql](supabase/migrations/202612180001_shared_posts.sql) in the Supabase SQL Editor (or with the Supabase CLI) **before** using shared posting.
2. The migration creates profiles, follows, posts, ordered media, stories, likes, comments, conversations/messages, notifications, row-level-security policies, and a **private** `post-media` bucket.
3. Configure the Vercel environment variables as below and redeploy. A signed-in user can then publish a post to Everyone, Accepted followers, or Only me. The owner can delete their own post from the post menu.
4. To make follower-only audiences work, accepted rows must exist in `public.follows`. The current UI does not yet include follow requests/approval; manage/test those relationships through Supabase until that module is implemented.

Post rows are filtered by Postgres RLS, and media is only signed after the viewer can read the corresponding post. Signed media links expire after five minutes. Changing privacy cannot retroactively revoke a link already issued, or bytes already cached by a viewer; production deployments needing immediate revocation should proxy media delivery through an authenticated Edge Function. Deleting a post removes its database row first and then its media object; if storage cleanup fails, the object may need manual cleanup.

Only use the publishable/anon key in the browser app. Never put a Supabase `service_role` secret in a `VITE_` variable or commit real `.env` files. `.env.local` is git-ignored.

## Publish the frontend

1. Push this project to a GitHub repository.
2. Import the repository in Vercel and keep the detected Vite defaults (`npm run build`, output folder `dist`).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel’s project environment variables, then deploy.
4. Add the public Vercel URL to Supabase’s Site URL and allowed redirect URLs. Redeploy after changing environment variables.

You can use another static host that supports Vite and environment variables, such as Netlify. A hosted frontend is only the client: shared data and media require the Supabase migration and project configuration above. Likes, comments, saves, stories, messaging, realtime notifications, profile editing, and follow-request screens still need client workflows; their schema foundations are included, but they are not yet production-ready UI features.

See [docs/architecture.md](docs/architecture.md) for the API/listener patterns, pagination and media-loading strategy, and staged folder/module plan.

## About Bluetooth / sharing between devices

This version is a single-device prototype. Bluetooth is not a practical replacement for a social-network backend: browsers do not provide a dependable cross-platform way to host a live feed and synchronize accounts over Bluetooth. For nearby sharing, a later version could add QR-based local-network pairing or Web Bluetooth for small transfers where supported. To share feeds between devices reliably, the next step would be a small backend or a peer-to-peer sync service.