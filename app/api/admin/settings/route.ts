import { requirePermission } from "@/lib/permissions"
import { type NextRequest, NextResponse } from "next/server"
import { getSettings, updateSettings } from "@/lib/settings-store"

export const dynamic = "force-dynamic"
export const revalidate = 0

export async function GET(request: Request) {
  const denied = requirePermission(request, "settings.read")
  if (denied) return denied
  try {
    const settings = await getSettings()
    return NextResponse.json(settings, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    })
  } catch (error) {
    console.error("Error fetching settings:")
    return NextResponse.json({ error: "Ошибка получения настроек" }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  const denied = requirePermission(request, "settings.write")
  if (denied) return denied
  try {
    const body = await request.json()

    // Маппинг полей для интерфейса SiteSettings
    const settingsToUpdate = {
      siteName: body.siteName,
      siteDescription: body.siteDescription,
      phone: body.phone,
      email: body.email,
      address: body.address,
      telegram: body.telegram,
      vk: body.vk,
      maintenanceMode: body.maintenanceMode,
      analyticsEnabled: body.analyticsEnabled,
      quiz_mode: body.quiz_mode,
      quiz_url: body.quiz_url,
      working_hours: body.working_hours,
      logoType: body.logoType,
      logoImageUrl: body.logoImageUrl,
      logoText: body.logoText,
      logoShow: body.logoShow,
      admin_email: body.adminEmail
    }

    // Обновляем настройки
    const updatedSettings = await updateSettings(settingsToUpdate)

    if (!updatedSettings) {
      console.error("updateSettings returned null or undefined")
      return NextResponse.json({ 
        error: "Не удалось сохранить настройки в базе данных",
        details: "updateSettings returned null"
      }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      message: "Настройки успешно сохранены",
      settings: updatedSettings,
    }, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
      },
    })
  } catch (error) {
    console.error("Error saving settings:")
    const errorMessage = "Неизвестная ошибка"
    return NextResponse.json({ 
      error: "Ошибка сохранения настроек",
      details: errorMessage
    }, { status: 500 })
  }
}

// Некоторые прокси/фаерволы могут блокировать PUT. Дублируем логику на POST.
export async function POST(request: NextRequest) {
  const denied = requirePermission(request, "settings.write")
  if (denied) return denied
  try {
    const body = await request.json()

    const settingsToUpdate = {
      siteName: body.siteName,
      siteDescription: body.siteDescription,
      phone: body.phone,
      email: body.email,
      address: body.address,
      telegram: body.telegram,
      vk: body.vk,
      maintenanceMode: body.maintenanceMode,
      analyticsEnabled: body.analyticsEnabled,
      quiz_mode: body.quiz_mode,
      quiz_url: body.quiz_url,
      working_hours: body.working_hours,
      logoType: body.logoType,
      logoImageUrl: body.logoImageUrl,
      logoText: body.logoText,
      logoShow: body.logoShow,
      admin_email: body.adminEmail
    }

    const updatedSettings = await updateSettings(settingsToUpdate)

    if (!updatedSettings) {
      return NextResponse.json({ error: "Не удалось сохранить настройки в базе данных" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      message: "Настройки успешно сохранены",
      settings: updatedSettings,
    })
  } catch (error) {
    console.error("Error saving settings (POST):")
    const errorMessage = "Неизвестная ошибка"
    return NextResponse.json({ error: "Ошибка сохранения настроек", details: errorMessage }, { status: 500 })
  }
}
