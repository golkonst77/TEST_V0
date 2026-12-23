import { databaseConfig, unavailable } from "@/lib/server-config"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function couponDatabase() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;
  
  if (supabaseKey === process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null
  return databaseConfig(supabaseUrl, supabaseKey)
}

function getSupabaseClient() {
  const db = couponDatabase()
  if (!db) throw new Error("Coupon storage unavailable")
  return createClient(db.url, db.key)
}


// Интерфейс для купона
interface Coupon {
  id: number
  code: string
  phone: string
  discount: number
  business_type?: string
  createdAt: string
  used: boolean
  usedAt?: string
}

// POST - создание нового купона
export async function POST(request: NextRequest) {
  if (!couponDatabase()) return unavailable()
  try {
    const { code, phone, discount, business_type } = await request.json()
    
    if (!code || !phone || !discount) {
      return NextResponse.json(
        { error: 'Отсутствуют обязательные поля: code, phone, discount' },
        { status: 400 }
      )
    }

    const supabase = getSupabaseClient();
    
    const newCoupon = {
      code,
      phone,
      discount,
      business_type: business_type || null,
      created_at: new Date().toISOString(),
      used: false
    }
    
    const { data, error } = await supabase
      .from('coupons')
      .insert([newCoupon])
      .select()
      .single();
    
    if (error) {
      console.error('Ошибка Supabase при сохранении купона:');
      // Конфликт уникального кода купона
      if ((error as any).code === '23505') {
        return NextResponse.json(
          { error: 'Купон с таким кодом уже существует', code: (error as any).code, details: (error as any).details },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: 'Ошибка при сохранении купона', code: (error as any).code, message: "Ошибка операции", details: (error as any).details, hint: (error as any).hint },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, coupon: data });
  } catch (error) {
    console.error('Ошибка при сохранении купона:');
    return NextResponse.json(
      { error: 'Ошибка сервера при сохранении купона' },
      { status: 500 }
    );
  }
}

// GET - получение всех купонов
export async function GET(request: Request) {
  const denied = requirePermission(request, "coupons.read")
  if (denied) return denied
  if (!couponDatabase()) return unavailable()
  try {
    const supabase = getSupabaseClient();
    
    const { data, error } = await supabase
      .from('coupons')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (error) {
      console.error('Ошибка Supabase при получении купонов:');
      return NextResponse.json(
        { error: 'Ошибка при получении купонов: ' + error.message },
        { status: 500 }
      );
    }
    
    return NextResponse.json({ coupons: data || [] });
  } catch (error) {
    console.error('Ошибка при получении купонов:');
    return NextResponse.json(
      { error: 'Ошибка сервера при получении купонов' },
      { status: 500 }
    );
  }
}

// PUT - отметить купон как использованный
export async function PUT(request: NextRequest) {
  if (!couponDatabase()) return unavailable()
  try {
    const { code } = await request.json()
    
    if (!code) {
      return NextResponse.json(
        { error: 'Отсутствует код купона' },
        { status: 400 }
      )
    }

    const supabase = getSupabaseClient();
    
    const { data, error } = await supabase
      .from('coupons')
      .update({ 
        used: true, 
        used_at: new Date().toISOString() 
      })
      .eq('code', code)
      .select()
      .single();
    
    if (error) {
      console.error('Ошибка Supabase при обновлении купона:');
      return NextResponse.json(
        { error: 'Ошибка при обновлении купона: ' + error.message },
        { status: 500 }
      );
    }
    
    if (!data) {
      return NextResponse.json(
        { error: 'Купон не найден' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ success: true, coupon: data });
  } catch (error) {
    console.error('Ошибка при обновлении купона:');
    return NextResponse.json(
      { error: 'Ошибка сервера при обновлении купона' },
      { status: 500 }
    );
  }
}

export const dynamic = "force-dynamic"
