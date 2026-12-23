import { profileResponse, requireProfileOwner } from "@/lib/profile-owner"
import { unavailable } from "@/lib/server-config"

export const dynamic = "force-dynamic"

const writable = ["name", "phone", "question", "files"]
const columns = "email,name,phone,question,files,avatar_url"
const fileKeys = ["id", "name", "url", "size", "type", "uploaded_at"]

function safeLink(value: unknown) {
  if (typeof value !== "string") return false
  try {
    return new URL(value, "https://local.invalid").protocol === "https:" &&
      (value.startsWith("https://") || /^\/(?![\/\\])/.test(value))
  } catch {
    return false
  }
}

function fileView(file: Record<string, unknown>) {
  if (!file || typeof file.name !== "string" || !safeLink(file.url)) return null
  return Object.fromEntries(fileKeys.filter(key => typeof file[key] === "string" ||
    (key === "size" && typeof file[key] === "number")).map(key => [key, file[key]]))
}

function result(row: Record<string, unknown>, owner: string) {
  if (row.email !== owner) return unavailable()
  const { email, name, phone, question, files, avatar_url } = row
  return profileResponse({ email, name, phone, question,
    files: Array.isArray(files) ? files.map(fileView).filter(Boolean) : [],
    avatar_url: safeLink(avatar_url) ? avatar_url : null })
}

export async function GET(request: Request) {
  try {
    const owner = await requireProfileOwner(request, "profile.self.read")
    if (owner instanceof Response) return owner
    const { data, error } = await owner.client.from("user_profiles")
      .select(columns).eq("email", owner.email).maybeSingle()
    if (error) return unavailable()
    return data ? result(data, owner.email) : profileResponse(null)
  } catch {
    return unavailable()
  }
}

export async function POST(request: Request) {
  try {
    const owner = await requireProfileOwner(request, "profile.self.write")
    if (owner instanceof Response) return owner
    const body = await request.json().catch(() => null)
    const invalid = () => profileResponse({ error: "Invalid profile" }, 400)
    if (!body || typeof body !== "object" || Array.isArray(body) || !Object.keys(body).length) return invalid()
    if ("email" in body || "id" in body || "user_id" in body) return profileResponse({ error: "Forbidden" }, 403)
    const values: Record<string, unknown> = { email: owner.email }
    for (const [key, value] of Object.entries(body)) {
      if (!writable.includes(key)) return invalid()
      if (key === "files") {
        if (!Array.isArray(value) || value.some(file => !fileView(file) ||
          Object.keys(file).some(k => !fileKeys.includes(k)))) return invalid()
        values.files = value.map(fileView)
      } else {
        if (value !== null && typeof value !== "string") return invalid()
        values[key] = value
      }
    }
    const { data, error } = await owner.client.from("user_profiles")
      .upsert(values, { onConflict: "email" }).select(columns).single()
    return error || !data ? unavailable() : result(data, owner.email)
  } catch {
    return unavailable()
  }
}
