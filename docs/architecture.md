# PocketSocial architecture and delivery plan

The project currently uses React 19, TypeScript, Vite, Supabase Auth, Postgres, and Supabase Storage. Keep this stack rather than introducing a second mobile/web stack. The existing screen is a responsive web app; it is not a native Android app.

## Shared post flow implemented

1. Authenticate with Supabase Auth. The client creates `profiles` on first use.
2. Resize the selected image in the browser, then upload it under `<auth-user-id>/<post-uuid>.jpg` to the private `post-media` bucket.
3. Insert `posts` and `post_media` rows. If the DB write fails, the uploaded object is removed.
4. Fetch at most 40 posts. Postgres RLS filters rows based on public/follower/private visibility and the owner's account privacy. Request five-minute signed media URLs only for rows returned by RLS.
5. The owner-only post menu deletes the row under an owner-ID filter (also enforced by RLS), then removes its media object.

The executable base schema and RLS policies are in [supabase/migrations/202612180001_shared_posts.sql](../supabase/migrations/202612180001_shared_posts.sql). Never use a Supabase `service_role` key in the browser.

## Data model

| Table | Purpose / key fields |
| --- | --- |
| `profiles` | Auth user ID, unique username, display name, avatar, bio, account privacy |
| `posts` | Author, caption, location, media path, audience, comments switch, timestamp |
| `post_media` | Ordered photo/video assets, owner, storage path, dimensions and duration; supports carousels/Reels |
| `stories` | Ephemeral photo/video, owner, creation/expiry timestamps (24 hours by default) |
| `follows` | Follower/followed IDs and pending/accepted status |
| `likes` | One row per user/post |
| `comments` | Post, author, optional parent comment, body, timestamps |
| `conversations` | One-to-one or group chat container |
| `conversation_members` | Membership, role and last-read timestamp |
| `messages` | Conversation, sender, type, text/media/shared-post reference |
| `notifications` | Recipient, actor, event type, related post/comment, read timestamp |

The migration supplies base RLS rules, indexes, and a private media bucket. It does not by itself implement every module in the product brief. In particular, follow approval UI, story publishing/viewer, durable likes/comments, chat UX/typing/read receipts, notification generation, Google OAuth, profile editing, video transcoding, and moderation/reporting still need implementation and testing. Follow/like/comment/notification rows should be written by trusted database functions or Edge Functions when generating notifications or approving requests; do not let an untrusted client write another user's activity.

## API and realtime shape

Supabase exposes the tables through PostgREST (`/rest/v1`) and Storage (`/storage/v1`). Use the generated Supabase client in the app rather than maintaining a second custom REST server.

- **Auth/profile:** Supabase Auth signup/login/session; `profiles` select by ID and owner-only update.
- **Feed:** `GET posts` ordered by `created_at DESC, id DESC`; rely on RLS, not a client-side privacy filter. Fetch author profiles in one `IN` query, then request signed media URLs.
- **Publish/delete:** Storage upload followed by `posts`/`post_media` insert; delete own post row, then clean up its storage objects.
- **Follow graph:** insert a `pending` follow for private profiles, `accepted` for public profiles; owner accepts/rejects pending rows. Feed access checks accepted follows.
- **Engagement:** insert/delete `likes`; insert/select `comments`, gated on post visibility and `comments_enabled`.
- **Stories:** select only unexpired stories allowed by account privacy; schedule cleanup of expired rows and files.
- **DMs:** create a conversation and membership rows, then subscribe to `messages` filtered by conversation ID; RLS verifies membership.
- **Activity:** subscribe to `notifications` filtered by `recipient_id = auth.uid()`; trusted DB/Edge logic creates activity rows.

Recommended realtime subscriptions should be started only for the active screen/conversation and removed on unmount/auth change. Use database policies as the authority for all reads and writes.

## Feed paging, caching and media

- Replace the current 40-row first-page cap with keyset pagination. Keep the last `(created_at, id)` pair and request rows satisfying `created_at < cursor_time OR (created_at = cursor_time AND id < cursor_id)`, ordered by both columns descending. Avoid offset pagination as the feed grows.
- Add TanStack Query (or an equivalent cache) before expanding the screen: query keys include the authenticated user ID; cache pages; invalidate the feed/profile on post creation/deletion; optimistically update likes/saves only with rollback on server failure.
- Use small transformed thumbnails for grids and appropriately sized responsive variants in the feed. Keep native lazy-loading, request media only for near-viewport items, and avoid downloading full video files for Explore previews.
- Private Storage signed links are short-lived but are still bearer URLs until expiry. For strict immediate revocation, use an authenticated Edge Function/media proxy and appropriate `Cache-Control: private, no-store`; a browser cannot erase media already saved by a viewer.
- Add retry/backoff for transient network failures, a background upload state, image/video dimension and MIME validation, and cleanup for abandoned uploads.

## Suggested implementation structure

```text
src/
  app/                 # app shell, route guards, providers
  features/
    auth/              # signup/signin/recovery, onboarding, session hooks
    profiles/          # profile screen/editor, privacy controls
    feed/              # cursor queries, story bar, post cards, feed actions
    composer/          # picker/editor, upload queue, audience selection
    stories/           # viewer, playback, replies
    reels/             # vertical video feed and preloading
    explore/           # search and discovery grids
    social/            # follow requests, likes, comments, notifications
    messaging/         # inbox, conversations and message composer
  lib/                 # typed Supabase client, shared query/cache helpers
  components/          # buttons, dialogs, avatars, media primitives
  styles/              # design tokens, theme and responsive styles
supabase/
  migrations/          # SQL tables, indexes, RLS and storage policies
  functions/           # trusted workflows: follow approval, notifications, media proxy
```

Implement in this order: (1) auth/session and unique profile onboarding, (2) RLS-protected feed/create/delete and cursor pagination, (3) follows/private-account requests, (4) durable likes/comments, (5) stories, (6) explore/search, (7) notifications, (8) DMs/Reels and video processing. Add integration tests for RLS with at least anonymous, unrelated authenticated, accepted follower, pending follower, and owner identities before opening the deployment to users.
