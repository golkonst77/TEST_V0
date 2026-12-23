export function profileRequest(token: string, updates?: object) {
  return fetch("/api/user/profile", {
    method: updates ? "POST" : "GET",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: updates ? JSON.stringify(updates) : undefined,
    cache: "no-store",
    redirect: "error",
  })
}
