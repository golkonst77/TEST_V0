import jwt from "jsonwebtoken"
import { createHash, timingSafeEqual } from "node:crypto"
import { adminConfig, unavailable } from "./server-config"

const issuer = "prostoburo-admin"

export function login(username: unknown, password: unknown) {
  const config = adminConfig()
  if (!config || username !== "admin" || typeof password !== "string") return null
  const digest = (value: string) => createHash("sha256").update(value).digest()
  if (!timingSafeEqual(digest(password), digest(config.password))) return null
  return jwt.sign({ username, role: "admin" }, config.secret, {
    algorithm: "HS256", expiresIn: "24h", issuer,
  })
}

export function verifyToken(token: unknown) {
  const config = adminConfig()
  if (!config || typeof token !== "string") return null
  try {
    const payload = jwt.verify(token, config.secret, { algorithms: ["HS256"], issuer, maxAge: "24h" })
    if (typeof payload === "string" || typeof payload.exp !== "number" ||
        payload.username !== "admin" || payload.role !== "admin") return null
    return { username: payload.username, role: payload.role }
  } catch {
    return null
  }
}

export function isAuthenticated(request: Request): boolean {
  const header = request.headers.get("authorization")
  return !!header?.startsWith("Bearer ") && verifyToken(header.slice(7)) !== null
}

export function requireAdmin(request: Request) {
  if (!adminConfig()) return unavailable()
  if (!isAuthenticated(request)) {
    return Response.json({ error: "Требуется авторизация" }, { status: 401, headers: { "Cache-Control": "no-store" } })
  }
  return null
}
