import process from 'node:process'
import { proxyTmdb } from '../../server/tmdb.js'

export async function handler(event) {
  if (event.httpMethod !== 'GET') {
    return {
      statusCode: 405,
      headers: { Allow: 'GET' },
      body: JSON.stringify({ error: 'Only GET requests are supported.' }),
    }
  }

  const { path = '', ...params } = event.queryStringParameters || {}
  const result = await proxyTmdb(path, params, process.env.TMDB_API_KEY)
  return {
    statusCode: result.status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(result.body),
  }
}
