import { adminConfig, unavailable } from "./server-config"
import { openAdminSessions } from "./admin-session-store"
import { checkAdminCsrf } from "./admin-csrf"

type Sessions = Exclude<ReturnType<typeof openAdminSessions>, { status: 503 }>

// Next may bundle this module separately for each route. Share one Node connection.
const state = globalThis as typeof globalThis & { adminSessions?: { key: string, store: Sessions } }

function sessions() {
  const key = JSON.stringify([process.env.CMS_STORAGE_DIR, process.env.ADMIN_USERNAME, process.env.ADMIN_PASSWORD_HASH])
  const previous = state.adminSessions
  if (previous?.key === key) return previous.store
  if (previous) {
    process.off("exit", previous.store.close)
    previous.store.close()
    delete state.adminSessions
  }
  const store = openAdminSessions()
  if ("status" in store) return null
  state.adminSessions = { key, store }
  process.once("exit", store.close)
  return store
}

export function adminRequest(request: Request) {
  const config = adminConfig()
  if (!config) return unavailable()
  const denied = checkAdminCsrf(request, config.origin)
  if (denied) return denied
  const store = sessions()
  if (!store) return unavailable()

  const name = config.secure ? "__Host-admin_session" : "admin_session_local"
  const cookies = (request.headers.get("cookie") ?? "").split(";").map(v => v.trim())
    .filter(v => v.startsWith(name + "="))
  if (cookies.length > 1) return Response.json({ valid: false }, { status: 400, headers: { "Cache-Control": "no-store" } })
  const token = cookies[0]?.slice(name.length + 1)
  function cookie(value = "", expires = 0) {
    return name + "=" + value + "; Path=/; HttpOnly; SameSite=Strict" +
      (config!.secure ? "; Secure" : "") + "; Expires=" + new Date(expires).toUTCString() +
      (expires ? "" : "; Max-Age=0")
  }
  return { store, token, cookie, local: config.local }
}

export function verifyAdmin(request: Request) {
  const context = adminRequest(request)
  if (context instanceof Response) return context
  const result = context.store.verify(context.token)
  if (result.status === 503) return unavailable()
  if (result.status === 401) {
    return Response.json({ valid: false, error: "Требуется авторизация" },
      { status: 401, headers: { "Cache-Control": "no-store" } })
  }
  return { username: result.username, role: "admin" }
}

export function requireAdmin(request: Request) {
  const result = verifyAdmin(request)
  return result instanceof Response ? result : null
}
