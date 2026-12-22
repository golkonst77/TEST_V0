// Only send the existing admin token to same-origin API endpoints.
export function adminFetch(path: string, init?: RequestInit) {
  const url = new URL(path, window.location.origin)
  if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) {
    throw new Error("Invalid admin API path")
  }
  const headers = new Headers(init?.headers)
  const token = localStorage.getItem("admin_token")
  if (token) headers.set("Authorization", `Bearer ${token}`)
  return fetch(url, { ...init, headers, redirect: "error", cache: "no-store" })
}
