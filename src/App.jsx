import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import './App.css'
import AuthScreen from './components/AuthScreen.jsx'
import DiscoveryHero from './components/DiscoveryHero.jsx'
import { DiscoveryPreferences, GenreSelect, LanguageSelect, MoodPicker } from './components/DiscoveryControls.jsx'
import { founderProfiles } from './config/socialLinks.js'
import { buildDiscoveryParams, genres as genreCatalog } from './lib/discovery.js'
import { supabase, supabaseConfigured } from './lib/supabase.js'

const IMAGE_BASE = 'https://image.tmdb.org/t/p'
const EMPTY_FEEDBACK = '{"watchedIds":[],"notInterestedIds":[]}'
const FEEDBACK_READ_ERROR = '__feedback_read_error__'
const genreNameById = new Map(genreCatalog.filter((genre) => genre.id).map((genre) => [genre.id, genre.name]))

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

const collectionOptions = [
  { id: 'nerdy', title: 'Nerdy Corner', description: 'Mind-bending stories, time travel, cyberpunk, and nonlinear cinema.' },
  { id: 'hidden', title: 'Hidden Gems', description: 'Well-reviewed films with a lower popularity footprint.' },
  { id: 'beyond', title: 'Explore Beyond Your Taste', description: 'A new film language and industry to explore.' },
]

function feedbackStorageKey(userId) {
  return `cinematch:discovery-feedback:${userId || 'guest'}`
}

function readFeedbackSnapshot(userId) {
  try {
    const saved = window.localStorage.getItem(feedbackStorageKey(userId))
    if (!saved) return EMPTY_FEEDBACK
    parseFeedback(saved)
    return saved
  } catch {
    return FEEDBACK_READ_ERROR
  }
}

function subscribeToFeedback(onChange) {
  window.addEventListener('storage', onChange)
  window.addEventListener('cinematch-feedback-change', onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener('cinematch-feedback-change', onChange)
  }
}

function parseFeedback(value) {
  const parsed = JSON.parse(value)
  return {
    watchedIds: Array.isArray(parsed.watchedIds) ? parsed.watchedIds.filter(Number.isInteger) : [],
    notInterestedIds: Array.isArray(parsed.notInterestedIds) ? parsed.notInterestedIds.filter(Number.isInteger) : [],
  }
}

