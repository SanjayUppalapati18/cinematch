import { genres, languages, moods } from '../lib/discovery.js'

export function MoodPicker({ selectedMood, onSelect, compact = false }) {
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

export function DiscoveryPreferences({ runtime, onRuntimeChange, language, onLanguageChange, compact = false }) {
  const options = [
    { value: 'any', label: 'Any' },
    { value: 'short', label: 'Under 2h' },
    { value: 'long', label: '2–3h' },
  ]

  return (
    <details className={compact ? 'discovery-refinements quick-discovery-refinements' : 'discovery-refinements'}>
      <summary>Refine by time or language <span>optional</span></summary>
      <div className={compact ? 'quick-discovery-preferences' : 'quick-match-start-footer'}>
        <div className={compact ? 'quick-discovery-runtime' : 'quick-runtime-control'}>
          <span>TIME</span>
          <div className="runtime-picker" role="group" aria-label="Choose movie runtime">
            {options.map((option) => (
              <button
                type="button"
                key={option.value}
                className={runtime === option.value ? 'runtime-option selected' : 'runtime-option'}
                aria-pressed={runtime === option.value}
                onClick={() => onRuntimeChange(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <label className={compact ? 'quick-language-control compact' : 'quick-language-control'}>
          <span>LANGUAGE</span>
          <select value={language} onChange={(event) => onLanguageChange(event.target.value)}>
            {languages.map((item) => <option value={item.id} key={item.id || 'any'}>{item.name}</option>)}
          </select>
        </label>
      </div>
      <p className="quick-match-disclaimer">Language filters use the movie’s original language; subtitle and dub availability may vary.</p>
    </details>
  )
}

export function GenreSelect({ value, onChange }) {
  return (
    <label>Genre
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {genres.map((genre) => <option value={genre.id} key={genre.name}>{genre.name}</option>)}
      </select>
    </label>
  )
}

export function LanguageSelect({ value, onChange }) {
  return (
    <label>Original language
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {languages.map((language) => <option value={language.id} key={language.id || 'any'}>{language.name}</option>)}
      </select>
    </label>
  )
}
