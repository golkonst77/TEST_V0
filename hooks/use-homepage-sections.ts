import { useSiteRuntimeBootstrap } from "@/components/site-runtime-provider"

export function useHomepageSections() {
  const runtime = useSiteRuntimeBootstrap()
  if (!runtime) throw new Error("SiteRuntimeProvider is required")
  const sectionsConfig = runtime.sectionsConfig
  return {
    sectionsConfig,
    isSectionVisible: (key: string, view: "desktop" | "mobile" = "desktop") =>
      sectionsConfig[key]?.[view] === "published",
  }
}
