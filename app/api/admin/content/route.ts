import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import { getHomepageSectionsConfig, saveHomepageSectionsConfig } from "@/lib/visibility-store"

import { sections } from "@/lib/homepage-sections"

// Стабильные идентификаторы прежнего API не зависят от позиции на странице.
const ids: Record<typeof sections[number]["key"], number> = {
  "hero": 1,
  "about": 2,
  "services": 3,
  "calculator": 4,
  "pricing": 5,
  "reviews": 6,
  "guarantees": 7,
  "faq": 8,
  "news": 9,
  "contacts": 10,
  "technologies": 11,
  "ai-documents": 12,
  "ausn-blob": 13,
  "risk-blob": 14,
  "trust": 15,
  "team": 16,
  "cases": 17,
  "case-detailed": 18,
  "comparison": 19,
  "cta-final": 20,
}
const SECTIONS_INFO = sections.map(({ key, title, description, icon }) => ({
  id: ids[key], key, title, description, icon,
}))

async function buildSectionsResponse() {
  const { config } = await getHomepageSectionsConfig()
  const now = new Date().toISOString().split("T")[0]
  return SECTIONS_INFO.map((section) => ({
    ...section,
    status: config[section.key]?.desktop === "draft" ? "draft" : "published",
    updated: now,
  }))
}

export async function GET(request: Request) {
  const denied = requirePermission(request, "cms.read")
  if (denied) return denied
  try {
    const sections = await buildSectionsResponse()
    return NextResponse.json(sections)
  } catch (error) {
    console.error('Error fetching sections:')
    return NextResponse.json({ error: 'Failed to fetch sections' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const denied = requirePermission(request, "cms.publish")
  if (denied) return denied
  try {
    const body = await request.json()
    const { action, sectionId } = body

    if (action === 'toggle-status') {
      const section = SECTIONS_INFO.find(s => s.id === sectionId)
      if (!section) {
        return NextResponse.json({ error: 'Section not found' }, { status: 404 })
      }

      const { config } = await getHomepageSectionsConfig()
      const current = config[section.key] || { desktop: "published", mobile: "published" }
      const nextStatus = current.desktop === "published" ? "draft" : "published"
      const nextConfig: typeof config = {
        ...config,
        [section.key]: { desktop: nextStatus, mobile: nextStatus },
      }
      await saveHomepageSectionsConfig(nextConfig)

      const updatedSection = {
        ...section,
        status: nextStatus,
        updated: new Date().toISOString().split("T")[0],
      }

      return NextResponse.json({ 
        success: true, 
        section: updatedSection,
        message: `Секция "${section.title}" ${nextStatus === 'published' ? 'включена' : 'отключена'}`
      })
    }

    if (action === 'update-order') {
      return NextResponse.json({ 
        success: true, 
        message: 'Порядок секций сохраняется в текущем UI и не влияет на visibility'
      })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error) {
    console.error('Error updating section:')
    return NextResponse.json({ error: 'Failed to update section' }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
