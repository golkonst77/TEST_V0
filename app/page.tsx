"use client"

import { Hero } from "@/components/hero"
import { TrustSection } from "@/components/trust-section"
import { CtaFinalSection } from "@/components/cta-final-section"
import { CasesSection } from "@/components/cases-section"
import { CaseDetailedSection } from "@/components/case-detailed-section"
import { ComparisonSection } from "@/components/comparison-section"
import { useHomepageSections } from "@/hooks/use-homepage-sections"
import { useDeviceType } from "@/hooks/use-device-type"
import { visibleSections, type HomepageKey } from "@/lib/homepage-sections"
import { Fragment, useEffect } from "react"

// Lazy load компонентов для ускорения загрузки
import dynamicImport from 'next/dynamic'

const Services = dynamicImport(() => import("@/components/services").then(mod => ({ default: mod.Services })), {
  loading: () => <div id="services" className="h-96 animate-pulse bg-gray-100" />,
})
const Team = dynamicImport(() => import("@/components/team").then(mod => mod.Team), {
  loading: () => <div id="team" className="h-48 animate-pulse bg-gray-100" />,
})
const About = dynamicImport(() => import("@/components/guarantees").then(mod => mod.About), {
  loading: () => <div id="about" className="h-96 animate-pulse bg-gray-100" />,
})
const Guarantees = dynamicImport(() => import("@/components/guarantees").then(mod => ({ default: mod.Guarantees })), {
  loading: () => <div id="guarantees" className="h-96 animate-pulse bg-gray-100" />,
})
const PricingSection = dynamicImport(() => import("@/components/pricing-section").then(mod => ({ default: mod.PricingSection })), {
  loading: () => <div id="pricing" className="h-96 animate-pulse bg-gray-100" />,
})
const FAQ = dynamicImport(() => import("@/components/faq").then(mod => ({ default: mod.FAQ })), {
  loading: () => <div id="faq" className="h-96 animate-pulse bg-gray-100" />,
})
const Calculator = dynamicImport(() => import("@/components/calculator").then(mod => ({ default: mod.Calculator })), {
  loading: () => <div id="calculator" className="h-96 animate-pulse bg-gray-100" />,
})
const Reviews = dynamicImport(() => import("@/components/reviews").then(mod => ({ default: mod.Reviews })), {
  loading: () => <div id="reviews" className="h-96 animate-pulse bg-gray-100" />,
})
const News = dynamicImport(() => import("@/components/news").then(mod => ({ default: mod.News })), {
  loading: () => <div id="news" className="h-96 animate-pulse bg-gray-100" />,
})
const Contacts = dynamicImport(() => import("@/components/contacts").then(mod => ({ default: mod.Contacts })), {
  loading: () => <div id="contacts" className="h-96 animate-pulse bg-gray-100" />,
})
const Technologies = dynamicImport(() => import("@/components/technologies").then(mod => ({ default: mod.Technologies })), {
  loading: () => <div id="technologies" className="h-96 animate-pulse bg-gray-100" />,
})
const AIDocuments = dynamicImport(() => import("@/components/ai-documents").then(mod => ({ default: mod.AIDocuments })), {
  loading: () => <div id="ai-documents" className="h-96 animate-pulse bg-gray-100" />,
})

const content = {
  hero: <Hero />,
  trust: <TrustSection />,
  team: <Team />,
  about: <About />,
  guarantees: <Guarantees />,
  services: <Services showTitle />,
  technologies: <Technologies />,
  "ai-documents": <AIDocuments />,
  pricing: <PricingSection />,
  "cta-final": <CtaFinalSection />,
  cases: <CasesSection />,
  "case-detailed": <CaseDetailedSection />,
  comparison: <ComparisonSection />,
  faq: <FAQ />,
  calculator: <Calculator />,
  reviews: (
    <>
      <section className="bg-white/60">
        <div className="max-w-6xl mx-auto px-6 py-6">
          <p className="text-sm text-gray-600 text-center">
            Работаем по договору, всегда на связи и отвечаем за результат
          </p>
        </div>
      </section>
      <Reviews />
    </>
  ),
  news: <News />,
  contacts: <Contacts />,
} satisfies Record<HomepageKey, React.ReactNode>

export default function HomePage() {
  const { sectionsConfig } = useHomepageSections()
  const device = useDeviceType()

  useEffect(() => {
    // Высота предыдущих секций меняется при загрузке компонентов и данных.
    const main = document.getElementById("home-page")
    if (!main) return
    const align = () => {
      const id = window.location.hash.slice(1)
      if (id) document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "instant" })
    }
    const observer = new ResizeObserver(align)
    const stop = () => observer.disconnect()
    const follow = () => {
      stop()
      if (window.location.hash) {
        align()
        observer.observe(main)
      }
    }
    follow()
    window.addEventListener("hashchange", follow)
    const events = ["wheel", "touchstart", "keydown", "pointerdown"]
    events.forEach(event => window.addEventListener(event, stop))
    return () => {
      stop()
      window.removeEventListener("hashchange", follow)
      events.forEach(event => window.removeEventListener(event, stop))
    }
  }, [])

  return (
    <main id="home-page" className="min-h-screen [&>[id]]:scroll-mt-16 md:[&>[id]]:scroll-mt-20">
      {visibleSections(sectionsConfig, device).map(({ key }) => (
        <Fragment key={key}>{content[key]}</Fragment>
      ))}
    </main>
  )
}
