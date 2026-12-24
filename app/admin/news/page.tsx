"use client"

import { useEffect, useState } from "react"
import { AdminLayout } from "@/components/admin-layout"
import { adminFetch } from "@/lib/admin-fetch"
import { services, topics, type Draft, type Edition } from "@/lib/news-fields"

const empty: Draft = { title: "", slug: "", summary: "", body: "", source: "", topic: topics[0], service: "services" }
const field = "block w-full rounded-md border p-2 text-slate-900"
const button = "rounded-md border bg-white px-4 py-2 text-slate-900"

export default function NewsEditor() {
  const [data, setData] = useState<Edition>()
  const [post, setPost] = useState(empty)
  const [existing, setExisting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("Загрузка…")
  useEffect(() => {
    adminFetch("/api/admin/news").then(async r => {
      if (!r.ok) throw Error()
      setData(await r.json())
      setMessage("")
    }).catch(() => setMessage("Не удалось загрузить новости. Проверьте вход в админку."))
  }, [])
  const row = existing && data?.posts.find(x => x.draft.slug === post.slug)
  function select(draft?: Draft) {
    if (post !== (row ? row.draft : empty) && !confirm("Отменить несохранённые изменения?")) return
    setExisting(!!draft)
    setPost(draft || empty)
    setMessage("")
  }
  async function send(action: "create" | "save" | "publish" | "withdraw") {
    if (!data || busy) return
    if (action === "publish" && !confirm("Опубликовать текущий текст на сайте и в RSS?")) return
    if (action === "withdraw" && !confirm("Снять с публикации и сохранить текущий черновик?")) return
    setBusy(true)
    try {
      const r = await adminFetch("/api/admin/news", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, post, revision: data.revision }) })
      const result = await r.json()
      if (!r.ok) { setMessage(result.error || "Запись отклонена."); return }
      const next: Edition = result
      setData(next)
      setExisting(true)
      setPost(next.posts.find(x => x.draft.slug === post.slug.trim())!.draft)
      setMessage(action === "publish" ? "Опубликовано." : action === "withdraw" ? "Снято с публикации." : "Черновик сохранён.")
    } catch { setMessage("Сохранение не подтверждено. Скопируйте текст и обновите страницу.") }
    finally { setBusy(false) }
  }
  const bind = (key: keyof Draft) => ({ value: post[key] ?? "", onChange: (e: { target: { value: string } }) => {
    setPost({ ...post, [key]: e.target.value })
    setMessage("")
  } })
  return <AdminLayout title="Новости" description="Сохранение черновика не меняет опубликованную статью.">
    <fieldset disabled={busy || !data} className="grid min-w-0 gap-6 lg:grid-cols-3">
      <div className="space-y-3">
        <button className={button} onClick={() => select()}>+ Новая статья</button>
        {data?.posts.map(x => <button key={x.draft.slug} className="block w-full break-words border-b py-2 text-left"
          onClick={() => select(x.draft)}>{x.draft.title}
          <small className="block">{x.live ? "На сайте" : "Черновик"} · /blog/{x.draft.slug}</small></button>)}
      </div>
      <div className="space-y-3 lg:col-span-2 [&_label]:block">
        <label>Заголовок<input className={field} maxLength={160} {...bind("title")} /></label>
        <label>Адрес после /blog/ <input className={field} disabled={existing} placeholder="nalogi-ip" {...bind("slug")} /></label>
        <label>Рубрика<select className={field} {...bind("topic")}>{topics.map(t => <option key={t}>{t}</option>)}</select></label>
        <label>Анонс для ленты и поиска<textarea className={field} maxLength={400} {...bind("summary")} /></label>
        <label>Текст в Markdown · Что изменилось, кого касается и что делать
          <textarea rows={12} className={field} maxLength={50000} {...bind("body")} /></label>
        <label>Локальная обложка (необязательно, иначе по рубрике)
          <input className={field} placeholder="/news/covers/example.webp" maxLength={120} {...bind("cover")} /></label>
        <label>Источник (https://)<input className={field} {...bind("source")} /></label>
        <label>Связанная услуга<select className={field} {...bind("service")}>
          {Object.entries(services).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
        </select></label>
        <div className="flex flex-wrap gap-3">
          <button className={button} onClick={() => send(existing ? "save" : "create")}>Сохранить черновик</button>
          {existing && <button className="rounded-md bg-blue-800 px-4 py-2 text-white" onClick={() => send("publish")}>Опубликовать</button>}
          {row && row.live && <><button className={button} onClick={() => send("withdraw")}>Снять с публикации</button>
            <a className="underline" href={"/blog/" + row.live.slug} target="_blank" rel="noreferrer">На сайте ↗</a></>}
        </div>
        <p role="status">{busy ? "Сохранение…" : message}</p>
      </div>
    </fieldset>
  </AdminLayout>
}
