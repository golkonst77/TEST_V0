import { NextResponse } from "next/server"
import { getSettings, type SiteSettings } from "@/lib/settings-store"

export const dynamic = "force-dynamic"
export const revalidate = 0

function publicSettings(settings: SiteSettings) {
  const { siteName, siteDescription, phone, email, address, telegram, vk, maintenanceMode,
    analyticsEnabled, quiz_mode, quiz_url, working_hours, logoType, logoImageUrl, logoText, logoShow } = settings
  const { monday_friday, saturday, sunday } = working_hours ?? {}
  return {
    siteName, siteDescription, phone, email, address, telegram, vk, maintenanceMode,
    analyticsEnabled, quiz_mode, quiz_url, working_hours: { monday_friday, saturday, sunday },
    logoType, logoImageUrl, logoText, logoShow,
    header: { logo: { show: logoShow ?? true, type: logoType || "text",
      imageUrl: logoImageUrl || "", text: logoText || siteName || "ПростоБюро" } },
  }
}

export async function GET() {
  try {
    const settings = await getSettings()
    return NextResponse.json(publicSettings(settings), {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    })
  } catch (error) {
    console.error("Error fetching public settings:")
    
    // Возвращаем локальные настройки вместо ошибки 500
    const fallbackSettings: SiteSettings = {
      siteName: "Просто Бюро",
      siteDescription: "Бухгалтерские услуги",
      phone: "+7 953 330-17-77",
      email: "urist40@gmail.com",
      address: "Калуга, Дзержинского 37, офис 20",
      telegram: "@prostoburo",
      vk: "vk.com/buh_urist",
      maintenanceMode: false,
      analyticsEnabled: true,
      quiz_mode: "custom",
      quiz_url: "#popup:marquiz_685a59bddc273b0019e372cd",
      working_hours: {
        monday_friday: "9:00 - 18:00",
        saturday: "По согласованию",
        sunday: "Выходной"
      },
      logoType: "text",
      logoImageUrl: "",
      logoText: "ПростоБюро",
      logoShow: true,
    }
    
    return NextResponse.json(publicSettings(fallbackSettings), {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    })
  }
}
