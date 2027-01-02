export const moods = [
  { name: 'Mind-bending', icon: '◉', genres: [878, 9648] },
  { name: 'Emotional', icon: '♡', genres: [18, 10749] },
  { name: 'Adrenaline', icon: '↗', genres: [28, 53] },
  { name: 'Psychological', icon: '◌', genres: [53, 9648] },
  { name: 'Romantic', icon: '✳', genres: [10749] },
  { name: 'Feel-good', icon: '☼', genres: [35, 10751] },
]

export const genres = [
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

export const languages = [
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

export function buildDiscoveryParams({ sort, selectedMood, selectedGenre, runtime, selectedLanguage }) {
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
  return params
}
