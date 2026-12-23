import { requirePermission } from "@/lib/permissions"
import { tableStatus } from "@/lib/diagnostics"

export async function GET(request: Request) {
  const denied = requirePermission(request, "diagnostics.read")
  if (denied) return denied
  return tableStatus("reviews")
}

export const dynamic = "force-dynamic"
