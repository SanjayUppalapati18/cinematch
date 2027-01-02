import { MoodPicker, DiscoveryPreferences } from './DiscoveryControls.jsx'

const IMAGE_BASE = 'https://image.tmdb.org/t/p'

function DiscoveryHero({ trending, selectedMood, onMoodChange, runtime, onRuntimeChange, language, onLanguageChange, onStart }) {
  return (
    <section className="hero" id="home">
      <div className="hero-copy">
        <p className="eyebrow"><span className="eyebrow-line" /> YOUR NEXT FAVORITE FILM IS HERE</p>
        <h1>Choose a mood.<br />Find your <em>film.</em></h1>
        <p className="hero-description">A few thoughtful picks for tonight. Skip the endless scroll.</p>
        <div className="quick-match-start">
          <p className="quick-match-prompt">WHAT SHOULD TONIGHT FEEL LIKE?</p>
          <MoodPicker selectedMood={selectedMood} onSelect={onMoodChange} compact />
          <DiscoveryPreferences
            runtime={runtime}
            onRuntimeChange={onRuntimeChange}
            language={language}
            onLanguageChange={onLanguageChange}
          />
          <button className="button button-gold quick-match-submit" onClick={onStart}>
            {selectedMood ? 'Find my picks' : 'Surprise me'} <span>→</span>
          </button>
          <p className="quick-match-disclaimer">Mood matching is an approximation based on genres.</p>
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
  )
}

export default DiscoveryHero
