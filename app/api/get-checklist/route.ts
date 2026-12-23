import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

export async function POST(request: Request) {
  try {
    // Проверяем наличие переменных окружения
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (!supabaseUrl || !supabaseKey) {
      console.log("Supabase environment variables not found - using fallback")
      return NextResponse.json({ 
        error: "Активный чек-лист не найден",
        message: "Supabase не настроен"
      }, { status: 404 })
    }

    const supabase = createClient(supabaseUrl, supabaseKey)

    // Получаем активный чек-лист (только один может быть активным)
    const { data: checklist, error } = await supabase
      .from("checklists")
      .select("name,file_url,is_active")
      .eq("is_active", true)
      .single()

    if (error || checklist?.is_active !== true) {
      console.error("Ошибка получения активного чек-листа:")
      return NextResponse.json(
        { error: "Активный чек-лист не найден" },
        { status: 404 }
      )
    }

    // Получаем публичный URL файла из Storage
    const { data: { publicUrl } } = supabase.storage
      .from("checklists")
      .getPublicUrl(checklist.file_url)

    // Возвращаем чек-лист с полным URL файла
    return NextResponse.json({ 
      checklist: {
        name: checklist.name,
        file_url: publicUrl
      }
    })
  } catch (error) {
    console.error("Ошибка сервера:")
    return NextResponse.json({ error: "Ошибка сервера" }, { status: 500 })
  }
} 