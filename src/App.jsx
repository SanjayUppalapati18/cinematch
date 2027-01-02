import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import AuthScreen from './components/AuthScreen.jsx'
import { founderProfiles } from './config/socialLinks.js'
import { supabase, supabaseConfigured } from './lib/supabase.js'

const IMAGE_BASE = 'https://image.tmdb.org/t/p'
const moods = [
  { name: 'Mind-bending', icon: '◉', genres: [878, 9648] },
  { name: 'Emotional', icon: '♡', genres: [18, 10749] },
  { name: 'Adrenaline', icon: '↗', genres: [28, 53] },
  { name: 'Psychological', icon: '◌', genres: [53, 9648] },
  { name: 'Romantic', icon: '✳', genres: [10749] },
  { name: 'Feel-good', icon: '☼', genres: [35, 10751] },
]
const genres = [
  { id: '', name: 'All genres' },
  { id: 28, name: 'Action' },
  { id: 12, name: 'Adventure' },
  { id: 16, name: 'Animation' },
  { id: 35, name: 'Comedy' },
  { id: 80, name: 'Crime' },
  { id: 99, name: 'Documentary' },
  { id: 18, name: 'Drama' },
  { id: 14, name: 'Fantasy' },
  { id: 27, name: 'Horror' },
  { id: 9648, name: 'Mystery' },
  { id: 10749, name: 'Romance' },
  { id: 878, name: 'Science Fiction' },
  { id: 53, name: 'Thriller' },
]
const languages = [
  { id: '', name: 'Any language' },
  { id: 'en', name: 'English' },
  { id: 'hi', name: 'Hindi' },
  { id: 'te', name: 'Telugu' },
  { id: 'ta', name: 'Tamil' },
  { id: 'ml', name: 'Malayalam' },
  { id: 'kn', name: 'Kannada' },
  { id: 'bn', name: 'Bengali' },
  { id: 'mr', name: 'Marathi' },
  { id: 'pa', name: 'Punjabi' },
  { id: 'es', name: 'Spanish' },
  { id: 'ko', name: 'Korean' },
  { id: 'ja', name: 'Japanese' },
  { id: 'zh', name: 'Chinese' },
  { id: 'fr', name: 'French' },
  { id: 'ar', name: 'Arabic' },
  { id: 'pt', name: 'Portuguese' },
  { id: 'de', name: 'German' },
  { id: 'tr', name: 'Turkish' },
  { id: 'it', name: 'Italian' },
  { id: 'th', name: 'Thai' },
  { id: 'id', name: 'Indonesian' },
  { id: 'ru', name: 'Russian' },
]

async function getMovies(path, params = {}, signal) {
  const query = new URLSearchParams({ path, ...params })
  const response = await fetch(`/api/tmdb?${query}`, { signal })
  const data = await response.json()
  if (!response.ok) {
    throw new Error(data.status_message || data.error || 'Could not load movies. Please try again.')
  }
  return data
}

function yearOf(movie) {
  return movie.release_date?.slice(0, 4) || '—'
}

async function saveMovieRecord(userId, movie, remove) {
  if (!supabase) throw new Error('Supabase is not configured.')
  if (remove) {
    const { error } = await supabase
      .from('watchlist')
      .delete()
      .eq('user_id', userId)
      .eq('movie_id', movie.id)
    if (error) throw error
    return
  }

  const { error } = await supabase
    .from('watchlist')
    .upsert(
      { user_id: userId, movie_id: movie.id, movie_data: movie },
      { onConflict: 'user_id,movie_id' },
    )
  if (error) throw error
}

