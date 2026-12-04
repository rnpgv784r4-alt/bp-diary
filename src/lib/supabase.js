import { createClient } from '@supabase/supabase-js'

/**
 * Supabase client for family sync.
 * The URL and public (anon) key come from the build (GitHub Actions secrets or a local .env file).
 * If they're missing, family sync is simply turned off and the app works fully offline.
 */
const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false }, // no logins: access is by family code
        realtime: { params: { eventsPerSecond: 2 } },
      })
    : null

export const syncAvailable = !!supabase
/** Project address, e.g. https://abc.supabase.co (used for the cuff Shortcut's link). */
export const supabaseUrl = supabase ? String(url).replace(/\/+$/, '') : ''
