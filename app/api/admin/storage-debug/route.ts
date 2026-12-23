import { requirePermission } from "@/lib/permissions"
import { NextResponse } from "next/server"
import { getCmsStorageDiagnostics } from "@/lib/cms-storage"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function GET(request: Request) {
  const denied = requirePermission(request, "diagnostics.read")
  if (denied) return denied
  try {
    const status = await getCmsStorageDiagnostics([
      "homepage.json",
      "homepage-sections.json",
      "pricing-admin.json",
      "calculator-config.json",
      "header-config.json",
    ])
    return NextResponse.json({ success: true, ...status }, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