function getCollectionParams(collection, { selectedGenre, runtime, selectedLanguage, sort }) {
  const params = {
    include_adult: 'false',
    sort_by: collection === 'hidden' ? 'popularity.asc' : sort,
    'vote_count.gte': collection === 'hidden' ? '75' : '30',
  }
  if (selectedGenre) params.with_genres = selectedGenre
  if (selectedLanguage && collection !== 'beyond') params.with_original_language = selectedLanguage
  if (runtime === 'short') params['with_runtime.lte'] = '119'
  if (runtime === 'long') {
    params['with_runtime.gte'] = '120'
    params['with_runtime.lte'] = '180'
  }

  if (collection === 'hidden') {
    params['vote_average.gte'] = '7'
    params['vote_count.lte'] = '2000'
  } else if (collection === 'beyond') {
    const languages = ['hi', 'te', 'ta', 'ml', 'kn', 'bn', 'mr', 'ko', 'ja', 'zh', 'es', 'fr', 'it', 'de', 'tr', 'id', 'ar', 'pt']
    params.with_original_language = selectedLanguage || languages[new Date().getDate() % languages.length]
  }
  return params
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
  const [feedbackError, setFeedbackError] = useState('')
  const [feedbackNotice, setFeedbackNotice] = useState(null)
  const [activeCollection, setActiveCollection] = useState('')
  const [collectionMovies, setCollectionMovies] = useState([])
  const [collectionLoading, setCollectionLoading] = useState(false)
  const [collectionError, setCollectionError] = useState('')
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
  const feedbackSnapshot = useSyncExternalStore(
    subscribeToFeedback,
    () => readFeedbackSnapshot(userId),
    () => EMPTY_FEEDBACK,
  )
  const movieFeedback = useMemo(() => {
    if (feedbackSnapshot === FEEDBACK_READ_ERROR) return { watchedIds: [], notInterestedIds: [] }
    try {
      return parseFeedback(feedbackSnapshot)
    } catch {
      return { watchedIds: [], notInterestedIds: [] }
    }
  }, [feedbackSnapshot])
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
    if (page !== 'discover' || !activeCollection) return undefined

    const controller = new AbortController()
    const loadCollection = async () => {
      setCollectionLoading(true)
      setCollectionError('')
      setCollectionMovies([])
      try {
        const params = getCollectionParams(activeCollection, { selectedGenre, runtime, selectedLanguage, sort })
        if (activeCollection === 'nerdy') {
          const terms = ['mind bending', 'time travel', 'cyberpunk', 'nonlinear narrative', 'neo noir']
          const keywordResults = await Promise.all(terms.map((query) => (
            getMovies('/search/keyword', { query }, controller.signal)
          )))
          const keywordIds = [...new Set(keywordResults.flatMap((data) => (
            (data.results || []).slice(0, 2).map((keyword) => keyword.id)
          )))]
          if (!keywordIds.length) throw new Error('TMDB did not return matching film keywords.')
          params.with_keywords = keywordIds.join('|')
        }

        const data = await getMovies('/discover/movie', params, controller.signal)
        const movies = [...(data.results || [])]
        if (activeCollection === 'hidden') {
          const signal = sort === 'vote_average.desc' ? 'vote_average' : 'popularity'
          movies.sort((left, right) => right[signal] - left[signal])
        }
        setCollectionMovies(movies)
      } catch (requestError) {
        if (requestError.name !== 'AbortError') {
          setCollectionError(requestError.message || 'This collection could not be loaded.')
        }
      } finally {
        if (!controller.signal.aborted) setCollectionLoading(false)
      }
    }
    loadCollection()
    return () => controller.abort()
  }, [page, activeCollection, selectedGenre, runtime, selectedLanguage, sort])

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
          const params = buildDiscoveryParams({ sort, selectedMood, selectedGenre, runtime, selectedLanguage })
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
    if (page === 'discover' && activeCollection) return collectionMovies
    if (page === 'discover' || page === 'search') return results
    return trending
  }, [page, watchlist, results, trending, activeCollection, collectionMovies])

  const watchedIds = useMemo(() => new Set(movieFeedback.watchedIds), [movieFeedback.watchedIds])
  const notInterestedIds = useMemo(() => new Set(movieFeedback.notInterestedIds), [movieFeedback.notInterestedIds])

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

  const handleMovieFeedback = (movie, field) => {
    const currentIds = movieFeedback[field]
    const undo = !currentIds.includes(movie.id)
    const nextIds = undo ? [...currentIds, movie.id] : currentIds.filter((id) => id !== movie.id)
    const nextFeedback = { ...movieFeedback, [field]: nextIds }
    try {
      window.localStorage.setItem(feedbackStorageKey(userId), JSON.stringify(nextFeedback))
      window.dispatchEvent(new Event('cinematch-feedback-change'))
      setFeedbackError('')
      setFeedbackNotice({ movie, field, undo })
    } catch {
      setFeedbackError('This browser could not save discovery feedback for later visits.')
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
    const available = pool.filter((movie) => !watchedIds.has(movie.id) && !notInterestedIds.has(movie.id))
    if (!available.length) return
    setPickedMovie(available[Math.floor(Math.random() * available.length)])
  }

  const showDiscover = () => {
    setQuickMode(false)
    setPage('discover')
  }

  const startQuickMatch = () => {
    setQuickMode(true)
    setActiveCollection('')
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
  const sourceMovies = page === 'watchlist'
    ? watchlist
    : page === 'discover' && activeCollection
      ? collectionMovies
      : results
  const displayedMovies = page === 'discover'
    ? sourceMovies.filter((movie) => !watchedIds.has(movie.id) && !notInterestedIds.has(movie.id))
    : sourceMovies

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
            <DiscoveryHero
              trending={trending}
              selectedMood={selectedMood}
              onMoodChange={setSelectedMood}
              runtime={runtime}
              onRuntimeChange={setRuntime}
              language={selectedLanguage}
              onLanguageChange={setSelectedLanguage}
              onStart={startQuickMatch}
            />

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
                  ? <MovieRail movies={trending.slice(0, 8)} onOpen={openMovie} onSave={handleSaveMovie} watchlist={watchlist} savingMovieId={savingMovieId} watchedIds={watchedIds} onWatch={(movie) => handleMovieFeedback(movie, 'watchedIds')} />
                  : <p className="empty-rail" role="status">Trending films aren’t available right now. Please try again soon.</p>}
            </section>

            <section className="content-section popular-section">
              <details className="popular-disclosure">
                <summary className="section-heading popular-summary">
                  <div><p className="eyebrow">TIMELESS PICKS</p><h2>Popular right now<span className="gold-dot">.</span></h2></div>
                  <span className="popular-toggle">Show popular films</span>
                </summary>
                <div className="popular-disclosure-content">
                  <button className="text-link" onClick={showDiscover}>See all films <span>→</span></button>
                  {loadingHome
                    ? <MovieSkeleton />
                    : popular.length
                      ? <MovieRail movies={popular.slice(0, 8)} onOpen={openMovie} onSave={handleSaveMovie} watchlist={watchlist} savingMovieId={savingMovieId} watchedIds={watchedIds} onWatch={(movie) => handleMovieFeedback(movie, 'watchedIds')} />
                      : <p className="empty-rail" role="status">Popular films aren’t available right now. Please try again soon.</p>}
                </div>
              </details>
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
                    : activeCollection
                      ? <>{collectionOptions.find((item) => item.id === activeCollection)?.title}<span className="gold-dot">.</span></>
                    : <>Find your <em>kind</em> of film<span className="gold-dot">.</span></>}</h1>
              <p>{page === 'watchlist'
                ? 'All the films you want to come back to.'
                : page === 'search'
                  ? 'Search the TMDB movie catalog by title.'
                  : quickMode
                    ? 'Three popular TMDB matches filtered by mood, runtime, and original language. Mood fit is approximate.'
                    : activeCollection
                      ? collectionOptions.find((item) => item.id === activeCollection)?.description
                    : 'A few thoughtful filters. Your next great movie night.'}</p>
            </div>

            {page === 'discover' && (
              <>
                {quickMode ? (
                  <div className="quick-discovery-controls">
                    <div className="quick-discovery-moods">
                      <h2>What are you in the mood for?</h2>
                      <MoodPicker selectedMood={selectedMood} onSelect={(mood) => { setSelectedMood(mood); setActiveCollection('') }} compact />
                    </div>
                    <DiscoveryPreferences
                      compact
                      runtime={runtime}
                      onRuntimeChange={setRuntime}
                      language={selectedLanguage}
                      onLanguageChange={setSelectedLanguage}
                    />
                  </div>
                ) : (
                  <>
                    <div className="filter-block">
                      <div className="filter-label-row"><h2>What are you in the mood for?</h2><span>Choose a feeling, or explore a curated collection below.</span></div>
                      <MoodPicker selectedMood={selectedMood} onSelect={(mood) => { setSelectedMood(mood); setActiveCollection('') }} />
                    </div>
                    <details className="discovery-refinements refine-panel">
                      <summary>Refine <span>genre, time, language, or sort</span></summary>
                      <div className="filter-controls">
                        <GenreSelect value={selectedGenre} onChange={setSelectedGenre} />
                        <label>Runtime
                          <select value={runtime} onChange={(event) => setRuntime(event.target.value)}>
                            <option value="any">Any length</option><option value="short">Under 2 hours</option><option value="long">2–3 hours</option>
                          </select>
                        </label>
                        <LanguageSelect value={selectedLanguage} onChange={setSelectedLanguage} />
                        <label>Sort by
                          <select value={sort} onChange={(event) => setSort(event.target.value)}>
                            <option value="popularity.desc">Popularity</option><option value="vote_average.desc">Top rated</option>
                          </select>
                        </label>
                      </div>
                    </details>
                    <section className="collection-picker" aria-label="Curated discovery collections">
                      <p className="eyebrow">GO A LITTLE DEEPER</p>
                      <div className="collection-options">
                        {collectionOptions.map((collection) => (
                          <button
                            type="button"
                            key={collection.id}
                            className={activeCollection === collection.id ? 'collection-option active' : 'collection-option'}
                            aria-pressed={activeCollection === collection.id}
                            onClick={() => { setQuickMode(false); setSelectedMood(''); setActiveCollection(activeCollection === collection.id ? '' : collection.id) }}
                          >
                            <strong>{collection.title}</strong><span>{collection.description}</span>
                          </button>
                        ))}
                      </div>
                    </section>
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
            {(feedbackError || feedbackSnapshot === FEEDBACK_READ_ERROR) && <p className="status-message error-message" role="alert">{feedbackError || 'Discovery feedback could not be read from this browser.'}</p>}
            {feedbackNotice && (
              <p className="feedback-notice" role="status">
                {feedbackNotice.field === 'watchedIds'
                  ? `${feedbackNotice.undo ? 'Marked watched' : 'Restored'}: ${feedbackNotice.movie.title}.`
                  : `${feedbackNotice.undo ? 'We’ll skip' : 'Restored'}: ${feedbackNotice.movie.title}.`}
                {feedbackNotice.undo && <button type="button" onClick={() => handleMovieFeedback(feedbackNotice.movie, feedbackNotice.field)}>Undo</button>}
              </p>
            )}
            {page === 'watchlist' && watchlistLoading ? (
              <MovieSkeleton grid />
            ) : page === 'watchlist' && watchlist.length > 0 && <p className="list-count">{watchlist.length} {watchlist.length === 1 ? 'film' : 'films'} saved</p>}
            {page === 'watchlist' && watchlist.length === 0 ? (
              !watchlistLoading && !watchlistError && <div className="empty-state"><span className="empty-icon">♡</span><h2>Your list is waiting for a story.</h2><p>Save films as you browse and they'll be right here when movie night arrives.</p><button className="button button-gold" onClick={showDiscover}>Explore films <span>↗</span></button></div>
            ) : page === 'search' && !searchText.trim() ? (
              <div className="empty-state compact" role="status"><span className="empty-icon">⌕</span><h2>What are you in the mood to find?</h2><p>Start typing to search movies from TMDB.</p></div>
            ) : (page === 'discover' && activeCollection ? collectionLoading : loadingResults) || (page === 'search' && searchText.trim() !== query) ? (
              <MovieSkeleton grid count={quickMode ? 3 : undefined} />
            ) : (page === 'discover' && activeCollection ? collectionError : error) && page !== 'watchlist' ? (
              <div className="status-message error-message" role="alert">{page === 'discover' && activeCollection ? collectionError : error}</div>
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
                  watchedIds={watchedIds}
                  onWatch={(movie) => handleMovieFeedback(movie, 'watchedIds')}
                  onNotInterested={page === 'discover' ? (movie) => handleMovieFeedback(movie, 'notInterestedIds') : undefined}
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

function MovieCard({ movie, onOpen, onSave, watchlist, index, savingMovieId, watchedIds, onWatch, onNotInterested, isFeatured = false }) {
  const saved = watchlist.some((item) => item.id === movie.id)
  const watched = watchedIds?.has(movie.id) || false
  return (
    <article className={watched ? 'movie-card watched' : 'movie-card'}>
      <button className="poster-button" onClick={() => onOpen(movie)} aria-label={`View ${movie.title} details`}>
        {movie.poster_path ? <img src={`${IMAGE_BASE}/w500${movie.poster_path}`} alt={`${movie.title} poster`} loading="lazy" /> : <span className="poster-placeholder">No poster<br />available</span>}
        <span className="poster-overlay"><span>View film <b>↗</b></span></span>
        {isFeatured && <span className="match-badge">POPULAR MATCH</span>}
      </button>
      {watched && <span className="watched-indicator">✓ Watched</span>}
      <button className={saved ? 'save-button saved' : 'save-button'} onClick={() => onSave(movie)} disabled={savingMovieId === movie.id} aria-label={saved ? `Remove ${movie.title} from watchlist` : `Add ${movie.title} to watchlist`}>{saved ? '♥' : '♡'}</button>
      <div className="movie-info">
        <button className={watched ? 'movie-title watched-title' : 'movie-title'} onClick={() => onOpen(movie)}>{movie.title}</button>
        {movie.genre_ids?.some((id) => genreNameById.has(id)) && (
          <div className="movie-tags" aria-label="Genres">
            {movie.genre_ids.filter((id) => genreNameById.has(id)).slice(0, 2).map((id) => <span key={id}>{genreNameById.get(id)}</span>)}
          </div>
        )}
        <div className="movie-subline"><span>{yearOf(movie)}</span>{movie.vote_average > 0 && <span className="rating">★ {movie.vote_average.toFixed(1)}</span>}</div>
      </div>
      {onWatch && (
        <div className="movie-actions">
          <button type="button" className={watched ? 'movie-action selected' : 'movie-action'} aria-pressed={watched} onClick={() => onWatch(movie)}>{watched ? 'Undo watched' : 'Watched'}</button>
          {onNotInterested && <button type="button" className="movie-action" onClick={() => onNotInterested(movie)}>Not interested</button>}
        </div>
      )}
      {index !== undefined && <span className="card-index">{String(index + 1).padStart(2, '0')}</span>}
    </article>
  )
}

function MovieRail({ movies, onOpen, onSave, watchlist, savingMovieId, watchedIds, onWatch }) {
  return <div className="movie-rail">{movies.map((movie, index) => <MovieCard key={movie.id} movie={movie} index={index} onOpen={onOpen} onSave={onSave} watchlist={watchlist} savingMovieId={savingMovieId} watchedIds={watchedIds} onWatch={onWatch} />)}</div>
}

function MovieGrid({ movies, onOpen, onSave, watchlist, savingMovieId, featuredMovieId, watchedIds, onWatch, onNotInterested }) {
  return <div className={featuredMovieId ? 'movie-grid quick-pick-grid' : 'movie-grid'}>{movies.map((movie) => <MovieCard key={movie.id} movie={movie} onOpen={onOpen} onSave={onSave} watchlist={watchlist} savingMovieId={savingMovieId} watchedIds={watchedIds} onWatch={onWatch} onNotInterested={onNotInterested} isFeatured={movie.id === featuredMovieId} />)}</div>
}

function MovieSkeleton({ grid = false, count }) {
  return <div className={grid ? 'skeleton-grid' : 'skeleton-rail'} role="status" aria-live="polite" aria-busy="true" aria-label="Loading movies"><span className="sr-only">Loading movies…</span>{Array.from({ length: count ?? (grid ? 8 : 5) }, (_, index) => <div className="skeleton-card" key={index}><div /><span /><i /></div>)}</div>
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
