import { readCmsJsonStrict } from "@/lib/cms-storage"

export const PRICING_CONFIG_FILE = "pricing-admin.json"

interface PricingPlan {
  id: number
  group: "ip" | "ooo"
  name: string
  price: number
  period: string
  description: string
  features: string[]
  is_popular: boolean
  is_active: boolean
}

interface PricingPayload {
  plans: PricingPlan[]
}

function normalizeLegacyPricingText(value: string): string {
  return value
    .replace(/Круиз-Контроль/gi, "Базовый")
    .replace(/Адаптивный\s+Круиз/gi, "Оптимальный")
    .replace(/Адаптивный\s+Круз/gi, "Оптимальный")
    .replace(/Полный\s+Автопилот/gi, "Под ключ")
    .replace(/Все из тарифа\s+Круиз-Контроль/gi, "Всё из тарифа Базовый")
    .replace(/Все из тарифа\s+Адаптивный\s+Круиз/gi, "Всё из тарифа Оптимальный")
    .replace(/Все из тарифа\s+Адаптивный\s+Круз/gi, "Всё из тарифа Оптимальный")
    .replace(/круиз/gi, "бухучёт")
    .replace(/автопилот/gi, "сопровождение")
    .replace(/режим\s*[«"]?\s*круиз/gi, "формат обслуживания")
}

const DEFAULT_PRICING_DATA: PricingPayload = {
  plans: [
    {
      id: 1,
      group: "ip",
      name: "ИП Базовый",
      price: 2990,
      period: "мес",
      description: "Идеально для ИП и фрилансеров, которые хотят снять с себя базовые задачи по отчетности и налогам",
      features: [
        "Ведение КУДиР",
        "Сдача отчётности в ФНС",
        "Базовая поддержка",
      ],
      is_popular: false,
      is_active: true,
    },
    {
      id: 2,
      group: "ip",
      name: "ИП Оптимальный",
      price: 4990,
      period: "мес",
      description: "Лучшее решение для растущих ИП с сотрудниками, которым нужна гибкость и поддержка в кадровых вопросах",
      features: [
        "Всё из тарифа ИП Базовый",
        "Учёт взносов и регулярных платежей",
        "Приоритетная поддержка",
      ],
      is_popular: true,
      is_active: true,
    },
    {
      id: 3,
      group: "ip",
      name: "ИП Под ключ",
      price: 7990,
      period: "мес",
      description: "Для опытных ИП со сложным учетом, ВЭД и специфическими задачами",
      features: [
        "Всё из тарифа ИП Оптимальный",
        "Кадры и расчёт зарплаты",
        "Персональный менеджер",
      ],
      is_popular: false,
      is_active: true,
    },
    {
      id: 4,
      group: "ooo",
      name: "ООО Базовый",
      price: 8990,
      period: "мес",
      description: "Идеально для ООО, которым нужна надежная базовая бухгалтерская поддержка",
      features: [
        "Ведение бухучёта",
        "Отчётность в ФНС",
        "Расчёт налогов",
      ],
      is_popular: false,
      is_active: true,
    },
    {
      id: 5,
      group: "ooo",
      name: "ООО Оптимальный",
      price: 14990,
      period: "мес",
      description: "Оптимальный тариф для растущих ООО с сотрудниками",
      features: [
        "Всё из тарифа ООО Базовый",
        "Зарплата и кадровые отчёты",
        "Юридические консультации",
      ],
      is_popular: true,
      is_active: true,
    },
    {
      id: 6,
      group: "ooo",
      name: "ООО Под ключ",
      price: 24990,
      period: "мес",
      description: "Для компаний со сложным учетом и задачами полного сопровождения",
      features: [
        "Всё из тарифа ООО Оптимальный",
        "Аналитика и налоговое планирование",
        "Персональный менеджер",
      ],
      is_popular: false,
      is_active: true,
    },
  ],
}

function normalizePlan(raw: any, fallback: PricingPlan): PricingPlan {
  const normalizedName = typeof raw?.name === "string" && raw.name.trim().length > 0
    ? normalizeLegacyPricingText(raw.name)
    : fallback.name
  const normalizedDescription = typeof raw?.description === "string"
    ? normalizeLegacyPricingText(raw.description)
    : fallback.description
  const normalizedFeatures = Array.isArray(raw?.features)
    ? raw.features
        .filter((f: unknown) => typeof f === "string")
        .map((f: string) => normalizeLegacyPricingText(f))
    : fallback.features

  return {
    id: fallback.id,
    group: fallback.group,
    name: normalizedName,
    price: Number.isFinite(Number(raw?.price)) ? Number(raw.price) : fallback.price,
    period: typeof raw?.period === "string" && raw.period.trim().length > 0 ? raw.period : fallback.period,
    description: normalizedDescription,
    features: normalizedFeatures,
    is_popular: typeof raw?.is_popular === "boolean" ? raw.is_popular : fallback.is_popular,
    is_active: typeof raw?.is_active === "boolean" ? raw.is_active : fallback.is_active,
  }
}

export function normalizePricingPayload(raw: any): PricingPayload {
  const defaults = DEFAULT_PRICING_DATA.plans as PricingPlan[]
  const plansArray = Array.isArray(raw?.plans) ? raw.plans : []

  const legacyFirstThree = plansArray.slice(0, 3)
  const normalized: PricingPlan[] = defaults.map((fallback, index) => {
    const sourceRaw = plansArray.find((p: any) => Number(p?.id) === fallback.id)
      ?? plansArray[index]
      ?? (index < 3 ? legacyFirstThree[index] : null)
    return normalizePlan(sourceRaw, fallback)
  })

  return { plans: normalized }
}

export async function readPricing() {
  try {
    const { data } = await readCmsJsonStrict<PricingPayload>(PRICING_CONFIG_FILE)
    return normalizePricingPayload(data)
  } catch (error) {
    if (process.env.NODE_ENV === "production") throw error
    return normalizePricingPayload(DEFAULT_PRICING_DATA)
  }
}
