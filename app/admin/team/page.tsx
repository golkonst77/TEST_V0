"use client"

import { useEffect, useState } from "react"
import { AdminLayout } from "@/components/admin-layout"
import { adminFetch } from "@/lib/admin-fetch"
import type { Member } from "@/lib/team"

const endpoint = "/api/admin/team"
const field = "block w-full border rounded-md p-2"
const button = "rounded-md border bg-white px-4 py-2"

export default function TeamEditor() {
  const [members, setMembers] = useState<Member[]>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("Загрузка…")
  useEffect(() => {
    adminFetch(endpoint, { cache: "no-store" }).then(async response => {
      if (!response.ok) throw Error()
      setMembers((await response.json()).members)
      setMessage("")
    }).catch(() => setMessage("Не удалось загрузить команду. Проверьте вход в админку."))
  }, [])

  function change(index: number, patch: Partial<Member>) {
    setMembers(list => list?.map((row, i) => i === index ? { ...row, ...patch } : row))
    setMessage("Есть несохранённые изменения")
  }

  async function upload(index: number, file: File) {
    setBusy(true)
    setMessage("Загрузка фото…")
    try {
      const body = new FormData()
      body.append("file", file)
      const response = await adminFetch("/api/admin/upload", { method: "POST", body })
      const data = await response.json()
      if (!response.ok) throw Error()
      change(index, { photo: data.url })
    } catch {
      setMessage("Ошибка загрузки. Выберите JPEG, PNG или WebP до 5 МБ.")
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    setBusy(true)
    try {
      const response = await adminFetch(endpoint, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ members }),
      })
      const data = await response.json()
      if (!response.ok) return setMessage(data.error || "Ошибка сохранения")
      setMembers(data.members)
      setMessage("Команда сохранена")
    } catch {
      setMessage("Не удалось сохранить команду")
    } finally {
      setBusy(false)
    }
  }

  return (
    <AdminLayout>
      <h1 className="text-2xl font-bold mb-3">Команда</h1>
      <p>Порядок от меньшего к большему. Публикация раздела для каждого устройства задаётся в
        <a className="underline" href="/admin/visibility"> видимости секций</a>.</p>
      <p>Загружайте только разрешённые к публикации фото. Файл сразу доступен по ссылке, даже у скрытой карточки.</p>
      {members && <form onSubmit={event => { event.preventDefault(); void save() }}>
        <fieldset disabled={busy} className="space-y-5 my-5">
          {members.map((m, i) => (
            <div key={i} className="grid gap-3 p-5 rounded-xl border bg-white sm:grid-cols-2">
              <label>Имя<input className={field} required maxLength={120} value={m.name}
                onChange={e => change(i, { name: e.target.value })} /></label>
              <label>Должность<input className={field} required maxLength={160} value={m.position}
                onChange={e => change(i, { position: e.target.value })} /></label>
              <label className="sm:col-span-2">Компетенции<textarea className={field} required maxLength={1200}
                value={m.skills} onChange={e => change(i, { skills: e.target.value })} /></label>
              <label>Порядок<input className={field} type="number" required min={0} max={9999} value={m.order}
                onChange={e => change(i, { order: Number(e.target.value) })} /></label>
              <label>Фото до 5 МБ<input className={field} type="file" accept="image/jpeg,image/png,image/webp"
                onChange={e => {
                  const file = e.target.files?.[0]
                  e.target.value = ""
                  if (file) void upload(i, file)
                }} /></label>
              {m.photo && <div className="sm:col-span-2 flex gap-3 items-center">
                <img src={m.photo} className="w-24 rounded" alt="Фото для карточки" />
                <button type="button" className={button} onClick={() => change(i, { photo: "" })}>Убрать фото</button>
              </div>}
              <label><input type="checkbox" checked={m.visible}
                onChange={e => change(i, { visible: e.target.checked })} /> Показывать на сайте</label>
              <button type="button" className="text-red-700" onClick={() => {
                if (confirm("Удалить карточку при сохранении?")) {
                  setMembers(members.filter((_, n) => n !== i))
                  setMessage("Есть несохранённые изменения")
                }
              }}>Удалить карточку</button>
            </div>
          ))}
          <div className="flex flex-wrap gap-3">
            <button type="button" className={button} disabled={members.length >= 100} onClick={() => {
              setMembers([...members, { name: "", position: "", skills: "", photo: "", order: members.length + 1, visible: false }])
              setMessage("Есть несохранённые изменения")
            }}>Добавить сотрудника</button>
            <button className="bg-indigo-700 rounded-md text-white px-4 py-2">Сохранить команду</button>
          </div>
        </fieldset>
      </form>}
      <p role="status">{message}</p>
    </AdminLayout>
  )
}
