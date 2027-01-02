import { useState } from 'react'

const modeCopy = {
  login: {
    eyebrow: 'WELCOME BACK',
    title: 'Your next film awaits.',
    description: 'Sign in to pick up where your next great movie night begins.',
    action: 'Sign in',
  },
  signup: {
    eyebrow: 'MAKE IT YOURS',
    title: 'Save a place for stories.',
    description: 'Create an account to keep your watchlist close wherever you watch.',
    action: 'Create account',
  },
  forgot: {
    eyebrow: 'ACCOUNT RECOVERY',
    title: 'A fresh start.',
    description: 'We’ll send a password reset link to the email on your account.',
    action: 'Send reset link',
  },
  reset: {
    eyebrow: 'CHOOSE A NEW PASSWORD',
    title: 'Back to movie night.',
    description: 'Set a new password for your CineMatch account.',
    action: 'Update password',
  },
}

function AuthScreen({ mode, onModeChange, onSubmit, loading, error, notice, configured }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [validationError, setValidationError] = useState('')
  const copy = modeCopy[mode]

  const changeMode = (nextMode) => {
    setValidationError('')
    onModeChange(nextMode)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setValidationError('')
    if (mode === 'signup' && password !== confirmPassword) {
      setValidationError('Those passwords do not match.')
      return
    }
    await onSubmit({ email, password })
  }

  return (
    <section className="auth-page">
      <div className="auth-art" aria-hidden="true">
        <div className="auth-orbit auth-orbit-one" />
        <div className="auth-orbit auth-orbit-two" />
        <span className="auth-film-mark">C</span>
        <p>Every great night<br />starts with a story.</p>
      </div>
      <section className="auth-card" aria-labelledby="auth-heading">
        <p className="eyebrow">{copy.eyebrow}</p>
        <h1 id="auth-heading">{copy.title}</h1>
        <p className="auth-description">{copy.description}</p>
        {!configured && <p className="auth-message auth-error" role="alert">Authentication isn’t configured yet. Add the Supabase URL and anon key to your environment to enable accounts.</p>}
        {notice && <p className="auth-message auth-success" role="status">{notice}</p>}
        {(error || validationError) && <p className="auth-message auth-error" role="alert">{validationError || error}</p>}
        <form className="auth-form" onSubmit={handleSubmit} aria-busy={loading}>
          {mode !== 'reset' && (
            <label>Email address
              <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
            </label>
          )}
          {(mode === 'login' || mode === 'signup' || mode === 'reset') && (
            <label>{mode === 'reset' ? 'New password' : 'Password'}
              <input
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                minLength={mode === 'login' ? undefined : 8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
              />
            </label>
          )}
          {mode === 'signup' && (
            <label>Confirm password
              <input type="password" autoComplete="new-password" required minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Enter your password again" />
            </label>
          )}
          <button className="button button-gold auth-submit" type="submit" disabled={loading || !configured}>
            {loading ? 'Please wait…' : copy.action}<span aria-hidden="true">→</span>
          </button>
        </form>
        <div className="auth-switches">
          {mode === 'login' && (
            <>
              <button type="button" onClick={() => changeMode('forgot')}>Forgot password?</button>
              <p>New to CineMatch? <button type="button" onClick={() => changeMode('signup')}>Create an account</button></p>
            </>
          )}
          {mode === 'signup' && <p>Already have an account? <button type="button" onClick={() => changeMode('login')}>Sign in</button></p>}
          {(mode === 'forgot' || mode === 'reset') && <p><button type="button" onClick={() => changeMode('login')}>← Back to sign in</button></p>}
        </div>
        <p className="auth-footnote">Your watchlist is private to your account.</p>
      </section>
    </section>
  )
}

export default AuthScreen
