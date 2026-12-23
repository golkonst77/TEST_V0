// Read at the point of use. Public rendering must not depend on private settings.
export function configured(value: string | undefined): value is string {
  return !!value && value === value.trim() && !/[\r\n\0]/.test(value)
    && !/^(?:undefined|null|<.*>|change[-_ ]?me.*|replace[-_ ].*|your[-_ ].*|placeholder.*)$/i.test(value)
}

export function strongSecret(value: string | undefined, minLength = 32): value is string {
  return configured(value) && value.length >= minLength && new Set(value).size >= 6
}

// Edge-safe readiness check. Only Node handlers open the database.
export function adminConfig() {
  const origin = process.env.ADMIN_ORIGIN
  const username = process.env.ADMIN_USERNAME ?? "admin"
  if (!configured(origin) || !configured(username) || !configured(process.env.CMS_STORAGE_DIR)
    || !/^scrypt:16384:8:1:[a-f0-9]{32}:[a-f0-9]{64}$/.test(process.env.ADMIN_PASSWORD_HASH ?? "")) return null
  try {
    const url = new URL(origin)
    if (url.origin !== origin) return null
    const secure = url.protocol === "https:"
    const local = process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    if (!secure && !(local && url.protocol === "http:")) return null
    if (!local && process.env.ADMIN_TRUST_PROXY !== "1") return null
    return { origin, secure, local }
  } catch {
    return null
  }
}

export function unavailable() {
  return Response.json(
    { success: false, valid: false, message: "Сервис временно недоступен" },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  )
}

export function databaseConfig(url: string | undefined, key: string | undefined) {
  if (!configured(url) || !configured(key)) return null
  try {
    const parsed = new URL(url)
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return null
    if (parsed.protocol !== "https:" &&
        !(parsed.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname))) return null
    return { url, key }
  } catch {
    return null
  }
}

export function adminDatabase() {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY === process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null
  return databaseConfig(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY)
}

export function newsletterDatabase() {
  if (process.env.SUPABASE_KEY === process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null
  return databaseConfig(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_KEY)
}

export function sendsayConfigured() {
  return configured(process.env.SENDSAY_API_KEY) ||
    (configured(process.env.SENDSAY_LOGIN) && configured(process.env.SENDSAY_PASSWORD))
}
