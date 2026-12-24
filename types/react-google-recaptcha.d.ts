declare module "react-google-recaptcha" {
  import type { ComponentType } from "react"

  const ReCAPTCHA: ComponentType<{
    sitekey: string
    className?: string
    onChange: (token: string | null) => void
    onExpired?: () => void
    onErrored?: () => void
  }>
  export default ReCAPTCHA
}
