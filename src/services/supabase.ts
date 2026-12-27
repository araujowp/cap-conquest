import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | undefined

export function supabase() {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key || !URL.canParse(url) || key === 'sua-chave-publica') {
    throw new Error('Configure a URL e a chave pública do Supabase no ambiente.')
  }
  return client ??= createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    global: {
      fetch: (input, options) => {
        const timeout = AbortSignal.timeout(10000)
        const signal = options?.signal ? AbortSignal.any([options.signal, timeout]) : timeout
        return fetch(input, { ...options, signal })
      },
    },
  })
}

export async function identify() {
  const { auth } = supabase()
  const current = await auth.getSession()
  if (current.error) throw current.error
  if (current.data.session) return current.data.session.user.id
  const { data, error } = await auth.signInAnonymously()
  if (error || !data.user) throw error ?? new Error('Não foi possível iniciar a sessão.')
  return data.user.id
}
