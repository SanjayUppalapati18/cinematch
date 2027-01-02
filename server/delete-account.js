import { createClient } from '@supabase/supabase-js'

export async function deleteSupabaseUser(accessToken, supabaseUrl, serviceRoleKey) {
  if (!accessToken) {
    return { status: 401, body: { error: 'Sign in before deleting your account.' } }
  }
  if (!supabaseUrl || !serviceRoleKey) {
    return { status: 500, body: { error: 'Account deletion is not configured on the server.' } }
  }

  try {
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    })
    const { data: { user }, error: verifyError } = await adminClient.auth.getUser(accessToken)
    if (verifyError) {
      const status = verifyError.status === 401 ? 401 : 502
      return {
        status,
        body: { error: status === 401 ? 'Your session is invalid or expired. Sign in again.' : 'The account service could not be reached. Please try again.' },
      }
    }
    if (!user) {
      return { status: 401, body: { error: 'Your session is invalid or expired. Sign in again.' } }
    }

    const { error: deleteError } = await adminClient.auth.admin.deleteUser(user.id)
    if (deleteError) {
      return { status: 400, body: { error: deleteError.message } }
    }
    return { status: 200, body: { success: true } }
  } catch {
    return { status: 502, body: { error: 'The account service could not be reached. Please try again.' } }
  }
}
