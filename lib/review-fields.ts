export const publicColumns = "id,name,company,rating,text,source,created_at,is_published"
export const adminColumns = "id,name,company,rating,text,source,created_at,is_published,email,phone,is_featured,admin_notes"
export const videoColumns = "id,name,company,rating,text,video_url,is_published"
export const adminVideoColumns = "id,name,company,rating,text,video_url,is_published,created_at"

type Row = Record<string, unknown>

function pick(row: Row, columns: string) {
  return Object.fromEntries(columns.split(",").filter(key =>
    key in row && (row[key] === null || ["string", "number", "boolean"].includes(typeof row[key]))
  ).map(key => [key, row[key]]))
}

export const publicReview = (row: Row) => pick(row, "id,name,company,rating,text,source,created_at")
export const publicVideo = (row: Row) => pick(row, "id,name,company,rating,text,video_url")
export const adminReview = (row: Row) => pick(row, adminColumns)
export const adminVideo = (row: Row) => pick(row, adminVideoColumns)
export const published = (row: Row) => row.is_published === true

// Files exported from public Yandex pages predate the publication flag.
export const fromPublicFeed = (row: Row) => row && (row.is_published === undefined || published(row))

const submission = ["name", "company", "email", "phone", "rating", "text"]
const moderation = ["is_published", "is_featured", "admin_notes"]
const video = ["name", "company", "rating", "text", "video_url"]
const fields = {
  submission, moderation, video,
  edit: [...submission, ...moderation, "source"],
  videoEdit: [...video, "is_published"],
}

export function validReview(body: unknown, kind: keyof typeof fields): body is Record<string, any> {
  if (!body || typeof body !== "object" || Array.isArray(body) || !Object.keys(body).length) return false
  return Object.entries(body).every(([key, value]) => {
    if (!fields[kind].includes(key)) return false
    if (key.startsWith("is_")) return typeof value === "boolean"
    if (key === "rating") return ["string", "number"].includes(typeof value) && /^[1-5]$/.test(String(value))
    if (["company", "email", "phone", "admin_notes"].includes(key) && value === null) return true
    return typeof value === "string" && (!["name", "text", "video_url"].includes(key) || !!value.trim())
  })
}

export function invalidReview() {
  return Response.json({ error: "Invalid review" }, { status: 400 })
}

// Only basenames under the existing public export directory.
export function validImport(body: unknown, keys: string[]): body is Record<string, string> {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false
  return Object.entries(body).every(([key, value]) => {
    if (!keys.includes(key)) return false
    if (key === "companyId") return ["number", "string"].includes(typeof value) && /^\d+$/.test(String(value))
    if (typeof value !== "string" || /[\\/:*?"<>|\x00-\x1f]/.test(value) || /^[.-]/.test(value)) return false
    return key === "htmlFile" ? /\.html?$/i.test(value) : /\.json$/i.test(value)
  })
}
