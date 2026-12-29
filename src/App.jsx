import { useCallback, useEffect, useMemo, useState } from 'react'
import './App.css'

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

async function getMovies(path, params = {}, signal) {
  const query = new URLSearchParams({ path, ...params })
  const response = await fetch(`/api/tmdb?${query}`, { signal })
  const data = await response.json()
  if (!response.ok) {
    throw new Error(data.status_message || data.error || 'Could not load movies. Please try again.')
  }
  return data
}

function readWatchlist() {
  try {
    const saved = JSON.parse(localStorage.getItem('cinematch-watchlist') || '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

function yearOf(movie) {
  return movie.release_date?.slice(0, 4) || '—'
}

function App() {
  const [page, setPage] = useState('home')
  const [trending, setTrending] = useState([])
  const [popular, setPopular] = useState([])
  const [results, setResults] = useState([])
  const [watchlist, setWatchlist] = useState(readWatchlist)
  const [query, setQuery] = useState('')
  const [searchText, setSearchText] = useState('')
  const [selectedMood, setSelectedMood] = useState('')
  const [selectedGenre, setSelectedGenre] = useState('')
  const [runtime, setRuntime] = useState('any')
  const [sort, setSort] = useState('popularity.desc')
  const [activeMovie, setActiveMovie] = useState(null)
  const [movieDetails, setMovieDetails] = useState(null)
  const [rouletteSource, setRouletteSource] = useState('results')
  const [pickedMovie, setPickedMovie] = useState(null)
  const [loadingHome, setLoadingHome] = useState(true)
  const [loadingResults, setLoadingResults] = useState(false)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [error, setError] = useState('')
  const [homeError, setHomeError] = useState('')
  const [storageError, setStorageError] = useState('')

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
  }, [page, query, selectedMood, selectedGenre, runtime, sort])

  useEffect(() => {
    if (!activeMovie) return undefined
    const controller = new AbortController()
    const loadDetails = async () => {
      setDetailsLoading(true)
      try {
        const details = await getMovies(`/movie/${activeMovie.id}`, {}, controller.signal)
        setMovieDetails(details)
      } catch (requestError) {
        if (requestError.name !== 'AbortError') setError(requestError.message)
      } finally {
        if (!controller.signal.aborted) setDetailsLoading(false)
      }
    }
    loadDetails()
    return () => controller.abort()
  }, [activeMovie])

  useEffect(() => {
    if (!activeMovie) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setActiveMovie(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [activeMovie])

  const currentMovies = useMemo(() => {
    if (page === 'watchlist') return watchlist
    if (page === 'discover' || page === 'search') return results
    return trending
  }, [page, watchlist, results, trending])

  const openMovie = useCallback((movie) => {
    setError('')
    setActiveMovie(movie)
  }, [])

  const toggleWatchlist = useCallback((movie) => {
    const updatedWatchlist = watchlist.some((item) => item.id === movie.id)
      ? watchlist.filter((item) => item.id !== movie.id)
      : [movie, ...watchlist]
    setWatchlist(updatedWatchlist)
    try {
      localStorage.setItem('cinematch-watchlist', JSON.stringify(updatedWatchlist))
      setStorageError('')
    } catch {
      setStorageError('Your browser could not save changes to this watchlist.')
    }
  }, [watchlist])

  const pickMovie = () => {
    const pool = rouletteSource === 'watchlist' ? watchlist : currentMovies
    if (!pool.length) return
    setPickedMovie(pool[Math.floor(Math.random() * pool.length)])
  }

  const showDiscover = () => {
    setPage('discover')
    document.getElementById('discover')?.scrollIntoView({ behavior: 'smooth' })
  }

  const showSearch = (event) => {
    event.preventDefault()
    setPage('search')
    document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' })
  }

  const activeIsSaved = activeMovie && watchlist.some((item) => item.id === activeMovie.id)
  const activeDetails = movieDetails?.id === activeMovie?.id ? movieDetails : null
  const displayedMovies = page === 'watchlist' ? watchlist : results

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="#home" onClick={() => setPage('home')} aria-label="CineMatch home">
          <span className="brand-mark">C</span>
          <span>CINE<span className="brand-gold">MATCH</span></span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={page === 'home' ? 'nav-link active' : 'nav-link'} onClick={() => setPage('home')}>Home</button>
          <button className={page === 'discover' ? 'nav-link active' : 'nav-link'} onClick={showDiscover}>Discover</button>
          <button className={page === 'watchlist' ? 'nav-link active' : 'nav-link'} onClick={() => setPage('watchlist')}>
            My watchlist <span className="nav-count">{watchlist.length}</span>
          </button>
        </nav>
        <form className="header-search" onSubmit={showSearch}>
          <span aria-hidden="true">⌕</span>
          <input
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
        <button className="mobile-search-trigger" onClick={() => setPage('search')} aria-label="Open movie search">⌕</button>
        <button className="mobile-watchlist" onClick={() => setPage('watchlist')} aria-label={`Watchlist, ${watchlist.length} movies`}>♡ <span>{watchlist.length}</span></button>
      </header>

      <main>
        {page === 'home' && (
          <>
            <section className="hero">
              <div className="hero-copy">
                <p className="eyebrow"><span className="eyebrow-line" /> YOUR NEXT FAVORITE FILM IS HERE</p>
                <h1>Find the film<br />that <em>feels right.</em></h1>
                <p className="hero-description">A little less scrolling. A lot more movie nights worth remembering.</p>
                <div className="hero-actions">
                  <button className="button button-gold" onClick={showDiscover}>Explore films <span>↗</span></button>
                  <button className="button button-quiet" onClick={() => document.getElementById('trending')?.scrollIntoView({ behavior: 'smooth' })}>See what's trending <span>↓</span></button>
                </div>
                <div className="hero-note"><span className="live-dot" /> Curated for your kind of night</div>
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
              {homeError && <p className="status-message error-message">{homeError}</p>}
              {loadingHome ? <MovieSkeleton /> : <MovieRail movies={trending.slice(0, 8)} onOpen={openMovie} onSave={toggleWatchlist} watchlist={watchlist} />}
            </section>

            <section className="content-section popular-section">
              <div className="section-heading">
                <div><p className="eyebrow">TIMELESS PICKS</p><h2>Popular right now<span className="gold-dot">.</span></h2></div>
                <button className="text-link" onClick={showDiscover}>See all films <span>→</span></button>
              </div>
              {loadingHome ? <MovieSkeleton /> : <MovieRail movies={popular.slice(0, 8)} onOpen={openMovie} onSave={toggleWatchlist} watchlist={watchlist} />}
            </section>

            <section className="mood-banner">
              <div><p className="eyebrow">THE RIGHT KIND OF STORY</p><h2>What does tonight<br />feel like?</h2><p>Browse by mood, genre, or how much time you have.</p></div>
              <button className="button button-outline" onClick={showDiscover}>Find your mood <span>↗</span></button>
            </section>
          </>
        )}

        {(page === 'discover' || page === 'search' || page === 'watchlist') && (
          <section className="catalog-section" id={page === 'discover' ? 'discover' : 'catalog'}>
            <div className="catalog-intro">
              <p className="eyebrow">{page === 'watchlist' ? 'SAVED FOR A GOOD NIGHT' : page === 'search' ? 'FIND THAT FILM' : 'A WORLD OF STORIES'}</p>
              <h1>{page === 'watchlist' ? <>Your watchlist<span className="gold-dot">.</span></> : page === 'search' ? <>Search films<span className="gold-dot">.</span></> : <>Find your <em>kind</em> of film<span className="gold-dot">.</span></>}</h1>
              <p>{page === 'watchlist' ? 'All the films you want to come back to.' : page === 'search' ? 'Search the TMDB movie catalog by title.' : 'A few thoughtful filters. Your next great movie night.'}</p>
            </div>

            {page === 'discover' && (
              <>
                <div className="filter-block">
                  <div className="filter-label-row"><h2>Pick a mood</h2><span>These are genre-based suggestions, not verified film moods.</span></div>
                  <div className="mood-picker">
                    {moods.map((mood) => (
                      <button key={mood.name} className={selectedMood === mood.name ? 'mood-option selected' : 'mood-option'} onClick={() => setSelectedMood(selectedMood === mood.name ? '' : mood.name)}>
                        <span>{mood.icon}</span>{mood.name}
                      </button>
                    ))}
                  </div>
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
                  <label>Sort by
                    <select value={sort} onChange={(event) => setSort(event.target.value)}>
                      <option value="popularity.desc">Popularity</option><option value="vote_average.desc">Top rated</option>
                    </select>
                  </label>
                </div>
              </>
            )}

            {page === 'search' && (
              <form className="large-search" onSubmit={showSearch}>
                <span aria-hidden="true">⌕</span><input autoFocus aria-label="Search by movie title" placeholder="Try a title, like Dune..." value={searchText} onChange={(event) => setSearchText(event.target.value)} />
                {searchText && <button type="button" aria-label="Clear search" onClick={() => setSearchText('')}>×</button>}
              </form>
            )}

            {page === 'watchlist' && watchlist.length > 0 && <p className="list-count">{watchlist.length} {watchlist.length === 1 ? 'film' : 'films'} saved</p>}
            {page === 'watchlist' && watchlist.length === 0 ? (
              <div className="empty-state"><span className="empty-icon">♡</span><h2>Your list is waiting for a story.</h2><p>Save films as you browse and they'll be right here when movie night arrives.</p><button className="button button-gold" onClick={showDiscover}>Explore films <span>↗</span></button></div>
            ) : page === 'search' && !searchText.trim() ? (
              <div className="empty-state compact"><span className="empty-icon">⌕</span><h2>What are you in the mood to find?</h2><p>Start typing to search movies from TMDB.</p></div>
            ) : loadingResults || (page === 'search' && searchText.trim() !== query) ? (
              <MovieSkeleton grid />
            ) : error && page !== 'watchlist' ? (
              <div className="status-message error-message">{error}</div>
            ) : displayedMovies.length ? (
              <MovieGrid movies={displayedMovies} onOpen={openMovie} onSave={toggleWatchlist} watchlist={watchlist} />
            ) : (
              <div className="empty-state compact"><span className="empty-icon">{page === 'watchlist' ? '♡' : '✳'}</span><h2>{page === 'watchlist' ? 'Your list is waiting for a story.' : 'No films found this time.'}</h2><p>{page === 'watchlist' ? 'Save a film to keep it close.' : 'Try a different title or adjust your filters.'}</p></div>
            )}

            {page !== 'watchlist' && !loadingResults && displayedMovies.length > 0 && (
              <section className="roulette-panel">
                <div><p className="eyebrow">CAN'T PICK?</p><h2>Leave it to <em>chance.</em></h2><p>Let the roulette choose from your list or these results.</p></div>
                <div className="roulette-action">
                  <label className="roulette-select">Choose from
                    <select value={rouletteSource} onChange={(event) => setRouletteSource(event.target.value)}>
                      <option value="results">Current results</option><option value="watchlist">My watchlist</option>
                    </select>
                  </label>
                  <button className="button button-gold" onClick={pickMovie} disabled={rouletteSource === 'watchlist' && watchlist.length === 0}><span>↻</span> Spin the roulette</button>
                </div>
              </section>
            )}
            {page !== 'watchlist' && pickedMovie && <RouletteResult movie={pickedMovie} onOpen={openMovie} onPick={pickMovie} />}
          </section>
        )}
      </main>

      <footer className="site-footer"><a className="brand footer-brand" href="#home" onClick={() => setPage('home')}><span className="brand-mark">C</span><span>CINE<span className="brand-gold">MATCH</span></span></a><p>For the love of a good story.</p><p className="tmdb-credit">Movie data provided by TMDB.</p></footer>

      {storageError && <p className="storage-warning" role="status">{storageError}</p>}
      {activeMovie && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setActiveMovie(null) }}>
          <section className="movie-modal" role="dialog" aria-modal="true" aria-label={`${activeMovie.title} details`}>
            <button className="modal-close" onClick={() => setActiveMovie(null)} aria-label="Close details">×</button>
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
                <p className="modal-overview">{error ? 'Movie details could not be loaded.' : detailsLoading || !activeDetails ? 'Loading movie details…' : activeDetails.overview || activeMovie.overview || 'No overview is available for this film.'}</p>
                {error && <p className="inline-error">{error}</p>}
                <button className={activeIsSaved ? 'button button-saved' : 'button button-gold'} onClick={() => toggleWatchlist(activeDetails || activeMovie)}>{activeIsSaved ? '✓ In your watchlist' : '+ Add to watchlist'}</button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function MovieCard({ movie, onOpen, onSave, watchlist, index }) {
  const saved = watchlist.some((item) => item.id === movie.id)
  return (
    <article className="movie-card">
      <button className="poster-button" onClick={() => onOpen(movie)} aria-label={`View ${movie.title} details`}>
        {movie.poster_path ? <img src={`${IMAGE_BASE}/w500${movie.poster_path}`} alt={`${movie.title} poster`} loading="lazy" /> : <span className="poster-placeholder">No poster<br />available</span>}
        <span className="poster-overlay"><span>View film <b>↗</b></span></span>
      </button>
      <button className={saved ? 'save-button saved' : 'save-button'} onClick={() => onSave(movie)} aria-label={saved ? `Remove ${movie.title} from watchlist` : `Add ${movie.title} to watchlist`}>{saved ? '♥' : '♡'}</button>
      <div className="movie-info">
        <button className="movie-title" onClick={() => onOpen(movie)}>{movie.title}</button>
        <div className="movie-subline"><span>{yearOf(movie)}</span>{movie.vote_average > 0 && <span className="rating">★ {movie.vote_average.toFixed(1)}</span>}</div>
      </div>
      {index !== undefined && <span className="card-index">{String(index + 1).padStart(2, '0')}</span>}
    </article>
  )
}

function MovieRail({ movies, onOpen, onSave, watchlist }) {
  return <div className="movie-rail">{movies.map((movie, index) => <MovieCard key={movie.id} movie={movie} index={index} onOpen={onOpen} onSave={onSave} watchlist={watchlist} />)}</div>
}

function MovieGrid({ movies, onOpen, onSave, watchlist }) {
  return <div className="movie-grid">{movies.map((movie) => <MovieCard key={movie.id} movie={movie} onOpen={onOpen} onSave={onSave} watchlist={watchlist} />)}</div>
}

function MovieSkeleton({ grid = false }) {
  return <div className={grid ? 'skeleton-grid' : 'skeleton-rail'} aria-label="Loading movies">{Array.from({ length: grid ? 8 : 5 }, (_, index) => <div className="skeleton-card" key={index}><div /><span /><i /></div>)}</div>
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
