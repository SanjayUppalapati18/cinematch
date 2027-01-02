import process from 'node:process'
import { deleteSupabaseUser } from '../../server/delete-account.js'

export async function handler(event) {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: { Allow: 'POST', 'Cache-Control': 'no-store' },
      body: JSON.stringify({ error: 'Only POST requests are supported.' }),
    }
  }

  const authorization = event.headers.authorization || event.headers.Authorization || ''
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1]
  const result = await deleteSupabaseUser(
    accessToken,
    process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  )

  return {
    statusCode: result.status,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8',
    },
    body: JSON.stringify(result.body),
  }
}
