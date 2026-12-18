-- Shared posts with privacy enforced by Postgres RLS and a private media bucket.
-- Run in the Supabase SQL editor or apply with the Supabase CLI.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  display_name text not null default 'Member',
  avatar_url text,
  bio text not null default '',
  is_private boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-zA-Z0-9._]{3,30}$')
);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'accepted' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  constraint follows_not_self check (follower_id <> followed_id)
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  caption text not null default '' check (char_length(caption) <= 500),
  location text not null default '',
  media_path text not null,
  visibility text not null default 'public' check (visibility in ('public', 'followers', 'private')),
  comments_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  constraint posts_media_path_owner check (media_path like owner_id::text || '/%')
);

create table if not exists public.post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  media_path text not null unique,
  media_type text not null default 'image' check (media_type in ('image', 'video')),
  position smallint not null default 0 check (position >= 0),
  width integer,
  height integer,
  duration_ms integer,
  created_at timestamptz not null default now(),
  unique (post_id, position),
  constraint post_media_path_owner check (media_path like owner_id::text || '/%')
);

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  media_path text not null unique,
  media_type text not null default 'image' check (media_type in ('image', 'video')),
  caption text not null default '' check (char_length(caption) <= 500),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint stories_media_path_owner check (media_path like owner_id::text || '/%')
);

