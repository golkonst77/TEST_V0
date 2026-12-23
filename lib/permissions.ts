import { adminConfig } from "./server-config"
import { verifyAdmin } from "./auth"
import { adminGrants, type AdminPermission, type Permission } from "./access-policy"

// Use only with a server-verified identity. No wildcard or inherited grants.
export function hasPermission(role: unknown, permission: unknown): permission is AdminPermission {
  return role === "admin" && typeof permission === "string" &&
    Object.prototype.hasOwnProperty.call(adminGrants, permission)
}

export function requirePermission(request: Request, permission: Permission): Response | null {
  const identity = verifyAdmin(request)
  if (identity instanceof Response) return identity

  // Service actions are never part of the ordinary admin grants.
  if ((permission === "maintenance.execute" || permission === "diagnostics.test") &&
      identity.role === "admin" && request.method === "POST" &&
      (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") &&
      process.env.ADMIN_ALLOW_SERVICE_OPERATIONS === "1" && adminConfig()?.local) return null

  if (hasPermission(identity.role, permission)) {
    const action = adminGrants[permission]
    if (action === "read" && (request.method === "GET" || request.method === "HEAD")) return null
    if (action === "write" && ["POST", "PUT", "PATCH"].includes(request.method)) return null
    if (action === "delete" && request.method === "DELETE") return null
  }
  return Response.json({ error: "Недостаточно прав" }, {
    status: 403, headers: { "Cache-Control": "no-store" },
  })
}
