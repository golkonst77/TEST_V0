import { z } from "zod"
import { readCmsJson, writeCmsJson } from "@/lib/cms-storage"
import { uploadFileExists } from "@/lib/uploads-storage"

const member = z.object({
  name: z.string().trim().min(1).max(120),
  position: z.string().trim().min(1).max(160),
  skills: z.string().trim().min(1).max(1200),
  photo: z.string().max(264).regex(/^\/uploads\/[a-z0-9_-][a-z0-9._-]*\.(?:jpe?g|png|webp)$/i).or(z.literal("")),
  order: z.number().int().min(0).max(9999),
  visible: z.boolean(),
}).strict()

export type Member = z.infer<typeof member>
export type PublicMember = Pick<Member, "name" | "position" | "skills" | "photo">
export const teamSchema = z.object({ members: z.array(member).max(100) }).strict()
const file = "team.json"

export async function readTeam() {
  try {
    return teamSchema.parse(await readCmsJson(file))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { members: [] }
    throw error
  }
}

export async function saveTeam(input: unknown) {
  const data = teamSchema.parse(input)
  for (const { photo } of data.members) {
    if (photo && !(await uploadFileExists(photo.slice("/uploads/".length)))) return null
  }
  await readTeam() // Не затираем повреждённый или недоступный файл.
  await writeCmsJson(file, data)
  return data
}

export function publicMembers(members: Member[]): PublicMember[] {
  return members.filter(m => m.visible).sort((a, b) => a.order - b.order)
    .map(({ name, position, skills, photo }) => ({ name, position, skills, photo }))
}
