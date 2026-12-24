"use client"

import { useEffect, useState } from "react"
import type { PublicMember } from "@/lib/team"

export function Team() {
  const [members, setMembers] = useState<PublicMember[]>([])
  useEffect(() => {
    const controller = new AbortController()
    fetch("/api/team", { cache: "no-store", signal: controller.signal })
      .then(async response => { if (response.ok) setMembers((await response.json()).members) })
      .catch(() => undefined)
    return () => controller.abort()
  }, [])

  return (
    <section id="team" className="bg-white py-8 md:py-12">
      <div className="container mx-auto px-4 max-w-6xl">
        <h2 className="text-center text-2xl md:text-3xl font-bold text-gray-900">Команда</h2>
        {members.length > 0 && (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {members.map(({ name, position, skills, photo }, index) => (
              <article key={index} className="rounded-xl border bg-white overflow-hidden break-words">
                {photo && <img src={photo} alt={name} loading="lazy"
                  className="w-full aspect-[4/5] object-cover object-top" onError={e => { e.currentTarget.hidden = true }} />}
                <div className="p-5">
                  <h3 className="text-xl font-semibold">{name}</h3>
                  <p className="mt-1 font-medium text-indigo-700">{position}</p>
                  <p className="mt-3 whitespace-pre-line text-gray-600">{skills}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
