import { configured, unavailable } from "@/lib/server-config"
/**
 * @file: route.ts
 * @description: API endpoint для проверки reCAPTCHA токена
 * @dependencies: fetch
 * @created: 2024-12-19
 */

import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  try {
    const { token } = await request.json()

    if (typeof token !== "string" || !token.trim()) {
      return NextResponse.json(
        { error: 'reCAPTCHA token is required' },
        { status: 400 }
      )
    }

    const secretKey = process.env.RECAPTCHA_SECRET_KEY
    if (!configured(secretKey)) return unavailable()

    // Проверяем токен через Google reCAPTCHA API
    const verificationResponse = await fetch(
      'https://www.google.com/recaptcha/api/siteverify',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          secret: secretKey,
          response: token,
        }),
      }
    )

    const verificationData = await verificationResponse.json()

    if (!verificationResponse.ok || verificationData.success !== true) {
      return NextResponse.json(
        { error: 'reCAPTCHA verification failed' },
        { status: 400 }
      )
    }

    // Проверяем score (для reCAPTCHA v3)
    const score = verificationData.score
    const isHuman = score === undefined || (typeof score === "number" && score >= 0.5) // Порог для определения человека

    return NextResponse.json({
      success: true,
      score,
      isHuman,
    })
  } catch (error) {
    console.error('reCAPTCHA verification error:')
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
} 