import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Eye, EyeOff, KeyRound, Sparkles, X } from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'

type AuthDialogProps = {
  onClose: () => void
  onContinueAsGuest: () => void
}

type AuthMode = 'login' | 'signup'

export default function AuthDialog({ onClose, onContinueAsGuest }: AuthDialogProps) {
  const [mode, setMode] = useState<AuthMode>('signup')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!isSupabaseConfigured || !supabase) {
      setError('Online accounts are not connected yet. Add your Supabase project URL and anon key to .env.local, then restart the app.')
      return
    }

    setBusy(true)
    try {
      if (mode === 'signup') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: name.trim() } },
        })
        if (authError) throw authError
        if (!data.session) {
          setMode('login')
          setPassword('')
          setMessage('Account created. Confirm your email, then log in with the same email and password.')
        } else {
          onClose()
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (authError) throw authError
        onClose()
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop auth-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="auth-close icon-button" onClick={onClose} aria-label="Close"><X size={20} /></button>
        <div className="auth-brand"><span className="brand-mark"><Sparkles size={20} /></span><span>pocket<span className="brand-soft">social</span></span></div>
        <div className="auth-intro">
          <span className="eyebrow">A softer kind of social</span>
          <h2 id="auth-title">{mode === 'signup' ? 'Come on in.' : 'Welcome back.'}</h2>
          <p>{mode === 'signup' ? 'Make a little space for the moments you want to keep.' : 'Your people and little moments are right here.'}</p>
        </div>
        <div className="auth-tabs" role="tablist" aria-label="Account options">
          <button role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'active' : ''} onClick={() => { setMode('signup'); setError(''); setMessage('') }}>Create account</button>
          <button role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError(''); setMessage('') }}>Log in</button>
        </div>
        <form className="auth-form" onSubmit={submit}>
          {mode === 'signup' && <label>Your name<input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="What should we call you?" required maxLength={60} /></label>}
          <label>Email address<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required /></label>
          <label>Password<div className="password-field"><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" required minLength={8} /><button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
          {error && <p className="auth-message error" role="alert">{error}</p>}
          {message && <p className="auth-message success" role="status">{message}</p>}
          <button className="primary-button auth-submit" type="submit" disabled={busy}>{busy ? 'One moment…' : mode === 'signup' ? 'Create my account' : 'Log in'}</button>
        </form>
        {!isSupabaseConfigured && <div className="auth-setup-note"><KeyRound size={15} /><span>Account creation needs Supabase setup. Until then, you can browse in local guest mode.</span></div>}
        <div className="auth-divider"><span>or</span></div>
        <button className="guest-button" onClick={onContinueAsGuest}><ArrowLeft size={15} /> Continue as a local guest</button>
        <p className="auth-privacy">Your uploaded photos stay in this browser in guest mode.</p>
      </section>
    </div>
  )
}
