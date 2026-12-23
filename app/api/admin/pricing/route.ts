import { requirePermission } from "@/lib/permissions"
import { type NextRequest, NextResponse } from "next/server"
import { writeCmsJson } from "@/lib/cms-storage"
import { normalizePricingPayload, PRICING_CONFIG_FILE, readPricing } from "@/lib/pricing-data"

export const dynamic = "force-dynamic"
export const revalidate = 0

export async function GET() {
  try {
    const { plans } = await readPricing()
    return NextResponse.json({
      plans: plans.filter(plan => plan.is_active).map(
        ({ id, group, name, price, period, description, features, is_popular }) =>
          ({ id, group, name, price, period, description, features, is_popular })
      ),
    }, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    })
  } catch (error) {
    console.error("Error fetching pricing data:")
    return NextResponse.json({ error: "Failed to fetch pricing data" }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  const denied = requirePermission(request, "pricing.write")
  if (denied) return denied
  try {
    const data = await request.json()
    if (!Array.isArray(data?.plans)) {
      return NextResponse.json({ error: "Invalid payload: plans array is required" }, { status: 400 })
    }

    const normalized = normalizePricingPayload(data)
    await writeCmsJson(PRICING_CONFIG_FILE, normalized)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error updating pricing:")
    return NextResponse.json({ error: "Failed to update pricing" }, { status: 500 })
  }
}
