import { createClient } from "@supabase/supabase-js"
import { adminDatabase, unavailable } from "./server-config"

// Called only after diagnostics.read. HEAD returns no rows or customer fields.
export async function tableStatus(table: "settings" | "reviews" | "checklists") {
  const db = adminDatabase()
  if (!db) return unavailable()
  try {
    const { error, count } = await createClient(db.url, db.key)
      .from(table).select("id", { head: true, count: "exact" })
    if (error) return unavailable()
    return Response.json({ success: true, exists: true, count }, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch {
    return unavailable()
  }
}
