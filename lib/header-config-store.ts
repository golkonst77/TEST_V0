import { readCmsJson, readCmsJsonStrict, writeCmsJson } from "@/lib/cms-storage"

export interface HeaderMenuItem {
  id: string
  title: string
  href: string
  show: boolean
  type?: "link" | "dropdown"
  children?: HeaderMenuItem[]
}

export interface HeaderConfigData {
  ctaText: string
  menuItems: HeaderMenuItem[]
}

const HEADER_CONFIG_FILE = "header-config.json"

const DEFAULT_HEADER_CONFIG: HeaderConfigData = {
  ctaText: "Получить консультацию",
  menuItems: [],
}

function normalizeMenuItem(raw: any): HeaderMenuItem | null {
  if (!raw || typeof raw !== "object") return null
  if (typeof raw.id !== "string" || typeof raw.title !== "string" || typeof raw.href !== "string") return null
  const children = Array.isArray(raw.children)
    ? raw.children.map(normalizeMenuItem).filter(Boolean) as HeaderMenuItem[]
    : undefined
  return {
    id: raw.id,
    title: raw.title,
    href: raw.href,
    show: raw.show !== false,
    type: raw.type === "dropdown" ? "dropdown" : "link",
    children: children && children.length > 0 ? children : undefined,
  }
}

function normalizeHeaderConfig(raw: any): HeaderConfigData {
  const menuItems = Array.isArray(raw?.menuItems) ? raw.menuItems.map(normalizeMenuItem).filter(Boolean) as HeaderMenuItem[] : []
  return {
    ctaText: typeof raw?.ctaText === "string" && raw.ctaText.trim().length > 0 ? raw.ctaText : DEFAULT_HEADER_CONFIG.ctaText,
    menuItems: menuItems.length > 0 ? menuItems : DEFAULT_HEADER_CONFIG.menuItems,
  }
}

export async function getHeaderConfig() {
  try {
    const strict = await readCmsJsonStrict<HeaderConfigData>(HEADER_CONFIG_FILE)
    return {
      config: normalizeHeaderConfig(strict.data),
      source: "stored" as const,
      path: strict.path,
    }
  } catch (error) {
    return {
      config: DEFAULT_HEADER_CONFIG,
      source: "default" as const,
      path: null,
    }
  }
}

export async function saveHeaderConfig(config: Pick<HeaderConfigData, "ctaText">) {
  // Сохраняем исходные поля, включая старые вложенные пункты меню.
  let data: Record<string, unknown> = {}
  try {
    data = await readCmsJson<Record<string, unknown>>(HEADER_CONFIG_FILE)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid header config")
  return writeCmsJson(HEADER_CONFIG_FILE, { ...data, ctaText: normalizeHeaderConfig(config).ctaText })
}
