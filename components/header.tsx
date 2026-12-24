"use client"

import { useState, useEffect, useMemo } from "react"
import { DesktopNavigation } from "./desktop-navigation"
import { navigationItems } from "@/lib/homepage-sections"
import { Button } from "@/components/ui/button"
import { Phone, MessageCircle, Menu, X } from "lucide-react"
import { useCruiseClick } from "@/hooks/use-cruise-click"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Mail, Lock, User, FileText, Loader2 } from "lucide-react"
import { Logo } from "./logo"
import { ReCAPTCHAComponent } from "./recaptcha"
import { useHomepageSections } from "@/hooks/use-homepage-sections"
import { useDeviceType } from "@/hooks/use-device-type"

export const Header = () => {
  const { handleCruiseClick } = useCruiseClick()
  const [authOpen, setAuthOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [settings, setSettings] = useState<any>(null)
  const [ctaText, setCtaText] = useState("Получить консультацию")
  const { sectionsConfig } = useHomepageSections()
  const deviceType = useDeviceType()
  const phone = settings?.phone?.trim() || ""
  const phoneHref = phone ? `tel:${phone.replace(/\s/g, "")}` : undefined

  useEffect(() => {
    const controller = new AbortController()
    const fetchSettings = async () => {
      try {
        const [settingsResponse, headerConfigResponse] = await Promise.all([
          fetch('/api/settings', {
            cache: "no-store",
            signal: controller.signal,
          }),
          fetch('/api/header-config', {
            cache: "no-store",
            signal: controller.signal,
          }),
        ])
        if (settingsResponse.ok) {
          const data = await settingsResponse.json()
          setSettings(data)
        }
        if (headerConfigResponse.ok) {
          const headerData = await headerConfigResponse.json()
          if (typeof headerData?.ctaText === "string" && headerData.ctaText.trim().length > 0) {
            setCtaText(headerData.ctaText)
          }
        }
      } catch (error) {
        if (!(error instanceof Error && error.name === "AbortError")) {
          console.error('Error fetching settings:', error)
        }
      }
    }
    fetchSettings()
    return () => controller.abort()
  }, [])

  const items = useMemo(() => navigationItems(sectionsConfig, deviceType), [sectionsConfig, deviceType])

  return (
    <header className="sticky top-0 z-50 has-[button[aria-expanded=true]]:z-[70] w-full border-b bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/60">
      <div className="container mx-auto px-4 flex items-center justify-between gap-4 h-16 md:h-20">
        {/* Logo */}
        <div className="min-w-0 max-w-[65%] lg:max-w-[25%]">
          <Logo className="min-w-0 [&>span]:truncate" />
        </div>

        {/* Desktop Navigation */}
        <DesktopNavigation items={items} />

        {/* Mobile Menu Button */}
        <button
          className="lg:hidden p-2 rounded-lg hover:bg-gray-100 transition-colors"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-expanded={mobileMenuOpen}
          aria-label={mobileMenuOpen ? "Закрыть меню" : "Открыть меню"}
        >
          {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>

        {/* Right side widgets */}
        <div className="hidden lg:flex min-w-0 max-w-[55%] items-center space-x-6">
          {/* Быстрые контакты: телефон, Telegram, VK */}
          <div className="flex min-w-0 items-center space-x-4">
            <a
              href={phoneHref}
              className="flex min-w-0 items-center space-x-2 text-gray-700 hover:text-blue-600 transition-colors"
            >
              <Phone className="h-4 w-4" />
              <span className="hidden truncate xl:inline">{phone}</span>
            </a>
            <a
              href="https://t.me/prostoburo"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center text-gray-700 hover:text-blue-600 transition-colors"
              aria-label="Telegram"
            >
              <MessageCircle className="h-4 w-4 text-blue-500 hover:text-blue-600 transition-colors" />
            </a>
          </div>

          {/* CTA Button */}
          <div className="flex min-w-0 items-center">
            <Button
              onClick={handleCruiseClick}
              className="min-w-0 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold px-6 py-2 rounded-lg hover:from-blue-700 hover:to-purple-700 transition-all duration-300 shadow-lg hover:shadow-xl"
            >
              <span className="truncate">{ctaText}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-t max-h-[calc(100dvh-5rem)] overflow-y-auto">
          <div className="container mx-auto px-4 py-4">
            <nav aria-label="Разделы сайта" className="space-y-2">
              {items.map(item => (
                <a
                  key={item.key}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="block rounded-lg px-4 py-2 text-gray-700 hover:bg-gray-100"
                >
                  {item.title}
                </a>
              ))}
              <div className="pt-4 border-t">
                <a
                  href={phoneHref}
                  className="flex items-center space-x-2 px-4 py-2 break-all text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <Phone className="h-4 w-4" />
                  <span>{phone}</span>
                </a>
                <a
                  href="https://t.me/prostoburo"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center space-x-2 px-4 py-2 break-all text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                  aria-label="Telegram"
                >
                  <MessageCircle className="h-4 w-4 text-blue-500 hover:text-blue-600 transition-colors" />
                </a>
                <Button
                  onClick={() => {
                    handleCruiseClick()
                    setMobileMenuOpen(false)
                  }}
                  className="w-full mt-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold px-6 py-2 rounded-lg hover:from-blue-700 hover:to-purple-700 transition-all duration-300"
                >
                  <span className="truncate">{ctaText}</span>
                </Button>
              </div>
            </nav>
          </div>
        </div>
      )}
    </header>
  )
}
