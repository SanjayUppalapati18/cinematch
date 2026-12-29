const ALLOWED_QUERY_KEYS = new Set([
  'query',
  'page',
  'sort_by',
  'include_adult',
  'vote_count.gte',
  'with_genres',
  'with_runtime.gte',
  'with_runtime.lte',
])

function isAllowedPath(path) {
  return [
    '/trending/movie/week',
    '/movie/popular',
    '/discover/movie',
    '/search/movie',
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

export default async function tmdbHandler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Only GET requests are supported.' })
  }

  const { path, ...params } = req.query || {}
  const result = await proxyTmdb(
    typeof path === 'string' ? path : '',
    params,
    globalThis.process?.env?.TMDB_API_KEY,
  )
  return res.status(result.status).json(result.body)
}
