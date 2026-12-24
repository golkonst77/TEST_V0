"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronDown } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { fittingCount, type NavigationItem } from "@/lib/homepage-sections"

const pill = "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-gray-100 px-4 py-2 font-medium text-gray-800 shadow-sm hover:bg-gray-200 hover:text-blue-700"
const more = <>Ещё <ChevronDown aria-hidden className="h-4 w-4" /></>

export function DesktopNavigation({ items }: { items: NavigationItem[] }) {
  const nav = useRef<HTMLElement>(null)
  const ruler = useRef<HTMLDivElement>(null)
  const [count, setCount] = useState(0)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const container = nav.current
    const row = ruler.current
    if (!container || !row) return
    const measure = () => {
      const widths = Array.from(row.children, child => child.getBoundingClientRect().width)
      const moreWidth = widths.pop()!
      const available = container.getBoundingClientRect().width
      const next = fittingCount(widths, available, moreWidth, parseFloat(getComputedStyle(row).columnGap))
      if (!available || next === widths.length) setOpen(false)
      setCount(next)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    observer.observe(row)
    for (const child of Array.from(row.children)) observer.observe(child)
    measure()
    return () => observer.disconnect()
  }, [items])

  return (
    <nav ref={nav} aria-label="Разделы сайта" className="relative hidden min-w-0 flex-1 lg:block">
      {/* Измеряем все подписи даже при закрытом меню. Ссылок в этой строке нет. */}
      <div aria-hidden className="invisible absolute inset-0 overflow-hidden">
        <div ref={ruler} className="flex w-max gap-2">
          {items.map(item => <span key={item.key} className={pill}>{item.title}</span>)}
          <span className={pill}>{more}</span>
        </div>
      </div>
      <div className="flex items-center justify-center gap-2 overflow-clip py-1">
        {items.slice(0, count).map(item => (
          <a key={item.key} className={pill} href={item.href}>{item.title}</a>
        ))}
        {count < items.length && (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger className={pill}>{more}</PopoverTrigger>
            <PopoverContent align="end" aria-label="Ещё разделы" className="z-[80] max-h-[70dvh] w-60 overflow-y-auto p-1">
              {items.slice(count).map(item => (
                <a key={item.key} href={item.href} onClick={() => setOpen(false)}
                  className="block rounded px-4 py-2 text-gray-800 hover:bg-gray-100 focus:bg-gray-100">
                  {item.title}
                </a>
              ))}
            </PopoverContent>
          </Popover>
        )}
      </div>
    </nav>
  )
}
