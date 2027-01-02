import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { proxyTmdb } from './server/tmdb.js'
import { deleteSupabaseUser } from './server/delete-account.js'

function localApiMiddleware(apiKey, supabaseUrl, serviceRoleKey) {
  return {
    name: 'local-api-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const requestUrl = new URL(req.url || '/', 'http://localhost')
        if (requestUrl.pathname === '/api/tmdb') {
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
          return
        }

        if (requestUrl.pathname === '/api/delete-account') {
          if (req.method !== 'POST') {
            res.statusCode = 405
            res.setHeader('Allow', 'POST')
            res.end(JSON.stringify({ error: 'Only POST requests are supported.' }))
            return
          }

          const accessToken = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1]
          const result = await deleteSupabaseUser(accessToken, supabaseUrl, serviceRoleKey)
          res.statusCode = result.status
          res.setHeader('Cache-Control', 'no-store')
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(result.body))
          return
        }

        return next()
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, globalThis.process.cwd(), '')
  return {
    plugins: [
      react(),
      localApiMiddleware(
        env.TMDB_API_KEY || env.VITE_TMDB_API_KEY,
        env.VITE_SUPABASE_URL,
        env.SUPABASE_SERVICE_ROLE_KEY,
      ),
    ],
  }
})
