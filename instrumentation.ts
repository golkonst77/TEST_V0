import { adminConfig } from "./lib/server-config"

export async function register() {
  if (!adminConfig()) console.warn("[config] Административные функции отключены")
}
