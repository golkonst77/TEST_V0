export function checkAdminCsrf(request: Request, origin: string) {
  if (request.method === "GET" || request.method === "HEAD") return null
  if (request.headers.get("origin") === origin && request.headers.get("x-admin-csrf") === "1") return null
  return Response.json({ message: "Запрос отклонён" }, {
    status: 403, headers: { "Cache-Control": "no-store" },
  })
}