create table if not exists public.likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  is_group boolean not null default false,
  title text,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'admin')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (conversation_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  message_type text not null default 'text' check (message_type in ('text', 'image', 'voice', 'shared_post')),
  body text not null default '' check (char_length(body) <= 10000),
  media_path text,
  shared_post_id uuid references public.posts(id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  notification_type text not null check (notification_type in ('like', 'comment', 'follow', 'follow_request', 'mention')),
  post_id uuid references public.posts(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists posts_created_at_idx on public.posts (created_at desc, id desc);
create index if not exists posts_owner_created_at_idx on public.posts (owner_id, created_at desc);
create index if not exists follows_lookup_idx on public.follows (follower_id, followed_id, status);
create index if not exists post_media_post_position_idx on public.post_media (post_id, position);
create index if not exists stories_owner_expiry_idx on public.stories (owner_id, expires_at desc);
create index if not exists comments_post_created_idx on public.comments (post_id, created_at desc, id desc);
create index if not exists messages_conversation_created_idx on public.messages (conversation_id, created_at desc, id desc);
create index if not exists notifications_inbox_idx on public.notifications (recipient_id, created_at desc, id desc);

create or replace function public.is_conversation_member(target_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.conversation_members member
    where member.conversation_id = target_conversation and member.user_id = auth.uid()
  );
$$;

create or replace function public.can_view_post(post_owner uuid, post_visibility text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    auth.uid() = post_owner
    or (
      post_visibility <> 'private'
      and exists (
        select 1
        from public.profiles owner_profile
        where owner_profile.id = post_owner
          and (
            (post_visibility = 'public' and owner_profile.is_private = false)
            or exists (
              select 1
              from public.follows relationship
              where relationship.follower_id = auth.uid()
                and relationship.followed_id = post_owner
                and relationship.status = 'accepted'
            )
          )
      )
    );
$$;

alter table public.profiles enable row level security;
alter table public.follows enable row level security;
alter table public.posts enable row level security;
alter table public.post_media enable row level security;
alter table public.stories enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;

drop policy if exists "Profiles are viewable" on public.profiles;
create policy "Profiles are viewable" on public.profiles for select using (true);
drop policy if exists "Users create their profile" on public.profiles;
create policy "Users create their profile" on public.profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists "Users update their profile" on public.profiles;
create policy "Users update their profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Follow relationships are visible to participants" on public.follows;
create policy "Follow relationships are visible to participants" on public.follows for select to authenticated using (auth.uid() = follower_id or auth.uid() = followed_id);
drop policy if exists "Users request follows" on public.follows;
create policy "Users request follows" on public.follows for insert to authenticated with check (
  auth.uid() = follower_id and (
    status = 'pending' or exists (
      select 1 from public.profiles target_profile
      where target_profile.id = followed_id and target_profile.is_private = false
    )
  )
);
drop policy if exists "Profile owners approve follow requests" on public.follows;
create policy "Profile owners approve follow requests" on public.follows for update to authenticated
using (auth.uid() = followed_id and status = 'pending')
with check (auth.uid() = followed_id and status = 'accepted');
drop policy if exists "Users remove their follows" on public.follows;
create policy "Users remove their follows" on public.follows for delete to authenticated using (auth.uid() = follower_id);

drop policy if exists "Visible posts can be read" on public.posts;
create policy "Visible posts can be read" on public.posts for select using (public.can_view_post(owner_id, visibility));
drop policy if exists "Users create their own posts" on public.posts;
create policy "Users create their own posts" on public.posts for insert to authenticated with check (auth.uid() = owner_id);
drop policy if exists "Users update their own posts" on public.posts;
create policy "Users update their own posts" on public.posts for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
drop policy if exists "Users delete their own posts" on public.posts;
create policy "Users delete their own posts" on public.posts for delete to authenticated using (auth.uid() = owner_id);

drop policy if exists "Visible post media can be read" on public.post_media;
create policy "Visible post media can be read" on public.post_media for select using (
  exists (select 1 from public.posts post where post.id = post_id and public.can_view_post(post.owner_id, post.visibility))
);
drop policy if exists "Owners add post media" on public.post_media;
create policy "Owners add post media" on public.post_media for insert to authenticated with check (
  auth.uid() = owner_id and exists (select 1 from public.posts post where post.id = post_id and post.owner_id = auth.uid())
);
drop policy if exists "Owners delete post media records" on public.post_media;
create policy "Owners delete post media records" on public.post_media for delete to authenticated using (auth.uid() = owner_id);

drop policy if exists "Visible active stories can be read" on public.stories;
create policy "Visible active stories can be read" on public.stories for select using (
  expires_at > now() and (
    auth.uid() = owner_id or exists (
      select 1 from public.profiles owner_profile where owner_profile.id = owner_id
        and (owner_profile.is_private = false or exists (
          select 1 from public.follows relationship where relationship.follower_id = auth.uid()
            and relationship.followed_id = owner_id and relationship.status = 'accepted'
        ))
    )
  )
);
drop policy if exists "Owners create stories" on public.stories;
create policy "Owners create stories" on public.stories for insert to authenticated with check (auth.uid() = owner_id);
drop policy if exists "Owners delete stories" on public.stories;
create policy "Owners delete stories" on public.stories for delete to authenticated using (auth.uid() = owner_id);

drop policy if exists "Visible post likes can be read" on public.likes;
create policy "Visible post likes can be read" on public.likes for select using (
  exists (select 1 from public.posts post where post.id = post_id and public.can_view_post(post.owner_id, post.visibility))
);
drop policy if exists "Users like visible posts" on public.likes;
create policy "Users like visible posts" on public.likes for insert to authenticated with check (
  auth.uid() = user_id and exists (select 1 from public.posts post where post.id = post_id and public.can_view_post(post.owner_id, post.visibility))
);
drop policy if exists "Users remove their likes" on public.likes;
create policy "Users remove their likes" on public.likes for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Visible post comments can be read" on public.comments;
create policy "Visible post comments can be read" on public.comments for select using (
  exists (select 1 from public.posts post where post.id = post_id and post.comments_enabled and public.can_view_post(post.owner_id, post.visibility))
);
drop policy if exists "Users comment on visible posts" on public.comments;
create policy "Users comment on visible posts" on public.comments for insert to authenticated with check (
  auth.uid() = author_id and exists (select 1 from public.posts post where post.id = post_id and post.comments_enabled and public.can_view_post(post.owner_id, post.visibility))
);
drop policy if exists "Authors delete their comments" on public.comments;
create policy "Authors delete their comments" on public.comments for delete to authenticated using (auth.uid() = author_id);

drop policy if exists "Conversation members can read conversations" on public.conversations;
create policy "Conversation members can read conversations" on public.conversations for select to authenticated using (public.is_conversation_member(id));
drop policy if exists "Authenticated users create conversations" on public.conversations;
create policy "Authenticated users create conversations" on public.conversations for insert to authenticated with check (auth.uid() = created_by);
drop policy if exists "Conversation members can read membership" on public.conversation_members;
create policy "Conversation members can read membership" on public.conversation_members for select to authenticated using (public.is_conversation_member(conversation_id));
drop policy if exists "Conversation creators add initial members" on public.conversation_members;
create policy "Conversation creators add initial members" on public.conversation_members for insert to authenticated with check (
  exists (select 1 from public.conversations conversation where conversation.id = conversation_id and conversation.created_by = auth.uid())
);
drop policy if exists "Members can leave conversations" on public.conversation_members;
create policy "Members can leave conversations" on public.conversation_members for delete to authenticated using (auth.uid() = user_id);
drop policy if exists "Conversation members can read messages" on public.messages;
create policy "Conversation members can read messages" on public.messages for select to authenticated using (public.is_conversation_member(conversation_id));
drop policy if exists "Members can send messages" on public.messages;
create policy "Members can send messages" on public.messages for insert to authenticated with check (
  auth.uid() = sender_id and public.is_conversation_member(conversation_id)
);
drop policy if exists "Senders can update their messages" on public.messages;
create policy "Senders can update their messages" on public.messages for update to authenticated
using (auth.uid() = sender_id and public.is_conversation_member(conversation_id))
with check (auth.uid() = sender_id and public.is_conversation_member(conversation_id));
drop policy if exists "Recipients read their notifications" on public.notifications;
create policy "Recipients read their notifications" on public.notifications for select to authenticated using (auth.uid() = recipient_id);
drop policy if exists "Recipients update their notifications" on public.notifications;
create policy "Recipients update their notifications" on public.notifications for update to authenticated using (auth.uid() = recipient_id) with check (auth.uid() = recipient_id);

grant select on public.profiles, public.posts, public.post_media, public.stories to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant select, insert, delete on public.follows to authenticated;
grant update (status) on public.follows to authenticated;
grant insert, update, delete on public.posts to authenticated;
grant insert, delete on public.post_media, public.stories to authenticated;
grant select, insert, delete on public.likes to authenticated;
grant select, insert, delete on public.comments to authenticated;
grant select, insert on public.conversations, public.conversation_members to authenticated;
grant delete on public.conversation_members to authenticated;
grant select, insert, update on public.messages to authenticated;
grant select, update on public.notifications to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-media', 'post-media', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set public = false;

drop policy if exists "Owners upload post media" on storage.objects;
create policy "Owners upload post media" on storage.objects for insert to authenticated with check (
  bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists "Authorized viewers read post media" on storage.objects;
create policy "Authorized viewers read post media" on storage.objects for select using (
  bucket_id = 'post-media'
  and exists (
    select 1 from public.posts post
    where post.media_path = storage.objects.name
      and public.can_view_post(post.owner_id, post.visibility)
  )
  or bucket_id = 'post-media' and exists (
    select 1 from public.post_media media join public.posts post on post.id = media.post_id
    where media.media_path = storage.objects.name
      and public.can_view_post(post.owner_id, post.visibility)
  )
  or bucket_id = 'post-media' and exists (
    select 1 from public.stories story
    where story.media_path = storage.objects.name and story.expires_at > now()
      and (auth.uid() = story.owner_id or exists (
        select 1 from public.profiles owner_profile where owner_profile.id = story.owner_id
          and (owner_profile.is_private = false or exists (
            select 1 from public.follows relationship where relationship.follower_id = auth.uid()
              and relationship.followed_id = story.owner_id and relationship.status = 'accepted'
          ))
      ))
  )
);
drop policy if exists "Owners delete post media" on storage.objects;
create policy "Owners delete post media" on storage.objects for delete to authenticated using (
  bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text
);
