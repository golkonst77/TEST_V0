import { NextResponse } from "next/server"
import { publicMembers, readTeam } from "@/lib/team"
import { getHomepageSectionsConfig } from "@/lib/visibility-store"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const { config: { team } } = await getHomepageSectionsConfig()
    const active = team.desktop === "published" || team.mobile === "published"
    const members = active ? publicMembers((await readTeam()).members) : []
    return NextResponse.json({ members }, { headers: { "Cache-Control": "no-store" } })
  } catch {
    return NextResponse.json({ error: "Не удалось загрузить команду" }, { status: 500 })
  }
}
