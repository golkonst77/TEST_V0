export function adminFetch(path: string, init?: RequestInit) {
  const url = new URL(path, window.location.origin)
  if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) {
    throw new Error("Invalid admin API path")
  }
  const headers = new Headers(init?.headers)
  headers.delete("Authorization")
  headers.set("X-Admin-CSRF", "1")
  return fetch(url, { ...init, headers, credentials: "same-origin", redirect: "error", cache: "no-store" })
}