function App() {
  const [page, setPage] = useState('home')
  const [trending, setTrending] = useState([])
  const [popular, setPopular] = useState([])
  const [results, setResults] = useState([])
  const [watchlist, setWatchlist] = useState([])
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(supabaseConfigured)
  const [authMode, setAuthMode] = useState('login')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const [authReturnPage, setAuthReturnPage] = useState('home')
  const [pendingMovie, setPendingMovie] = useState(null)
  const [watchlistLoading, setWatchlistLoading] = useState(false)
  const [watchlistError, setWatchlistError] = useState('')
  const [watchlistRevision, setWatchlistRevision] = useState(0)
  const [savingMovieId, setSavingMovieId] = useState(null)
  const [accountBusy, setAccountBusy] = useState(false)
  const [accountError, setAccountError] = useState('')
  const [signoutBusy, setSignoutBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [searchText, setSearchText] = useState('')
  const [selectedMood, setSelectedMood] = useState('')
  const [selectedGenre, setSelectedGenre] = useState('')
  const [runtime, setRuntime] = useState('any')
  const [selectedLanguage, setSelectedLanguage] = useState('')
  const [sort, setSort] = useState('popularity.desc')
  const [quickMode, setQuickMode] = useState(false)
  const [activeMovie, setActiveMovie] = useState(null)
  const [movieDetails, setMovieDetails] = useState(null)
  const [detailsError, setDetailsError] = useState('')
  const [rouletteSource, setRouletteSource] = useState('results')
  const [pickedMovie, setPickedMovie] = useState(null)
  const [loadingHome, setLoadingHome] = useState(true)
  const [loadingResults, setLoadingResults] = useState(false)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [error, setError] = useState('')
  const [homeError, setHomeError] = useState('')
  const headerSearchRef = useRef(null)
  const movieCloseRef = useRef(null)
  const user = session?.user || null
  const userId = user?.id
  const openSearch = useCallback(() => {
    setPage('search')
    window.requestAnimationFrame(() => document.querySelector('.large-search input')?.focus())
  }, [])
  const showHome = useCallback(() => {
    setPage('home')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const targetId = page === 'discover'
        ? 'discover'
        : page === 'search' || page === 'watchlist'
          ? 'catalog'
          : null
      const target = targetId ? document.getElementById(targetId) : null
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' })
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    })
    return () => window.cancelAnimationFrame(frame)
  }, [page])

  useEffect(() => {
    const focusSearch = (event) => {
      const activeElement = document.activeElement
      const isEditing = activeElement instanceof HTMLElement
        && (activeElement.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(activeElement.tagName))
      if (event.key !== '/' || event.altKey || event.ctrlKey || event.metaKey || isEditing) return
      event.preventDefault()
      if (window.matchMedia('(max-width: 820px)').matches) {
        openSearch()
      } else {
        headerSearchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [openSearch])

  useEffect(() => {
    if (!supabase) return undefined
    let active = true
    const loadSession = async () => {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession()
        if (!active) return
        if (sessionError) setAuthError(sessionError.message)
        setSession(data.session)
      } catch {
        if (active) setAuthError('Could not restore your sign-in session. Please try again.')
      } finally {
        if (active) setAuthLoading(false)
      }
    }
    loadSession()
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      if (event === 'PASSWORD_RECOVERY') {
        setAuthMode('reset')
        setAuthNotice('')
        setAuthError('')
        setPage('auth')
      }
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    let active = true
    const loadWatchlist = async () => {
      if (!userId || !supabase) {
        setWatchlist([])
        setWatchlistLoading(false)
        return
      }

      setWatchlist([])
      setWatchlistLoading(true)
      setWatchlistError('')
      try {
        const { data, error: loadError } = await supabase
          .from('watchlist')
          .select('movie_data')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
        if (loadError) throw loadError
        if (active) setWatchlist((data || []).map((row) => row.movie_data))
      } catch (loadError) {
        if (active) setWatchlistError(loadError.message || 'Could not load your watchlist.')
      } finally {
        if (active) setWatchlistLoading(false)
      }
    }
    loadWatchlist()
    return () => { active = false }
  }, [userId, watchlistRevision])

  useEffect(() => {
    let active = true
    Promise.all([
      getMovies('/trending/movie/week'),
      getMovies('/movie/popular'),
    ])
      .then(([trendingData, popularData]) => {
        if (!active) return
        setTrending(trendingData.results || [])
        setPopular(popularData.results || [])
      })
      .catch((requestError) => {
        if (active) setHomeError(requestError.message)
      })
      .finally(() => {
        if (active) setLoadingHome(false)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(searchText.trim()), 350)
    return () => window.clearTimeout(timer)
  }, [searchText])

  useEffect(() => {
    if (page !== 'discover' && page !== 'search') return undefined
    if (page === 'search' && !query) return undefined

    const controller = new AbortController()
    const load = async () => {
      setLoadingResults(true)
      setError('')
      setPickedMovie(null)
      try {
        let data
        if (page === 'search') {
          data = await getMovies('/search/movie', { query }, controller.signal)
        } else {
          const params = {
            sort_by: sort,
            include_adult: 'false',
            'vote_count.gte': '50',
          }
          const mood = moods.find((item) => item.name === selectedMood)
          if (mood?.genres.length) {
            const additionalGenre = selectedGenre && !mood.genres.includes(Number(selectedGenre))
              ? `,${selectedGenre}`
              : ''
            params.with_genres = `${mood.genres.join('|')}${additionalGenre}`
          } else if (selectedGenre) {
            params.with_genres = selectedGenre
          }
          if (runtime === 'short') params['with_runtime.lte'] = '119'
          if (runtime === 'long') {
            params['with_runtime.gte'] = '120'
            params['with_runtime.lte'] = '180'
          }
          if (selectedLanguage) params.with_original_language = selectedLanguage
          data = await getMovies('/discover/movie', params, controller.signal)
        }
        setResults(data.results || [])
      } catch (requestError) {
        if (requestError.name !== 'AbortError') {
          setResults([])
          setError(requestError.message)
        }
      } finally {
        if (!controller.signal.aborted) setLoadingResults(false)
      }
    }
    load()
    return () => controller.abort()
  }, [page, query, selectedMood, selectedGenre, runtime, selectedLanguage, sort])

  useEffect(() => {
    if (!activeMovie) return undefined
    const controller = new AbortController()
    const loadDetails = async () => {
      setDetailsLoading(true)
      setDetailsError('')
      try {
        const details = await getMovies(`/movie/${activeMovie.id}`, {}, controller.signal)
        setMovieDetails(details)
      } catch (requestError) {
        if (requestError.name !== 'AbortError') {
          setDetailsError(requestError.message || 'Movie details could not be loaded.')
        }
      } finally {
        if (!controller.signal.aborted) setDetailsLoading(false)
      }
    }
    loadDetails()
    return () => controller.abort()
  }, [activeMovie])

  useEffect(() => {
    if (!activeMovie) return undefined
    const previousFocus = document.activeElement
    movieCloseRef.current?.focus()
    const handleDialogKeys = (event) => {
      if (event.key === 'Escape') {
        setActiveMovie(null)
        return
      }
      if (event.key !== 'Tab') return

      const dialog = movieCloseRef.current?.closest('[role="dialog"]')
      const focusable = dialog?.querySelectorAll(
        'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      )
      if (!focusable?.length) {
        event.preventDefault()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', handleDialogKeys)
    return () => {
      window.removeEventListener('keydown', handleDialogKeys)
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus()
    }
  }, [activeMovie])

  const currentMovies = useMemo(() => {
    if (page === 'watchlist') return watchlist
    if (page === 'discover' || page === 'search') return results
    return trending
  }, [page, watchlist, results, trending])

  const openMovie = useCallback((movie) => {
    setError('')
    setDetailsError('')
    setActiveMovie(movie)
  }, [])

  const handleSaveMovie = async (movie, account = user, forceAdd = false) => {
    if (!account) {
      setAuthReturnPage(page)
      setAuthMode('login')
      setAuthNotice('Sign in to save films to your personal watchlist.')
      setAuthError('')
      setPendingMovie(movie)
      setActiveMovie(null)
      setPage('auth')
      return
    }

    const remove = !forceAdd && watchlist.some((item) => item.id === movie.id)
    setSavingMovieId(movie.id)
    setWatchlistError('')
    try {
      await saveMovieRecord(account.id, movie, remove)
      setWatchlist((saved) => (
        remove
          ? saved.filter((item) => item.id !== movie.id)
          : [movie, ...saved.filter((item) => item.id !== movie.id)]
      ))
      setWatchlistRevision((revision) => revision + 1)
    } catch (saveError) {
      setWatchlistError(saveError.message || 'Could not update your watchlist.')
    } finally {
      setSavingMovieId(null)
    }
  }

  const finishAuthentication = async (authenticatedSession) => {
    setSession(authenticatedSession)
    setAuthError('')
    if (pendingMovie) {
      try {
        await saveMovieRecord(authenticatedSession.user.id, pendingMovie, false)
        setWatchlist((saved) => [pendingMovie, ...saved.filter((item) => item.id !== pendingMovie.id)])
        setWatchlistRevision((revision) => revision + 1)
      } catch (saveError) {
        setWatchlistError(saveError.message || 'Signed in, but the movie could not be saved.')
      }
      setPendingMovie(null)
    }
    setPage(authReturnPage)
  }

  const handleAuthSubmit = async ({ email, password }) => {
    if (!supabase) return
    setAuthBusy(true)
    setAuthError('')
    setAuthNotice('')
    try {
      if (authMode === 'login') {
        const { data, error: loginError } = await supabase.auth.signInWithPassword({ email, password })
        if (loginError) throw loginError
        await finishAuthentication(data.session)
      } else if (authMode === 'signup') {
        const { data, error: signupError } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        })
        if (signupError) throw signupError
        if (data.session) {
          await finishAuthentication(data.session)
        } else {
          setAuthNotice('Check your email for a confirmation link to finish creating your account.')
        }
      } else if (authMode === 'forgot') {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        })
        if (resetError) throw resetError
        setAuthNotice('If an account exists for that email, a password reset link is on its way.')
      } else if (authMode === 'reset') {
        const { error: updateError } = await supabase.auth.updateUser({ password })
        if (updateError) throw updateError
        setAuthNotice('Your password has been updated.')
        setAuthMode('login')
      }
    } catch (requestError) {
      setAuthError(requestError.message || 'Authentication failed. Please try again.')
    } finally {
      setAuthBusy(false)
    }
  }

  const handleSignOut = async () => {
    if (!supabase) return
    setSignoutBusy(true)
    setAuthError('')
    try {
      const { error: signoutError } = await supabase.auth.signOut()
      if (signoutError) throw signoutError
      setSession(null)
      setWatchlist([])
      setPage('home')
    } catch (signoutError) {
      setAuthError(signoutError.message || 'Could not sign out. Please try again.')
    } finally {
      setSignoutBusy(false)
    }
  }

  const handleDeleteAccount = async () => {
    if (!user || !session?.access_token) return
    if (!window.confirm('Delete your CineMatch account and its watchlist? This cannot be undone.')) return
    setAccountBusy(true)
    setAccountError('')
    setAuthError('')
    try {
      const response = await fetch('/api/delete-account', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not delete your account.')
      const { error: signoutError } = await supabase.auth.signOut({ scope: 'local' })
      setSession(null)
      setWatchlist([])
      setPage('home')
      if (signoutError) {
        setAuthError('Your account was deleted, but this browser could not clear its saved session. Close this tab to finish signing out.')
      }
    } catch (deleteError) {
      setAccountError(deleteError.message || 'Could not delete your account. Please try again.')
    } finally {
      setAccountBusy(false)
    }
  }

  const openWatchlist = () => {
    if (user) {
      setPage('watchlist')
      return
    }
    setAuthReturnPage('watchlist')
    setAuthMode('login')
    setAuthNotice('Sign in to view your personal watchlist.')
    setAuthError('')
    setActiveMovie(null)
    setPage('auth')
  }

  const openAuthentication = (mode) => {
    setAuthReturnPage(page)
    setAuthMode(mode)
    setAuthNotice('')
    setAuthError('')
    setActiveMovie(null)
    setPage('auth')
  }

  const pickMovie = () => {
    const pool = rouletteSource === 'watchlist'
      ? watchlist
      : quickMode ? results.slice(0, 3) : currentMovies
    if (!pool.length) return
    setPickedMovie(pool[Math.floor(Math.random() * pool.length)])
  }

  const showDiscover = () => {
    setQuickMode(false)
    setPage('discover')
  }

  const startQuickMatch = () => {
    setQuickMode(true)
    setSelectedGenre('')
    setSort('popularity.desc')
    setRouletteSource('results')
    setPickedMovie(null)
    setPage('discover')
  }

  const showSearch = (event) => {
    event.preventDefault()
    openSearch()
  }

  const activeIsSaved = activeMovie && watchlist.some((item) => item.id === activeMovie.id)
  const activeDetails = movieDetails?.id === activeMovie?.id ? movieDetails : null
  const displayedMovies = page === 'watchlist' ? watchlist : results

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="#home" onClick={showHome} aria-label="CineMatch home">
          <span className="brand-mark">C</span>
          <span>CINE<span className="brand-gold">MATCH</span></span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={page === 'home' ? 'nav-link active' : 'nav-link'} aria-current={page === 'home' ? 'page' : undefined} onClick={showHome}>Home</button>
          <button className={page === 'discover' ? 'nav-link active' : 'nav-link'} aria-current={page === 'discover' ? 'page' : undefined} onClick={showDiscover}>Discover</button>
          {user && <button className={page === 'watchlist' ? 'nav-link active' : 'nav-link'} aria-current={page === 'watchlist' ? 'page' : undefined} onClick={openWatchlist}>My watchlist <span className="nav-count">{watchlist.length}</span></button>}
          <div className="founder-links" role="group" aria-label="Founder profiles">
            <span className="founder-links-label">FOUNDER’S CORNER</span>
            {founderProfiles.map((profile) => (
              <a key={profile.name} href={profile.href} target="_blank" rel="noopener noreferrer" aria-label={`Founder on ${profile.name} (opens in a new tab)`}>
                {profile.name}<span aria-hidden="true">↗</span>
              </a>
            ))}
          </div>
        </nav>
        <form className="header-search" onSubmit={showSearch}>
          <span aria-hidden="true">⌕</span>
          <input
            ref={headerSearchRef}
            aria-label="Search movies"
            placeholder="Search movies..."
            value={searchText}
            onFocus={() => setPage('search')}
            onChange={(event) => {
              setSearchText(event.target.value)
              setPage('search')
            }}
          />
          <kbd>/</kbd>
        </form>
        <button className="mobile-search-trigger" onClick={openSearch} aria-label="Open movie search">⌕</button>
        {user
          ? <button className="mobile-watchlist" onClick={openWatchlist} aria-label={`Watchlist, ${watchlist.length} movies`}>♡ <span>{watchlist.length}</span></button>
          : null}
        <div className="account-nav">
          {authLoading
            ? <span className="nav-link">Restoring session…</span>
            : user
              ? <>
                <button className="nav-link account-link" onClick={() => setPage('account')}>Account</button>
                <button className="nav-link" onClick={handleSignOut} disabled={signoutBusy}>{signoutBusy ? 'Signing out…' : 'Sign out'}</button>
              </>
              : <>
                <button className="nav-link" onClick={() => openAuthentication('login')}>Log in</button>
                <button className="nav-link signup-link" onClick={() => openAuthentication('signup')}>Sign up</button>
              </>}
        </div>
      </header>

      <main>
        {authError && page !== 'auth' && <p className="status-message error-message global-error" role="alert">{authError}</p>}
        {page === 'auth' && (
          <AuthScreen
            mode={authMode}
            onModeChange={(mode) => {
              setAuthMode(mode)
              setAuthError('')
              setAuthNotice('')
            }}
            onSubmit={handleAuthSubmit}
            loading={authBusy}
            error={authError}
            notice={authNotice}
            configured={supabaseConfigured}
          />
        )}
        {page === 'account' && user && (
          <section className="account-page">
            <p className="eyebrow">YOUR CINEMATCH PROFILE</p>
            <h1>Account settings<span className="gold-dot">.</span></h1>
            <div className="account-card">
              <span className="account-avatar">{user.email?.slice(0, 1).toUpperCase() || 'C'}</span>
              <div><p className="account-label">Signed in as</p><p className="account-email">{user.email}</p><p className="account-date">Member since {user.created_at ? new Date(user.created_at).toLocaleDateString() : 'today'}</p></div>
            </div>
            {accountError && <p className="auth-message auth-error" role="alert">{accountError}</p>}
            <button className="button button-danger" onClick={handleDeleteAccount} disabled={accountBusy}>{accountBusy ? 'Deleting account…' : 'Delete account'}</button>
            <p className="account-warning">Deleting your account permanently removes your profile and saved watchlist.</p>
          </section>
        )}
        {(page === 'watchlist' || page === 'account') && !user && !authLoading && (
          <section className="auth-required">
            <p className="eyebrow">YOUR PRIVATE COLLECTION</p>
            <h1>{page === 'watchlist' ? 'Your watchlist is yours alone' : 'Your account is private'}<span className="gold-dot">.</span></h1>
            <p>Log in to view your CineMatch account and saved movies.</p>
            <button className="button button-gold" onClick={() => openAuthentication('login')}>Log in to continue <span>→</span></button>
          </section>
        )}
        {page === 'home' && (
          <>
            <section className="hero" id="home">
              <div className="hero-copy">
                <p className="eyebrow"><span className="eyebrow-line" /> YOUR NEXT FAVORITE FILM IS HERE</p>
                <h1>Choose a mood.<br />Find your <em>film.</em></h1>
                <p className="hero-description">Three real movie picks for tonight. Skip the endless scroll.</p>
                <div className="quick-match-start">
                  <p className="quick-match-prompt">WHAT SHOULD TONIGHT FEEL LIKE?</p>
                  <MoodPicker selectedMood={selectedMood} onSelect={setSelectedMood} compact />
                  <div className="quick-match-start-footer">
                    <div className="quick-runtime-control">
                      <span>TIME</span>
                      <RuntimePicker value={runtime} onChange={setRuntime} compact />
                    </div>
                    <LanguagePicker value={selectedLanguage} onChange={setSelectedLanguage} compact />
                  </div>
                  <button className="button button-gold quick-match-submit" onClick={startQuickMatch}>
                    {selectedMood ? 'Find my picks' : 'Surprise me'} <span>→</span>
                  </button>
                  <p className="quick-match-disclaimer">Mood matching is genre-based, not a verified film mood.</p>
                  <p className="quick-match-disclaimer">Language filters use original language; dubbing and subtitles may vary.</p>
                </div>
              </div>
              <div className="hero-art" aria-hidden="true">
                {trending.slice(0, 3).map((movie, index) => (
                  <div className={`hero-poster poster-${index + 1}`} key={movie.id}>
                    {movie.poster_path && <img src={`${IMAGE_BASE}/w500${movie.poster_path}`} alt="" />}
                  </div>
                ))}
                <div className="hero-orbit orbit-one" />
                <div className="hero-orbit orbit-two" />
                <div className="hero-stamp">YOUR<br /><span>NEXT</span><br />FILM</div>
              </div>
            </section>

            <section className="feature-strip" aria-label="CineMatch features">
              <div><span className="feature-icon">✦</span><span>Find by feeling</span></div>
              <div><span className="feature-icon">◷</span><span>Fit your evening</span></div>
              <div><span className="feature-icon">♡</span><span>Keep your favorites</span></div>
              <div><span className="feature-icon">↻</span><span>Let chance decide</span></div>
            </section>

            <section className="content-section" id="trending">
              <div className="section-heading">
                <div><p className="eyebrow">THE CROWD IS WATCHING</p><h2>Trending this week<span className="gold-dot">.</span></h2></div>
                <button className="text-link" onClick={showDiscover}>Discover more <span>→</span></button>
              </div>
              {homeError && <p className="status-message error-message" role="alert">{homeError}</p>}
              {watchlistError && <p className="status-message error-message" role="alert">{watchlistError}</p>}
              {loadingHome
                ? <MovieSkeleton />
                : trending.length
                  ? <MovieRail movies={trending.slice(0, 8)} onOpen={openMovie} onSave={handleSaveMovie} watchlist={watchlist} savingMovieId={savingMovieId} />
                  : <p className="empty-rail" role="status">Trending films aren’t available right now. Please try again soon.</p>}
            </section>

            <section className="content-section popular-section">
              <div className="section-heading">
                <div><p className="eyebrow">TIMELESS PICKS</p><h2>Popular right now<span className="gold-dot">.</span></h2></div>
                <button className="text-link" onClick={showDiscover}>See all films <span>→</span></button>
              </div>
              {loadingHome
                ? <MovieSkeleton />
                : popular.length
                  ? <MovieRail movies={popular.slice(0, 8)} onOpen={openMovie} onSave={handleSaveMovie} watchlist={watchlist} savingMovieId={savingMovieId} />
                  : <p className="empty-rail" role="status">Popular films aren’t available right now. Please try again soon.</p>}
            </section>

            <section className="mood-banner">
              <div><p className="eyebrow">LESS SCROLLING. BETTER MOVIE NIGHTS.</p><h2>Want to browse the whole catalog?</h2><p>Explore every match with genre and rating filters.</p></div>
              <button className="button button-outline" onClick={showDiscover}>Browse all films <span>↗</span></button>
            </section>
          </>
        )}

        {(page === 'discover' || page === 'search' || (page === 'watchlist' && user)) && (
          <section className="catalog-section" id={page === 'discover' ? 'discover' : 'catalog'}>
            <div className="catalog-intro">
              <p className="eyebrow">{page === 'watchlist' ? 'SAVED FOR A GOOD NIGHT' : page === 'search' ? 'FIND THAT FILM' : quickMode ? 'YOUR QUICK MATCH' : 'A WORLD OF STORIES'}</p>
              <h1>{page === 'watchlist'
                ? <>Your watchlist<span className="gold-dot">.</span></>
                : page === 'search'
                  ? <>Search films<span className="gold-dot">.</span></>
                  : quickMode
                    ? <>Your {selectedMood ? selectedMood.toLowerCase() : 'surprise'} picks<span className="gold-dot">.</span></>
                    : <>Find your <em>kind</em> of film<span className="gold-dot">.</span></>}</h1>
              <p>{page === 'watchlist'
                ? 'All the films you want to come back to.'
                : page === 'search'
                  ? 'Search the TMDB movie catalog by title.'
                  : quickMode
                    ? 'Three popular TMDB matches filtered by mood, runtime, and original language. Mood fit is approximate.'
                    : 'A few thoughtful filters. Your next great movie night.'}</p>
            </div>

            {page === 'discover' && (
              <>
                {quickMode ? (
                  <div className="quick-discovery-controls">
                    <div className="quick-discovery-moods">
                      <h2>What are you in the mood for?</h2>
                      <MoodPicker selectedMood={selectedMood} onSelect={setSelectedMood} compact />
                    </div>
                    <div className="quick-discovery-preferences">
                      <div className="quick-discovery-runtime">
                        <span>TIME</span>
                        <RuntimePicker value={runtime} onChange={setRuntime} compact />
                      </div>
                      <LanguagePicker value={selectedLanguage} onChange={setSelectedLanguage} compact />
                    </div>
                    <p className="quick-match-disclaimer">Mood matches use TMDB genres as an approximation.</p>
                    <p className="quick-match-disclaimer">Language filters use original language; subtitle/dub availability isn’t verified.</p>
                  </div>
                ) : (
                  <>
                    <div className="filter-block">
                      <div className="filter-label-row"><h2>Pick a mood</h2><span>These are genre-based suggestions, not verified film moods.</span></div>
                      <MoodPicker selectedMood={selectedMood} onSelect={setSelectedMood} />
                    </div>
                    <div className="filter-controls">
                      <label>Genre
                        <select value={selectedGenre} onChange={(event) => setSelectedGenre(event.target.value)}>
                          {genres.map((genre) => <option value={genre.id} key={genre.name}>{genre.name}</option>)}
                        </select>
                      </label>
                      <label>Runtime
                        <select value={runtime} onChange={(event) => setRuntime(event.target.value)}>
                          <option value="any">Any length</option><option value="short">Under 2 hours</option><option value="long">2–3 hours</option>
                        </select>
                      </label>
                      <label>Original language
                        <select value={selectedLanguage} onChange={(event) => setSelectedLanguage(event.target.value)}>
                          {languages.map((language) => <option value={language.id} key={language.id || 'any'}>{language.name}</option>)}
                        </select>
                      </label>
                      <label>Sort by
                        <select value={sort} onChange={(event) => setSort(event.target.value)}>
                          <option value="popularity.desc">Popularity</option><option value="vote_average.desc">Top rated</option>
                        </select>
                      </label>
                    </div>
                  </>
                )}
              </>
            )}

            {page === 'search' && (
              <form className="large-search" onSubmit={showSearch}>
                <span aria-hidden="true">⌕</span><input autoFocus aria-label="Search by movie title" placeholder="Try a title, like Dune..." value={searchText} onChange={(event) => setSearchText(event.target.value)} />
                {searchText && <button type="button" aria-label="Clear search" onClick={() => setSearchText('')}>×</button>}
              </form>
            )}

            {watchlistError && !activeMovie && <p className="status-message error-message" role="alert">{watchlistError}</p>}
            {page === 'watchlist' && watchlistLoading ? (
              <MovieSkeleton grid />
            ) : page === 'watchlist' && watchlist.length > 0 && <p className="list-count">{watchlist.length} {watchlist.length === 1 ? 'film' : 'films'} saved</p>}
            {page === 'watchlist' && watchlist.length === 0 ? (
              !watchlistLoading && !watchlistError && <div className="empty-state"><span className="empty-icon">♡</span><h2>Your list is waiting for a story.</h2><p>Save films as you browse and they'll be right here when movie night arrives.</p><button className="button button-gold" onClick={showDiscover}>Explore films <span>↗</span></button></div>
            ) : page === 'search' && !searchText.trim() ? (
              <div className="empty-state compact" role="status"><span className="empty-icon">⌕</span><h2>What are you in the mood to find?</h2><p>Start typing to search movies from TMDB.</p></div>
            ) : loadingResults || (page === 'search' && searchText.trim() !== query) ? (
              <MovieSkeleton grid count={quickMode ? 3 : undefined} />
            ) : error && page !== 'watchlist' ? (
              <div className="status-message error-message" role="alert">{error}</div>
            ) : displayedMovies.length ? (
              <>
                {quickMode && <div className="quick-results-heading">
                  <div><p className="eyebrow">THREE QUICK PICKS</p><h2>Start with these<span className="gold-dot">.</span></h2></div>
                  {results.length > 3 && <button className="text-link" onClick={() => setQuickMode(false)}>Browse all {results.length} matches <span>→</span></button>}
                </div>}
                <MovieGrid
                  movies={quickMode ? displayedMovies.slice(0, 3) : displayedMovies}
                  featuredMovieId={quickMode ? displayedMovies[0]?.id : undefined}
                  onOpen={openMovie}
                  onSave={handleSaveMovie}
                  watchlist={watchlist}
                  savingMovieId={savingMovieId}
                />
              </>
            ) : (
              <div className="empty-state compact" role="status"><span className="empty-icon">{page === 'watchlist' ? '♡' : '✳'}</span><h2>{page === 'watchlist' ? 'Your list is waiting for a story.' : 'No films found this time.'}</h2><p>{page === 'watchlist' ? 'Save a film to keep it close.' : 'Try a different title or adjust your filters.'}</p></div>
            )}

            {page !== 'watchlist' && !loadingResults && displayedMovies.length > 0 && (
              <section className="roulette-panel">
                <div><p className="eyebrow">{quickMode ? 'WANT ONE FINAL ANSWER?' : 'CAN’T PICK?'}</p><h2>{quickMode ? <>Let us pick for <em>you.</em></> : <>Leave it to <em>chance.</em></>}</h2><p>{quickMode ? 'We’ll choose from these three matches.' : 'Let the roulette choose from your list or these results.'}</p></div>
                <div className="roulette-action">
                  {!quickMode && <label className="roulette-select">Choose from
                    <select value={rouletteSource} onChange={(event) => setRouletteSource(event.target.value)}>
                      <option value="results">Current results</option><option value="watchlist">My watchlist</option>
                    </select>
                  </label>}
                  <button className="button button-gold" onClick={pickMovie} disabled={!currentMovies.length || (!quickMode && rouletteSource === 'watchlist' && watchlist.length === 0)}><span>↻</span> {quickMode ? 'Pick for me' : 'Spin the roulette'}</button>
                </div>
              </section>
            )}
            {page !== 'watchlist' && pickedMovie && <RouletteResult movie={pickedMovie} onOpen={openMovie} onPick={pickMovie} />}
          </section>
        )}
      </main>

      <footer className="site-footer"><a className="brand footer-brand" href="#home" onClick={showHome}><span className="brand-mark">C</span><span>CINE<span className="brand-gold">MATCH</span></span></a><p>For the love of a good story.</p><p className="tmdb-credit">Movie data provided by TMDB.</p></footer>

      {activeMovie && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setActiveMovie(null) }}>
          <section className="movie-modal" role="dialog" aria-modal="true" aria-label={`${activeMovie.title} details`}>
            <button ref={movieCloseRef} className="modal-close" onClick={() => setActiveMovie(null)} aria-label="Close details">×</button>
            <div className="modal-backdrop-image" style={{ backgroundImage: activeDetails?.backdrop_path ? `linear-gradient(90deg, #121211 6%, rgba(18,18,17,.86) 54%, rgba(18,18,17,.28)), url(${IMAGE_BASE}/w1280${activeDetails.backdrop_path})` : undefined }} />
            <div className="modal-content">
              <div className="modal-poster">{(activeDetails?.poster_path || activeMovie.poster_path) && <img src={`${IMAGE_BASE}/w500${activeDetails?.poster_path || activeMovie.poster_path}`} alt={`${activeMovie.title} poster`} />}</div>
              <div className="modal-copy">
                <p className="eyebrow">MOVIE DETAILS</p>
                <h2>{activeDetails?.title || activeMovie.title}</h2>
                <div className="modal-meta">
                  <span>{yearOf(activeDetails || activeMovie)}</span>
                  {activeDetails?.runtime > 0 && <span>{Math.floor(activeDetails.runtime / 60)}h {activeDetails.runtime % 60}m</span>}
                  {(activeDetails?.vote_average || activeMovie.vote_average) > 0 && <span className="rating">★ {(activeDetails?.vote_average || activeMovie.vote_average).toFixed(1)}</span>}
                </div>
                {activeDetails?.genres?.length > 0 && <div className="genre-tags">{activeDetails.genres.map((genre) => <span key={genre.id}>{genre.name}</span>)}</div>}
                <p className="modal-overview">{detailsError ? 'Movie details could not be loaded.' : detailsLoading || !activeDetails ? 'Loading movie details…' : activeDetails.overview || activeMovie.overview || 'No overview is available for this film.'}</p>
                {detailsError && <p className="inline-error" role="alert">{detailsError}</p>}
                {watchlistError && <p className="inline-error">{watchlistError}</p>}
                <button className={activeIsSaved ? 'button button-saved' : 'button button-gold'} onClick={() => handleSaveMovie(activeDetails || activeMovie)} disabled={savingMovieId === activeMovie.id}>{activeIsSaved ? '✓ In your watchlist' : '+ Add to watchlist'}</button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function MovieCard({ movie, onOpen, onSave, watchlist, index, savingMovieId, isFeatured = false }) {
  const saved = watchlist.some((item) => item.id === movie.id)
  return (
    <article className="movie-card">
      <button className="poster-button" onClick={() => onOpen(movie)} aria-label={`View ${movie.title} details`}>
        {movie.poster_path ? <img src={`${IMAGE_BASE}/w500${movie.poster_path}`} alt={`${movie.title} poster`} loading="lazy" /> : <span className="poster-placeholder">No poster<br />available</span>}
        <span className="poster-overlay"><span>View film <b>↗</b></span></span>
        {isFeatured && <span className="match-badge">POPULAR MATCH</span>}
      </button>
      <button className={saved ? 'save-button saved' : 'save-button'} onClick={() => onSave(movie)} disabled={savingMovieId === movie.id} aria-label={saved ? `Remove ${movie.title} from watchlist` : `Add ${movie.title} to watchlist`}>{saved ? '♥' : '♡'}</button>
      <div className="movie-info">
        <button className="movie-title" onClick={() => onOpen(movie)}>{movie.title}</button>
        <div className="movie-subline"><span>{yearOf(movie)}</span>{movie.vote_average > 0 && <span className="rating">★ {movie.vote_average.toFixed(1)}</span>}</div>
      </div>
      {index !== undefined && <span className="card-index">{String(index + 1).padStart(2, '0')}</span>}
    </article>
  )
}

function MovieRail({ movies, onOpen, onSave, watchlist, savingMovieId }) {
  return <div className="movie-rail">{movies.map((movie, index) => <MovieCard key={movie.id} movie={movie} index={index} onOpen={onOpen} onSave={onSave} watchlist={watchlist} savingMovieId={savingMovieId} />)}</div>
}

function MovieGrid({ movies, onOpen, onSave, watchlist, savingMovieId, featuredMovieId }) {
  return <div className={featuredMovieId ? 'movie-grid quick-pick-grid' : 'movie-grid'}>{movies.map((movie) => <MovieCard key={movie.id} movie={movie} onOpen={onOpen} onSave={onSave} watchlist={watchlist} savingMovieId={savingMovieId} isFeatured={movie.id === featuredMovieId} />)}</div>
}

function MovieSkeleton({ grid = false, count }) {
  return <div className={grid ? 'skeleton-grid' : 'skeleton-rail'} role="status" aria-live="polite" aria-busy="true" aria-label="Loading movies"><span className="sr-only">Loading movies…</span>{Array.from({ length: count ?? (grid ? 8 : 5) }, (_, index) => <div className="skeleton-card" key={index}><div /><span /><i /></div>)}</div>
}

function MoodPicker({ selectedMood, onSelect, compact = false }) {
  return (
    <div className={compact ? 'mood-picker mood-picker-compact' : 'mood-picker'} role="group" aria-label="Choose a movie mood">
      {moods.map((mood) => (
        <button
          type="button"
          key={mood.name}
          className={selectedMood === mood.name ? 'mood-option selected' : 'mood-option'}
          aria-pressed={selectedMood === mood.name}
          onClick={() => onSelect(selectedMood === mood.name ? '' : mood.name)}
        >
          <span aria-hidden="true">{mood.icon}</span>{mood.name}
        </button>
      ))}
    </div>
  )
}

function RuntimePicker({ value, onChange, compact = false }) {
  const options = [
    { value: 'any', label: 'Any' },
    { value: 'short', label: 'Under 2h' },
    { value: 'long', label: '2–3h' },
  ]
  return (
    <div className={compact ? 'runtime-picker runtime-picker-compact' : 'runtime-picker'} role="group" aria-label="Choose movie runtime">
      {options.map((option) => (
        <button
          type="button"
          key={option.value}
          className={value === option.value ? 'runtime-option selected' : 'runtime-option'}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function LanguagePicker({ value, onChange, compact = false }) {
  return (
    <label className={compact ? 'quick-language-control compact' : 'quick-language-control'}>
      <span>LANGUAGE</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {languages.map((language) => <option value={language.id} key={language.id || 'any'}>{language.name}</option>)}
      </select>
    </label>
  )
}

function RouletteResult({ movie, onOpen, onPick }) {
  return (
    <div className="roulette-result">
      <div className="roulette-poster">{movie.poster_path ? <img src={`${IMAGE_BASE}/w342${movie.poster_path}`} alt={`${movie.title} poster`} /> : <span>✦</span>}</div>
      <div className="roulette-copy"><p className="eyebrow">TONIGHT'S PICK</p><h3>{movie.title}</h3><p>{yearOf(movie)}{movie.vote_average > 0 ? ` · ★ ${movie.vote_average.toFixed(1)}` : ''}</p><div><button className="text-link" onClick={() => onOpen(movie)}>Movie details <span>↗</span></button><button className="text-link" onClick={onPick}>Pick again <span>↻</span></button></div></div>
    </div>
  )
}

export default App
