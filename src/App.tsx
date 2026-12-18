import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import AuthDialog from './AuthDialog'
import {
  Bookmark,
  Camera,
  Check,
  Compass,
  Heart,
  Home,
  ImagePlus,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Search,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  LockKeyhole,
  Users,
  Globe2,
  UserRound,
  X,
} from 'lucide-react'
import { supabase } from './lib/supabase'
import './App.css'

type Post = {
  id: string
  username: string
  name: string
  avatar: string
  image: string
  caption: string
  location: string
  likes: number
  liked: boolean
  saved: boolean
  comments: string[]
  createdAt: string
  isMine?: boolean
  ownerId?: string
  mediaPath?: string
  visibility?: 'public' | 'followers' | 'private'
}

type NavItem = 'Home' | 'Explore' | 'Saved' | 'Profile'

const currentUser = {
  username: 'alexmorgan',
  name: 'Alex Morgan',
  avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
}

const starterPosts: Post[] = [
  {
    id: 'post-coast',
    username: 'maya.chen',
    name: 'Maya Chen',
    avatar: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=120&q=80',
    image: 'https://images.unsplash.com/photo-1473116763249-2faaef81ccda?auto=format&fit=crop&w=1400&q=85',
    caption: 'Took the long way home. Always take the long way home. 🌊',
    location: 'Big Sur, California',
    likes: 1284,
    liked: false,
    saved: false,
    comments: ['This is unreal ✨', 'Adding this to my list!'],
    createdAt: '2 hours ago',
  },
  {
    id: 'post-coffee',
    username: 'jonah.rivers',
    name: 'Jonah Rivers',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=120&q=80',
    image: 'https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=1400&q=85',
    caption: 'Slow mornings, good coffee, nowhere else to be.',
    location: 'Daybreak Coffee · Brooklyn',
    likes: 862,
    liked: true,
    saved: false,
    comments: ['The perfect kind of morning.'],
    createdAt: '4 hours ago',
  },
  {
    id: 'post-flowers',
    username: 'flora.studio',
    name: 'Flora Studio',
    avatar: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=120&q=80',
    image: 'https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=1400&q=85',
    caption: 'A little reminder to notice what is blooming around you. 🌼',
    location: 'Portland, Oregon',
    likes: 2341,
    liked: false,
    saved: true,
    comments: ['Need these on my desk!', 'So dreamy.'],
    createdAt: 'Yesterday',
  },
]

