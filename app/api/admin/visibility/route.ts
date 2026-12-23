import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import { saveHomepageSectionsConfig } from "@/lib/visibility-store"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const revalidate = 0

export async function POST(request: NextRequest) {
  const denied = requirePermission(request, "cms.publish")
  if (denied) return denied
  try {
    const sectionsConfig = await request.json()
    console.log("VISIBILITY API RECEIVED")
    const saved = await saveHomepageSectionsConfig(sectionsConfig)
    console.log("VISIBILITY SAVED CONFIG")
    
    return NextResponse.json({ 
      success: true, 
      message: 'Настройки видимости сохранены',
      savedAt: saved.savedAt,
      config: saved.config,
      diagnostics: saved.diagnostics,
      savedTo: saved.path,
    })
  } catch (error) {
    console.error('Error saving visibility config:')
    return NextResponse.json(
      { 
        success: false, 
        message: 'Ошибка сохранения настроек видимости'
      },
      { status: 500 }
    )
  }
}
