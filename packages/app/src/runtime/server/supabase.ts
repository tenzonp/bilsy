import { createClient, type SupabaseClient } from "@supabase/supabase-js"

/**
 * The app's Supabase client, created once from the build-time `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` values.
 * The publishable key is public by design; it only identifies the project. Sessions (including refresh tokens) live
 * in the client's own storage and auto-refresh in the browser. Absent configuration means no client: the connect
 * screen says so instead of offering sign-in.
 */
let client: SupabaseClient | undefined | null

export function supabaseAuth() {
  if (client !== undefined) return client
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY
  client = url && key ? createClient(url, key, { auth: { flowType: "pkce", detectSessionInUrl: true } }) : null

  return client
}

export function isSupabaseConfigured() {
  return supabaseAuth() !== null
}

/** The current access token, refreshed by the client when expired; undefined when signed out or unconfigured. */
export async function supabaseAccessToken() {
  const auth = supabaseAuth()

  if (!auth) return undefined
  const { data } = await auth.auth.getSession()

  return data.session?.access_token
}
