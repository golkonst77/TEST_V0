import type { HomepageSectionsConfig } from "./visibility-store"

type Section = {
  key: string
  title: string
  description: string
  icon: string
} & (
  | { navigation: true; href: `/#${string}` | "/blog" }
  | { navigation: false; href: null }
)

// Порядок секций на главной и в редакторе видимости.
export const sections = [
  { key: 'hero', title: 'Главный экран', description: 'Основной блок с заголовком и призывом к действию', icon: '🏠', navigation: false, href: null },
  { key: 'about', title: 'О компании', description: 'Этапы работы с компанией', icon: 'ℹ️', navigation: true, href: "/#about" },
  { key: 'guarantees', title: 'Гарантии', description: 'Обязательства по договору', icon: '🛡️', navigation: true, href: "/#guarantees" },
  { key: 'services', title: 'Услуги', description: 'Список предоставляемых услуг', icon: '🛠️', navigation: true, href: "/#services" },
  { key: 'technologies', title: 'Технологии', description: 'Используемые технологии и инструменты', icon: '⚙️', navigation: true, href: "/#technologies" },
  { key: 'ai-documents', title: 'AI Документы', description: 'Искусственный интеллект для работы с документами', icon: '🤖', navigation: true, href: "/#ai-documents" },
  { key: 'pricing', title: 'Тарифы', description: 'Тарифные планы и цены', icon: '💰', navigation: true, href: "/#pricing" },
  { key: 'cta-final', title: 'CTA после тарифов', description: 'Призыв к консультации и телефон после блока тарифов', icon: '📣', navigation: false, href: null },
  { key: 'calculator', title: 'Калькулятор', description: 'Интерактивный калькулятор стоимости услуг', icon: '🧮', navigation: true, href: "/#calculator" },
  { key: 'trust', title: 'Почему мы', description: 'Принципы работы и преимущества', icon: '🤝', navigation: true, href: "/#trust" },
  { key: 'team', title: 'Команда', description: 'Сотрудники и их компетенции', icon: '👥', navigation: true, href: "/#team" },
  { key: 'cases', title: 'Кейсы', description: 'Примеры решения задач бизнеса', icon: '📋', navigation: true, href: "/#cases" },
  { key: 'case-detailed', title: 'Подробный кейс', description: 'Детальный разбор кейса клиента: было, сделали, результат', icon: '🧾', navigation: true, href: "/#case-detailed" },
  { key: 'comparison', title: 'Сравнение', description: 'Сравнение формата работы: штатный бухгалтер и аутсорс', icon: '⚖️', navigation: true, href: "/#comparison" },
  { key: 'reviews', title: 'Отзывы', description: 'Отзывы клиентов о компании', icon: '⭐', navigation: true, href: "/#reviews" },
  { key: 'news', title: 'Новости', description: 'Последние новости и обновления', icon: '📰', navigation: true, href: "/blog" },
  { key: 'faq', title: 'FAQ', description: 'Часто задаваемые вопросы', icon: '❓', navigation: true, href: "/#faq" },
  { key: 'contacts', title: 'Контакты', description: 'Контактная информация и форма связи', icon: '📞', navigation: true, href: "/#contacts" },
  { key: 'ausn-blob', title: 'Плашка АУСН', description: 'Плавающая кнопка “АУСН”', icon: '🟣', navigation: false, href: null },
  { key: 'risk-blob', title: 'Плашка Риски', description: 'Плавающая кнопка “Риски дробления”', icon: '🟪', navigation: false, href: null },
] as const satisfies readonly Section[]

type Entry = typeof sections[number]
export type NavigationItem = Extract<Entry, { navigation: true }>
type HomepageEntry = Exclude<Entry, { key: "ausn-blob" | "risk-blob" }>
export type HomepageKey = HomepageEntry["key"]

export function visibleSections(config: HomepageSectionsConfig, device: "desktop" | "tablet" | "mobile") {
  const view = device === "mobile" ? "mobile" : "desktop"
  return sections.filter((section): section is HomepageEntry => {
    const key = section.key
    if (key === "ausn-blob" || key === "risk-blob") return false
    return config[key]?.[view] === "published"
  })
}

const primary = new Set(["services", "pricing", "calculator", "reviews", "news", "contacts"])

export function navigationItems(config: HomepageSectionsConfig, device: "desktop" | "tablet" | "mobile") {
  return visibleSections(config, device).filter((entry): entry is NavigationItem => entry.navigation)
    .sort((a, b) => Number(primary.has(b.key)) - Number(primary.has(a.key)))
}

// Резервируем место под «Ещё» только при нехватке ширины.
export function fittingCount(widths: number[], available: number, more: number, gap: number) {
  const total = widths.reduce((sum, width) => sum + width + gap, 0) - gap
  if (total <= available) return widths.length
  let used = more
  for (const [index, width] of widths.entries()) {
    used += gap + width
    if (used > available) return index
  }
  return widths.length
}
