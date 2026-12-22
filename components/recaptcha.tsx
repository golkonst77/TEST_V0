"use client"

import ReCAPTCHA from "react-google-recaptcha"

interface ReCAPTCHAProps {
  onVerify: (token: string | null) => void
  className?: string
}

export function ReCAPTCHAComponent({ onVerify, className }: ReCAPTCHAProps) {
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY?.trim()
  if (!siteKey) return <p>Проверка временно недоступна</p>
  return <ReCAPTCHA className={className} sitekey={siteKey} onChange={onVerify}
    onExpired={() => onVerify(null)} onErrored={() => onVerify(null)} />
}

export default ReCAPTCHAComponent
