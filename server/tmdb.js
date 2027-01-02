const ALLOWED_QUERY_KEYS = new Set([
  'query',
  'page',
  'sort_by',
  'include_adult',
  'popularity.lte',
  'vote_count.gte',
  'with_genres',
  'with_keywords',
  'with_original_language',
  'with_runtime.gte',
  'with_runtime.lte',
  'vote_average.gte',
  'vote_count.lte',
])

function isAllowedPath(path) {
  return [
    '/trending/movie/week',
    '/movie/popular',
    '/discover/movie',
    '/search/movie',
    '/search/keyword',
  ].includes(path) || /^\/movie\/\d+$/.test(path)
}

export async function proxyTmdb(path, params, apiKey) {
  if (!isAllowedPath(path)) {
    return { status: 400, body: { error: 'Unsupported TMDB endpoint.' } }
  }
  if (!apiKey) {
    return { status: 500, body: { error: 'TMDB server key is not configured.' } }
  }

  const search = new URLSearchParams({ api_key: apiKey })
  for (const [key, value] of Object.entries(params)) {
    if (ALLOWED_QUERY_KEYS.has(key) && typeof value === 'string') {
      search.set(key, value)
    }
  }

  try {
    const response = await fetch(`https://api.themoviedb.org/3${path}?${search}`)
    const body = await response.json()
    return { status: response.status, body }
  } catch {
    return { status: 502, body: { error: 'TMDB could not be reached. Please try again.' } }
  }
}
