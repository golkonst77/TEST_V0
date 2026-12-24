"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import type { HomepageSectionsConfig } from "@/lib/visibility-store"
import { usePathname } from "next/navigation"
import type { RequestDeviceHint } from "@/lib/request-device"

export type SiteRuntimeBootstrap = {
  initialSectionsConfig: HomepageSectionsConfig
  initialDeviceHint: RequestDeviceHint
}

const SiteRuntimeContext = createContext<{
  sectionsConfig: HomepageSectionsConfig
  initialDeviceHint: RequestDeviceHint
} | null>(null)

export function SiteRuntimeProvider({
  initialSectionsConfig,
  initialDeviceHint,
  children,
}: SiteRuntimeBootstrap & { children: ReactNode }) {
  const pathname = usePathname()
  const [sectionsConfig, setSectionsConfig] = useState(initialSectionsConfig)

  // Один снимок CMS для шапки, главной и плавающих кнопок.
  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      try {
        const response = await fetch("/api/homepage-sections", { cache: "no-store", signal: controller.signal })
        if (!response.ok) throw new Error("Failed to load sections")
        const config: HomepageSectionsConfig = await response.json()
        if (!controller.signal.aborted) setSectionsConfig(config)
      } catch {
        if (!controller.signal.aborted) console.error("Failed to refresh homepage sections")
      }
    }
    void refresh()
    return () => controller.abort()
  }, [initialSectionsConfig, pathname])

  return (
    <SiteRuntimeContext.Provider value={{ sectionsConfig, initialDeviceHint }}>
      {children}
    </SiteRuntimeContext.Provider>
  )
}

export function useSiteRuntimeBootstrap() {
  return useContext(SiteRuntimeContext)
}
