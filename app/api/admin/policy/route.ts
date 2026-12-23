import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from "next/server"
import fs from "fs/promises"
import path from "path"

const POLICY_PATH = path.join(process.cwd(), "public", "policy.md")

export async function GET(request: Request) {
  const denied = requirePermission(request, "cms.read")
  if (denied) return denied
  try {
    const text = await fs.readFile(POLICY_PATH, "utf8")
    return NextResponse.json({ text })
  } catch (e) {
    return NextResponse.json({ error: "Не удалось прочитать политику." }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  const denied = requirePermission(req, "cms.write")
  if (denied) return denied
  try {
    const { text } = await req.json()
    await fs.writeFile(POLICY_PATH, text, "utf8")
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: "Не удалось сохранить политику." }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
