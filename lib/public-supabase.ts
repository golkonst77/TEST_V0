import { createClient } from "@supabase/supabase-js"

function createPublicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  if (!url || !key) return null
  try {
    return createClient(url, key)
  } catch {
    return null
  }
}

export const publicSupabase = createPublicClient()
