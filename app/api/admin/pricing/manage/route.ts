import { requirePermission } from "@/lib/permissions"
import { readPricing } from "@/lib/pricing-data"
import { unavailable } from "@/lib/server-config"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const denied = requirePermission(request, "pricing.read")
  if (denied) return denied
  try {
    return Response.json(await readPricing(), { headers: { "Cache-Control": "private, no-store" } })
  } catch {
    return unavailable()
  }
}
