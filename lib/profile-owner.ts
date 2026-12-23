import { createClient } from "@supabase/supabase-js"
import { separateAccess } from "./access-policy"
import { databaseConfig, unavailable } from "./server-config"

export function profileResponse(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } })
}

export async function requireProfileOwner(request: Request, permission: "profile.self.read" | "profile.self.write") {
  const action = separateAccess[permission]
  if (!(action === "read" && ["GET", "HEAD"].includes(request.method)) &&
      !(action === "write" && request.method === "POST")) return profileResponse({ error: "Forbidden" }, 403)

  const token = /^Bearer ([^,\s]+)$/i.exec(request.headers.get("authorization") ?? "")?.[1]
  const unauthorized = () => profileResponse({ error: "Unauthorized" }, 401)
  if (!token) return unauthorized()
  const db = databaseConfig(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  if (!db) return unavailable()

  // Carry the same user token to PostgREST for the existing email RLS.
  const client = createClient(db.url, db.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      headers: { Authorization: "Bearer " + token },
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  })
  const { data: { user }, error } = await client.auth.getUser(token)
  if (error) return [400, 401, 403].includes(error.status ?? 0) ? unauthorized() : unavailable()
  if (!user?.id || !user.email || !user.email_confirmed_at || user.is_anonymous) return unauthorized()
  if (new URL(request.url).search) return profileResponse({ error: "Forbidden" }, 403)
  return { client, email: user.email }
}
