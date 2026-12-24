import { readFile } from "fs/promises"
import { join } from "path"
import { z } from "zod"
import { getCmsFileMeta, getCmsStoragePath, readCmsJson, writeCmsJson } from "@/lib/cms-storage"

export type SectionVisibilityState = "published" | "draft"
export interface SectionVisibilityConfig {
  desktop: SectionVisibilityState
  mobile: SectionVisibilityState
}
export type HomepageSectionsConfig = Record<string, SectionVisibilityConfig>

export const HOMEPAGE_SECTIONS_FILE = "homepage-sections.json"
const LEGACY_HOMEPAGE_SECTIONS_FILE = join(process.cwd(), "data", "homepage-sections.json")

export const DEFAULT_HOMEPAGE_SECTIONS: HomepageSectionsConfig = {
  hero: { desktop: "published", mobile: "published" },
  team: { desktop: "draft", mobile: "draft" },
  trust: { desktop: "published", mobile: "published" },
  cases: { desktop: "published", mobile: "published" },
  "case-detailed": { desktop: "published", mobile: "published" },
  comparison: { desktop: "published", mobile: "published" },
  "cta-final": { desktop: "published", mobile: "published" },
  about: { desktop: "published", mobile: "published" },
  services: { desktop: "published", mobile: "published" },
  calculator: { desktop: "published", mobile: "published" },
  pricing: { desktop: "published", mobile: "published" },
  reviews: { desktop: "published", mobile: "published" },
  guarantees: { desktop: "published", mobile: "published" },
  faq: { desktop: "published", mobile: "published" },
  news: { desktop: "published", mobile: "published" },
  contacts: { desktop: "published", mobile: "published" },
  technologies: { desktop: "published", mobile: "published" },
  "ai-documents": { desktop: "published", mobile: "published" },
  "ausn-blob": { desktop: "published", mobile: "published" },
  "risk-blob": { desktop: "published", mobile: "published" },
}

function normalizeSectionsConfig(raw: Record<string, unknown>): HomepageSectionsConfig {
  const normalized: HomepageSectionsConfig = {}
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") {
      normalized[key] = {
        desktop: value === "draft" ? "draft" : "published",
        mobile: value === "draft" ? "draft" : "published",
      }
      continue
    }
    if (typeof value === "object" && value !== null) {
      const val = value as Partial<SectionVisibilityConfig>
      normalized[key] = {
        desktop: val.desktop === "draft" ? "draft" : "published",
        mobile: val.mobile === "draft" ? "draft" : "published",
      }
    }
  }
  return normalized
}

const visibility = z.enum(["published", "draft"])
const sections = z.record(z.string(), z.union([
  visibility, z.object({ desktop: visibility, mobile: visibility }),
]))

export async function getHomepageSectionsConfig() {
  let source: "stored" | "legacy-fallback" | "default" = "stored"
  let path = getCmsStoragePath(HOMEPAGE_SECTIONS_FILE)
  let data: unknown
  try {
    data = await readCmsJson(HOMEPAGE_SECTIONS_FILE)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
    source = "default"
    data = DEFAULT_HOMEPAGE_SECTIONS
    if (process.env.NODE_ENV !== "production") {
      try {
        data = JSON.parse(await readFile(LEGACY_HOMEPAGE_SECTIONS_FILE, "utf8"))
        source = "legacy-fallback"
        path = LEGACY_HOMEPAGE_SECTIONS_FILE
      } catch (legacyError) {
        if ((legacyError as NodeJS.ErrnoException).code !== "ENOENT") throw legacyError
      }
    }
  }

  const normalized = normalizeSectionsConfig(sections.parse(data))
  const merged: HomepageSectionsConfig = { ...DEFAULT_HOMEPAGE_SECTIONS, ...normalized }
  const meta = await getCmsFileMeta(HOMEPAGE_SECTIONS_FILE)
  return {
    config: merged,
    diagnostics: {
      source,
      path,
      mtime: meta.mtime,
      size: meta.size,
    },
  }
}

export async function saveHomepageSectionsConfig(config: HomepageSectionsConfig) {
  const normalized = normalizeSectionsConfig(config as unknown as Record<string, unknown>)
  const merged: HomepageSectionsConfig = { ...DEFAULT_HOMEPAGE_SECTIONS, ...normalized }
  const writeResult = await writeCmsJson(HOMEPAGE_SECTIONS_FILE, merged)
  const meta = await getCmsFileMeta(HOMEPAGE_SECTIONS_FILE)
  return {
    ...writeResult,
    config: merged,
    diagnostics: {
      mtime: meta.mtime,
      size: meta.size,
    },
  }
}
