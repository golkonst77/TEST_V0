import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: Request) {
  const denied = requirePermission(request, "diagnostics.read")
  if (denied) return denied
  try {
    // Проверяем переменные окружения
    const envCheck = {
      supabaseUrl: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
      serviceRoleKey: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
      adminEmailConfigured: Boolean(process.env.ADMIN_EMAIL?.trim())
    }

    return NextResponse.json({
      success: true,
      message: 'Тест API email доступен',
      environment: envCheck,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    console.error('Ошибка в тестовом API:')
    return NextResponse.json(
      { error: 'Ошибка тестирования' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const denied = requirePermission(request, "diagnostics.test")
  if (denied) return denied
  return NextResponse.json({ success: true })
}

export const dynamic = "force-dynamic"