const stories = [
  { username: 'your story', avatar: currentUser.avatar, own: true },
  { username: 'maya.chen', avatar: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=120&q=80' },
  { username: 'jonah.rivers', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=120&q=80' },
  { username: 'flora.studio', avatar: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=120&q=80' },
  { username: 'noah.frames', avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=120&q=80' },
  { username: 'ella.sun', avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=120&q=80' },
]

const suggestions = [
  { username: 'noah.frames', name: 'Noah Williams', avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=120&q=80' },
  { username: 'ella.sun', name: 'Ella Sun', avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=120&q=80' },
  { username: 'studio.olive', name: 'Olive & Co.', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80' },
]

function readPosts(): Post[] {
  try {
    const stored = localStorage.getItem('pocketsocial.posts.v1')
    if (!stored) return starterPosts
    const parsed: unknown = JSON.parse(stored)
    return Array.isArray(parsed) ? (parsed as Post[]) : starterPosts
  } catch {
    return starterPosts
  }
}

function formatLikes(likes: number) {
  return new Intl.NumberFormat('en', { notation: likes > 9999 ? 'compact' : 'standard' }).format(likes)
}

async function loadSharedPosts(): Promise<Post[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('posts')
    .select('id, owner_id, caption, location, media_path, visibility, created_at')
    .order('created_at', { ascending: false })
    .limit(40)
  if (error) throw error

  const rows = data ?? []
  const ownerIds = [...new Set(rows.map((post) => post.owner_id))]
  const { data: profiles, error: profileError } = ownerIds.length
    ? await supabase.from('profiles').select('id, username, display_name, avatar_url').in('id', ownerIds)
    : { data: [], error: null }
  if (profileError) throw profileError
  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]))

  return Promise.all(rows.map(async (row) => {
    const profile = profileById.get(row.owner_id)
    const { data: signedMedia, error: mediaError } = await supabase!.storage
      .from('post-media')
      .createSignedUrl(row.media_path, 5 * 60)
    if (mediaError) throw mediaError
    return {
      id: row.id,
      ownerId: row.owner_id,
      mediaPath: row.media_path,
      visibility: row.visibility,
      username: profile?.username ?? 'member',
      name: profile?.display_name ?? 'Member',
      avatar: profile?.avatar_url ?? currentUser.avatar,
      image: signedMedia.signedUrl,
      caption: row.caption,
      location: row.location,
      likes: 0,
      liked: false,
      saved: false,
      comments: [],
      createdAt: new Date(row.created_at).toLocaleDateString(),
    }
  }))
}

function App() {
  const [posts, setPosts] = useState<Post[]>(readPosts)
  const [authUser, setAuthUser] = useState<{ id: string; email: string; name: string } | null>(null)
  const [isAuthDialogOpen, setIsAuthDialogOpen] = useState(!supabase)
  const [isAuthReady, setIsAuthReady] = useState(!supabase)
  const [activeNav, setActiveNav] = useState<NavItem>('Home')
  const [query, setQuery] = useState('')
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false)
  const [isComposerOpen, setIsComposerOpen] = useState(false)
  const [draftCaption, setDraftCaption] = useState('')
  const [draftImage, setDraftImage] = useState('')
  const [draftImageName, setDraftImageName] = useState('')
  const [isCompressing, setIsCompressing] = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)
  const [postVisibility, setPostVisibility] = useState<'public' | 'followers' | 'private'>('public')
  const [accountPrivacy, setAccountPrivacy] = useState<{ userId: string; isPrivate: boolean } | null>(null)
  const [openPostMenu, setOpenPostMenu] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({})
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({})
  const fileInputRef = useRef<HTMLInputElement>(null)
  const isPrivateAccount = Boolean(accountPrivacy && accountPrivacy.userId === authUser?.id && accountPrivacy.isPrivate)

  useEffect(() => {
    if (!supabase) return
    let active = true
    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error
      if (!active) return
      const user = data.session?.user
      setAuthUser(user ? {
        id: user.id,
        email: user.email ?? '',
        name: String(user.user_metadata.display_name ?? user.email?.split('@')[0] ?? 'Member'),
      } : null)
      setIsAuthDialogOpen(!user)
    }).catch((error: unknown) => {
      console.error('Could not check the current session:', error)
      if (active) {
        setIsAuthDialogOpen(true)
        setNotice('Could not check your sign-in session. Please try again.')
      }
    }).finally(() => {
      if (active) setIsAuthReady(true)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session?.user
      setAuthUser(user ? {
        id: user.id,
        email: user.email ?? '',
        name: String(user.user_metadata.display_name ?? user.email?.split('@')[0] ?? 'Member'),
      } : null)
      if (user) setIsAuthDialogOpen(false)
      else if (event === 'SIGNED_OUT' || event === 'INITIAL_SESSION') setIsAuthDialogOpen(true)
      if (event === 'SIGNED_IN') setActiveNav('Home')
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!supabase) return
    let active = true
    void loadSharedPosts().then((sharedPosts) => {
      if (active) setPosts([...sharedPosts, ...starterPosts])
    }).catch((error: unknown) => {
      console.error('Could not load shared posts:', error)
      if (active) setNotice('Could not load shared posts. Check your Supabase setup and policies.')
    })
    return () => { active = false }
  }, [authUser])

  useEffect(() => {
    if (!supabase || !authUser) {
      return
    }
    let active = true
    const fallbackUsername = `member_${authUser.id.slice(0, 8)}`
    const username = authUser.email.split('@')[0]?.replace(/[^a-zA-Z0-9._]/g, '').slice(0, 30) || fallbackUsername
    void (async () => {
      const { data: existing, error: lookupError } = await supabase!.from('profiles').select('id, is_private').eq('id', authUser.id).maybeSingle()
      if (lookupError) throw lookupError
      if (existing) {
        setAccountPrivacy({ userId: authUser.id, isPrivate: existing.is_private })
        return
      }
      const profile = { id: authUser.id, username, display_name: authUser.name }
      let { error } = await supabase!.from('profiles').upsert(profile, { onConflict: 'id', ignoreDuplicates: true })
      if (error) {
        const retry = await supabase!.from('profiles').upsert({ ...profile, username: fallbackUsername }, { onConflict: 'id', ignoreDuplicates: true })
        error = retry.error
      }
      if (error) throw error
      setAccountPrivacy({ userId: authUser.id, isPrivate: false })
    })().catch((error: unknown) => {
      console.error('Could not initialize profile:', error)
      if (active) setNotice('Profile setup failed. Apply the Supabase migration and try again.')
    })
    return () => { active = false }
  }, [authUser])

  useEffect(() => {
    if (supabase) return
    try {
      localStorage.setItem('pocketsocial.posts.v1', JSON.stringify(posts))
    } catch {
      console.warn('PocketSocial could not save posts. Browser storage may be full.')
    }
  }, [posts])

  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(''), 3500)
    return () => window.clearTimeout(timeout)
  }, [notice])

  const visiblePosts = useMemo(() => {
    let result = [...posts]
    if (activeNav === 'Saved') result = result.filter((post) => post.saved)
    if (activeNav === 'Profile') result = result.filter((post) => authUser ? post.ownerId === authUser.id : post.isMine)
    if (query.trim()) {
      const term = query.toLowerCase()
      result = result.filter((post) => `${post.username} ${post.name} ${post.caption} ${post.location}`.toLowerCase().includes(term))
    }
    return result
  }, [activeNav, authUser, posts, query])

  const activeUser = authUser ? {
    username: authUser.email.split('@')[0] || 'member',
    name: authUser.name,
    avatar: currentUser.avatar,
  } : currentUser

  const handleImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setNotice('Choose an image file to create a post.')
      return
    }
    if (file.size > 15 * 1024 * 1024) {
      setNotice('That image is too large. Choose a file under 15 MB.')
      return
    }

    setIsCompressing(true)
    setDraftImageName(file.name)
    try {
      const source = URL.createObjectURL(file)
      const image = new Image()
      image.src = source
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve()
        image.onerror = () => reject(new Error('Could not read this image.'))
      })
      const maxSide = 1440
      const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Image compression is not available in this browser.')
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      setDraftImage(canvas.toDataURL('image/jpeg', 0.78))
      URL.revokeObjectURL(source)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not load this image.')
      setDraftImageName('')
    } finally {
      setIsCompressing(false)
      event.target.value = ''
    }
  }

  const createPost = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draftImage) {
      setNotice('Add a photo before sharing your post.')
      return
    }
    if (supabase && !authUser) {
      setIsComposerOpen(false)
      setIsAuthDialogOpen(true)
      setNotice('Sign in to share a post with everyone.')
      return
    }
    setIsPublishing(true)
    let uploadedPath: string | null = null
    try {
      if (supabase && authUser) {
        const fallbackUsername = `member_${authUser.id.slice(0, 8)}`
        const username = authUser.email.split('@')[0]?.replace(/[^a-zA-Z0-9._]/g, '').slice(0, 30) || fallbackUsername
        let { error: profileError } = await supabase.from('profiles').upsert({ id: authUser.id, username, display_name: authUser.name }, { onConflict: 'id', ignoreDuplicates: true })
        if (profileError) {
          const retry = await supabase.from('profiles').upsert({ id: authUser.id, username: fallbackUsername, display_name: authUser.name }, { onConflict: 'id', ignoreDuplicates: true })
          profileError = retry.error
        }
        if (profileError) throw profileError
        const postId = crypto.randomUUID()
        const mediaBlob = await (await fetch(draftImage)).blob()
        uploadedPath = `${authUser.id}/${postId}.jpg`
        const { error: uploadError } = await supabase.storage.from('post-media').upload(uploadedPath, mediaBlob, { contentType: 'image/jpeg', upsert: false })
        if (uploadError) throw uploadError
        const { error: insertError } = await supabase.from('posts').insert({
          id: postId,
          owner_id: authUser.id,
          caption: draftCaption.trim(),
          location: 'Shared from your device',
          media_path: uploadedPath,
          visibility: postVisibility,
        })
        if (insertError) throw insertError
        const { error: mediaRecordError } = await supabase.from('post_media').insert({
          post_id: postId,
          owner_id: authUser.id,
          media_path: uploadedPath,
          media_type: 'image',
          position: 0,
        })
        if (mediaRecordError) {
          await supabase.from('posts').delete().eq('id', postId).eq('owner_id', authUser.id)
          throw mediaRecordError
        }
        const sharedPosts = await loadSharedPosts()
        setPosts([...sharedPosts, ...starterPosts])
      } else {
    const post: Post = {
      id: `post-${Date.now()}`,
      username: activeUser.username,
      name: activeUser.name,
      avatar: activeUser.avatar,
      image: draftImage,
      caption: draftCaption.trim(),
      location: 'Shared from your device',
      likes: 0,
      liked: false,
      saved: false,
      comments: [],
      createdAt: 'Just now',
      isMine: true,
      visibility: postVisibility,
    }
    setPosts((current) => [post, ...current])
      }
    setActiveNav('Home')
    setDraftCaption('')
    setDraftImage('')
    setDraftImageName('')
    setIsComposerOpen(false)
    setNotice(supabase ? 'Your post is shared with the selected audience.' : 'Your post is saved on this device only. Connect Supabase to share it.')
    } catch (error) {
      if (uploadedPath && supabase) await supabase.storage.from('post-media').remove([uploadedPath])
      console.error('Could not publish post:', error)
      setNotice(error instanceof Error ? `Could not publish post: ${error.message}` : 'Could not publish this post.')
    } finally {
      setIsPublishing(false)
    }
  }

  const deletePost = async (post: Post) => {
    if (!window.confirm('Delete this post? This cannot be undone.')) return
    if (supabase && post.ownerId) {
      const { error } = await supabase.from('posts').delete().eq('id', post.id).eq('owner_id', authUser?.id)
      if (error) {
        setNotice(`Could not delete post: ${error.message}`)
        return
      }
      if (post.mediaPath) {
        const { error: mediaError } = await supabase.storage.from('post-media').remove([post.mediaPath])
        if (mediaError) console.warn('Post deleted, but its media cleanup failed:', mediaError)
      }
      void loadSharedPosts().then((sharedPosts) => setPosts([...sharedPosts, ...starterPosts]))
    } else {
      setPosts((current) => current.filter((item) => item.id !== post.id))
    }
    setOpenPostMenu(null)
    setNotice('Post deleted.')
  }

  const updatePostVisibility = async (post: Post, visibility: 'public' | 'followers' | 'private') => {
    if (post.visibility === visibility) return
    if (supabase && post.ownerId) {
      const { error } = await supabase.from('posts').update({ visibility }).eq('id', post.id).eq('owner_id', authUser?.id)
      if (error) {
        setNotice(`Could not update post audience: ${error.message}`)
        return
      }
    }
    setPosts((current) => current.map((item) => item.id === post.id ? { ...item, visibility } : item))
    setOpenPostMenu(null)
    setNotice('Post audience updated.')
    if (supabase) void loadSharedPosts().then((sharedPosts) => setPosts([...sharedPosts, ...starterPosts]))
  }

  const toggleAccountPrivacy = async () => {
    if (!supabase || !authUser) {
      setNotice('Sign in and connect Supabase to change account privacy.')
      return
    }
    const nextValue = !isPrivateAccount
    const { error } = await supabase.from('profiles').update({ is_private: nextValue }).eq('id', authUser.id)
    if (error) {
      setNotice(`Could not update privacy: ${error.message}`)
      return
    }
    setAccountPrivacy({ userId: authUser.id, isPrivate: nextValue })
    setNotice(nextValue ? 'Private account enabled. New followers must be accepted in Supabase.' : 'Your account is public.')
    void loadSharedPosts().then((sharedPosts) => setPosts([...sharedPosts, ...starterPosts]))
  }

  const togglePost = (id: string, key: 'liked' | 'saved') => {
    setPosts((current) => current.map((post) => {
      if (post.id !== id) return post
      const nextValue = !post[key]
      return { ...post, [key]: nextValue, ...(key === 'liked' ? { likes: post.likes + (nextValue ? 1 : -1) } : {}) }
    }))
  }

  const addComment = (event: FormEvent<HTMLFormElement>, postId: string) => {
    event.preventDefault()
    const comment = commentDrafts[postId]?.trim()
    if (!comment) return
    setPosts((current) => current.map((post) => post.id === postId ? { ...post, comments: [...post.comments, comment] } : post))
    setCommentDrafts((current) => ({ ...current, [postId]: '' }))
    setOpenComments((current) => ({ ...current, [postId]: true }))
  }

  const startCreate = () => {
    setIsComposerOpen(true)
    window.setTimeout(() => fileInputRef.current?.focus(), 0)
  }

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut()
    setActiveNav('Home')
    setNotice('You are signed out. Your local demo posts are still on this device.')
  }

  const navItems: { label: NavItem; icon: typeof Home }[] = [
    { label: 'Home', icon: Home },
    { label: 'Explore', icon: Compass },
    { label: 'Saved', icon: Bookmark },
    { label: 'Profile', icon: UserRound },
  ]

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => setActiveNav('Home')} aria-label="PocketSocial home">
          <span className="brand-mark"><Sparkles size={20} /></span>
          <span>pocket<span className="brand-soft">social</span></span>
        </button>
        <div className="sidebar-search">
          <Search size={17} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search people, places..." aria-label="Search posts" />
          {query && <button aria-label="Clear search" onClick={() => setQuery('')}><X size={15} /></button>}
        </div>
        <nav className="main-nav" aria-label="Main navigation">
          {navItems.map(({ label, icon: Icon }) => (
            <button key={label} className={`nav-item ${activeNav === label ? 'active' : ''}`} onClick={() => setActiveNav(label)}>
              <Icon size={20} strokeWidth={activeNav === label ? 2.4 : 1.8} /><span>{label}</span>
              {label === 'Saved' && <span className="nav-count">{posts.filter((post) => post.saved).length}</span>}
            </button>
          ))}
          <button className="nav-item create-link" onClick={startCreate}><Plus size={20} /><span>Create post</span></button>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note"><span className="online-dot" />Your little corner of the internet</div>
          <button className="profile-switch" onClick={() => authUser ? setActiveNav('Profile') : setIsAuthDialogOpen(true)}>
            <img className="avatar" src={activeUser.avatar} alt="" />
            <span className="profile-switch-copy"><strong>{authUser ? activeUser.name : 'Sign in / Join'}</strong><small>{authUser ? `@${activeUser.username}` : 'Create your account'}</small></span>
            <MoreHorizontal size={19} />
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="mobile-header">
          {isMobileSearchOpen ? <div className="mobile-search"><Search size={17} /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search people, places..." aria-label="Search posts" /><button onClick={() => { setIsMobileSearchOpen(false); setQuery('') }} aria-label="Close search"><X size={17} /></button></div> : <><button className="brand" onClick={() => setActiveNav('Home')}><span className="brand-mark"><Sparkles size={18} /></span><span>pocket<span className="brand-soft">social</span></span></button><div className="mobile-header-actions"><button className="mobile-search-toggle" onClick={() => setIsMobileSearchOpen(true)} aria-label="Search"><Search size={19} /></button><button className="mobile-create" onClick={startCreate} aria-label="Create post"><Plus size={21} /></button></div></>}
        </header>

        <div className="feed-column">
          <section className="welcome-row">
            <div><p className="eyebrow">A softer kind of social</p><h1>{activeNav === 'Saved' ? 'Your collection' : activeNav === 'Profile' ? 'Your profile' : activeNav === 'Explore' ? 'Find your people' : 'A little inspiration'}</h1></div>
            <button className="round-icon" onClick={() => setNotice('You’re all caught up for now.')} aria-label="Notifications"><Heart size={19} /></button>
          </section>

          {activeNav === 'Home' && !query && <section className="stories-panel" aria-label="Stories">
            <div className="section-heading"><div><h2>Little moments</h2><p>Stories from your circle</p></div><button className="text-button" onClick={() => setNotice('You’ve seen all the latest stories.')}>See all</button></div>
            <div className="stories-list">
              {stories.map((story) => <button key={story.username} className="story" onClick={() => story.own ? startCreate() : setNotice(`Story from @${story.username} — coming soon.`)}>
                <span className={`story-ring ${story.own ? 'own-story' : ''}`}><img src={story.avatar} alt="" />{story.own && <span className="story-add"><Plus size={12} /></span>}</span>
                <span>{story.username}</span>
              </button>)}
            </div>
          </section>}

          {activeNav === 'Profile' && <section className="profile-card">
            <img className="profile-avatar" src={currentUser.avatar} alt="" />
            <div className="profile-info"><div><h2>{activeUser.name}</h2><span>@{activeUser.username}</span></div><p>Collecting small moments, one photo at a time. ☀️</p><div className="profile-stats"><span><b>{posts.filter((post) => authUser ? post.ownerId === authUser.id : post.isMine).length}</b> posts</span><span><b>—</b> followers</span><span><b>—</b> following</span></div>{supabase && authUser && <button className="privacy-toggle" onClick={() => void toggleAccountPrivacy()}>{isPrivateAccount ? <LockKeyhole size={14} /> : <Globe2 size={14} />}{isPrivateAccount ? 'Private account' : 'Public account'}<span>· Change</span></button>}</div>
            {authUser ? <button className="edit-profile" onClick={() => void signOut()}><Settings2 size={15} /> Log out</button> : <button className="edit-profile" onClick={() => setIsAuthDialogOpen(true)}><Settings2 size={15} /> Sign in</button>}
          </section>}

          {(activeNav === 'Explore' || activeNav === 'Saved') && <div className="feed-filter-note"><Sparkles size={16} />{activeNav === 'Explore' ? 'A few lovely finds from around your circle.' : 'Only the posts you’ve bookmarked live here.'}</div>}

          <div className="feed-heading"><div><h2>{activeNav === 'Saved' ? 'Saved for later' : activeNav === 'Profile' ? 'Your posts' : activeNav === 'Explore' ? 'Fresh finds' : 'Your feed'}</h2><span>{visiblePosts.length} {visiblePosts.length === 1 ? 'post' : 'posts'}</span></div><button className="sort-button" onClick={() => setNotice('Showing the newest posts first.')}><Sparkles size={15} /> For you</button></div>

          {visiblePosts.length ? <div className="post-list">{visiblePosts.map((post) => <article className="post-card" key={post.id}>
            <div className="post-header"><img className="avatar" src={post.avatar} alt="" /><div className="post-author"><strong>{post.username}</strong><span>{post.location}</span></div><span className="post-time">{post.createdAt}</span><div className="post-menu-wrap"><button className="icon-button more-button" aria-label="More post options" aria-expanded={openPostMenu === post.id} onClick={() => setOpenPostMenu((current) => current === post.id ? null : post.id)}><MoreHorizontal size={20} /></button>{openPostMenu === post.id && <div className="post-menu" role="menu">{(post.ownerId === authUser?.id || (!supabase && post.isMine)) ? <><span className="post-menu-label">Who can see it?</span>{([{ value: 'public', label: 'Everyone', icon: Globe2 }, { value: 'followers', label: 'Followers', icon: Users }, { value: 'private', label: 'Only me', icon: LockKeyhole }] as const).map(({ value, label, icon: AudienceIcon }) => <button className="audience-option" role="menuitem" key={value} onClick={() => void updatePostVisibility(post, value)}><AudienceIcon size={14} />{label}{post.visibility === value && <Check size={14} />}</button>)}<button className="delete-option" role="menuitem" onClick={() => void deletePost(post)}><Trash2 size={15} /> Delete post</button></> : <span>{post.visibility === 'followers' ? <Users size={14} /> : post.visibility === 'private' ? <LockKeyhole size={14} /> : <Globe2 size={14} />}{post.visibility ?? 'Public'}</span>}</div>}</div></div>
            <div className="post-image-wrap"><img className="post-image" src={post.image} alt={`Photo shared by ${post.name}`} loading="lazy" onDoubleClick={() => !post.liked && togglePost(post.id, 'liked')} /><button className={`image-heart ${post.liked ? 'is-liked' : ''}`} onClick={() => togglePost(post.id, 'liked')} aria-label={post.liked ? 'Unlike post' : 'Like post'}><Heart size={31} fill={post.liked ? 'currentColor' : 'none'} /></button></div>
            <div className="post-actions"><div className="action-group"><button className={`icon-button ${post.liked ? 'liked' : ''}`} onClick={() => togglePost(post.id, 'liked')} aria-label={post.liked ? 'Unlike post' : 'Like post'}><Heart size={22} fill={post.liked ? 'currentColor' : 'none'} /></button><button className="icon-button" onClick={() => setOpenComments((current) => ({ ...current, [post.id]: !current[post.id] }))} aria-label="Show comments"><MessageCircle size={21} /></button><button className="icon-button" onClick={() => setNotice('Sharing links will be available when accounts are connected.')} aria-label="Share post"><Send size={20} /></button></div><button className={`icon-button ${post.saved ? 'saved' : ''}`} onClick={() => togglePost(post.id, 'saved')} aria-label={post.saved ? 'Remove bookmark' : 'Save post'}><Bookmark size={21} fill={post.saved ? 'currentColor' : 'none'} /></button></div>
            <div className="post-copy"><strong className="like-count">{formatLikes(post.likes)} appreciations</strong><p><strong>{post.username}</strong>{post.caption && <> {post.caption}</>}</p>{post.comments.length > 0 && <button className="comments-link" onClick={() => setOpenComments((current) => ({ ...current, [post.id]: !current[post.id] }))}>{openComments[post.id] ? 'Hide' : 'View'} all {post.comments.length} {post.comments.length === 1 ? 'comment' : 'comments'}</button>}</div>
            {openComments[post.id] && <div className="comments-list">{post.comments.map((comment, index) => <p key={`${post.id}-${index}`}><strong>{index === 0 ? 'friend' : 'you'}</strong> {comment}</p>)}</div>}
            <form className="comment-form" onSubmit={(event) => addComment(event, post.id)}><input aria-label="Add a comment" placeholder="Leave a kind comment..." value={commentDrafts[post.id] ?? ''} onChange={(event) => setCommentDrafts((current) => ({ ...current, [post.id]: event.target.value }))} /><button type="submit" disabled={!commentDrafts[post.id]?.trim()}>Post</button></form>
          </article>)}</div> : <div className="empty-state"><div className="empty-icon"><Camera size={24} /></div><h3>{query ? 'No moments found' : activeNav === 'Saved' ? 'Nothing saved just yet' : activeNav === 'Profile' ? 'Your story starts here' : 'A little quiet in here'}</h3><p>{query ? 'Try another search — your next favorite might be one word away.' : 'Share a photo or explore your circle to get things started.'}</p><button className="primary-button" onClick={startCreate}><Plus size={17} /> Create a post</button></div>}
        </div>
      </main>

      <aside className="right-rail">
        <div className="rail-topline"><span><span className="live-dot" /> Your space, your pace</span>{authUser ? <button className="account-link" onClick={() => void signOut()}>Log out</button> : <button className="account-link" onClick={() => setIsAuthDialogOpen(true)}>Log in / Sign up</button>}</div>
        <div className="mini-profile"><div className="mini-profile-main"><img className="avatar avatar-large" src={activeUser.avatar} alt="" /><div><strong>{activeUser.username}</strong><span>{activeUser.name}</span></div></div><button onClick={() => authUser ? setActiveNav('Profile') : setIsAuthDialogOpen(true)}>{authUser ? 'View profile' : 'Join free'}</button></div>
        <section className="suggestions"><div className="section-heading"><div><h2>People to know</h2><p>Picked for your little corner</p></div><button className="text-button" onClick={() => setNotice('You’re all caught up on suggestions.')}>See all</button></div>{suggestions.map((person, index) => <div className="suggestion-row" key={person.username}><img className="avatar" src={person.avatar} alt="" /><div className="suggestion-copy"><strong>{person.username}</strong><span>{index === 0 ? 'Into the outdoors' : index === 1 ? 'Followed by Maya' : 'Creative studio'}</span></div><button className="follow-button" onClick={(event) => { event.currentTarget.textContent = event.currentTarget.textContent === 'Follow' ? 'Following' : 'Follow' }}>Follow</button></div>)}</section>
        <section className="rail-prompt"><div className="prompt-sparkle"><Sparkles size={17} /></div><span className="eyebrow">A friendly reminder</span><p>Be here for the moments, not just the scroll.</p><span className="prompt-signature">— pocket thoughts</span></section>
        <div className="rail-footer"><span>Made for your inner circle</span><span>About · Privacy · Guidelines</span><span>© 2026 PocketSocial</span></div>
      </aside>

      <nav className="mobile-nav" aria-label="Mobile navigation">{navItems.slice(0, 2).map(({ label, icon: Icon }) => <button key={label} className={activeNav === label ? 'active' : ''} onClick={() => setActiveNav(label)} aria-label={label}><Icon size={21} /></button>)}<button className="mobile-nav-create" onClick={startCreate} aria-label="Create post"><Plus size={22} /></button>{navItems.slice(2).map(({ label, icon: Icon }) => <button key={label} className={activeNav === label ? 'active' : ''} onClick={() => label === 'Profile' && !authUser ? setIsAuthDialogOpen(true) : setActiveNav(label)} aria-label={label}><Icon size={21} /></button>)}</nav>

      {notice && <div className="toast" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss message"><X size={15} /></button></div>}

      {isComposerOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsComposerOpen(false) }}>
        <section className="composer-modal" role="dialog" aria-modal="true" aria-labelledby="composer-title"><header><div><span className="eyebrow">Make it a moment</span><h2 id="composer-title">Create a post</h2></div><button className="icon-button" onClick={() => setIsComposerOpen(false)} aria-label="Close composer"><X size={20} /></button></header>
          <form onSubmit={createPost}><button type="button" className={`upload-zone ${draftImage ? 'has-image' : ''}`} onClick={() => fileInputRef.current?.click()}>{draftImage ? <><img src={draftImage} alt="Selected post preview" /><span className="change-photo"><ImagePlus size={16} /> Change photo</span></> : <><span className="upload-icon"><ImagePlus size={22} /></span><strong>{isCompressing ? 'Preparing your photo...' : 'Choose a photo'}</strong><span>JPG, PNG, GIF or WEBP · up to 15 MB</span><span className="upload-cta">Browse files</span></>}</button>
            <input ref={fileInputRef} className="visually-hidden" type="file" accept="image/*" onChange={handleImageChange} />
            {draftImageName && <span className="file-name">{draftImageName} · optimized for sharing</span>}
            <label className="caption-label" htmlFor="caption">Add a caption</label><textarea id="caption" value={draftCaption} onChange={(event) => setDraftCaption(event.target.value)} placeholder="What would you like to remember about this?" maxLength={500} rows={4} />
            <div className="composer-audience"><label htmlFor="post-visibility">Who can see this post?</label><select id="post-visibility" value={postVisibility} onChange={(event) => setPostVisibility(event.target.value as 'public' | 'followers' | 'private')}><option value="public">Everyone · Public</option><option value="followers">Accepted followers</option><option value="private">Only me</option></select></div>
            <div className="composer-hint"><span>{supabase ? (authUser ? 'Media is stored privately and access follows your audience setting.' : 'Sign in is required to publish a shared post.') : 'Local demo mode: only this browser can see your post.'}</span><span>{draftCaption.length}/500</span></div>
            <button className="primary-button share-button" type="submit" disabled={!draftImage || isCompressing || isPublishing}><Plus size={17} /> {isPublishing ? 'Sharing…' : 'Share post'}</button>
          </form>
        </section>
      </div>}
      {isAuthDialogOpen && isAuthReady && <AuthDialog onClose={() => setIsAuthDialogOpen(false)} onContinueAsGuest={() => setIsAuthDialogOpen(false)} />}
    </div>
  )
}

export default App
