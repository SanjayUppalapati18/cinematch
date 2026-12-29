import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { proxyTmdb } from './api/tmdb.js'

function localTmdbProxy(apiKey) {
  return {
    name: 'local-tmdb-proxy',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const requestUrl = new URL(req.url || '/', 'http://localhost')
        if (requestUrl.pathname !== '/api/tmdb') return next()
        if (req.method !== 'GET') {
          res.statusCode = 405
          res.setHeader('Allow', 'GET')
          res.end(JSON.stringify({ error: 'Only GET requests are supported.' }))
          return
        }

        const path = requestUrl.searchParams.get('path') || ''
        const params = Object.fromEntries(requestUrl.searchParams.entries())
        delete params.path
        const result = await proxyTmdb(path, params, apiKey)
        res.statusCode = result.status
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify(result.body))
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, globalThis.process.cwd(), '')
  return {
    plugins: [react(), localTmdbProxy(env.TMDB_API_KEY || env.VITE_TMDB_API_KEY)],
  }
})
