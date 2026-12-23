import { requirePermission } from "@/lib/permissions"
import { type NextRequest, NextResponse } from "next/server"
import { getHeroConfig, saveHeroConfig } from "@/lib/homepage-store"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const revalidate = 0

export async function GET(request: Request) {
  const denied = requirePermission(request, "cms.read")
  if (denied) return denied
  try {
    const { config, diagnostics } = await getHeroConfig()
    console.log("API: Отправка настроек главной страницы")

    return NextResponse.json({
      success: true,
      hero: config,
      diagnostics,
    })
  } catch (error) {
    console.error("Ошибка получения настроек главной страницы:")
    return NextResponse.json({ success: false, message: "Ошибка сервера" }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  const denied = requirePermission(request, "cms.write")
  if (denied) return denied
  try {
    const body = await request.json()
    console.log("API RECEIVED BODY")

    const updatedConfig = (body && typeof body === "object" && "hero" in body ? (body as any).hero : body) as unknown

    if (!updatedConfig || typeof updatedConfig !== "object") {
      return NextResponse.json({ success: false, message: "Неверные данные" }, { status: 400 })
    }

    const saved = await saveHeroConfig(updatedConfig as any)
    console.log("Saved homepage config")

    return NextResponse.json({
      success: true,
      message: "Настройки главной страницы сохранены",
      hero: updatedConfig,
      savedTo: saved.path,
      savedAt: saved.savedAt,
      diagnostics: saved.diagnostics,
    })
  } catch (error) {
    console.error("Ошибка сохранения настроек главной страницы:")
    return NextResponse.json({ 
      success: false, 
      message: "Ошибка сервера"
    }, { status: 500 })
  }
}
