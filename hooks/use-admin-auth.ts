"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { adminFetch } from "@/lib/admin-fetch"

interface User {
  username: string
  role: string
}

export function useAdminAuth(destination = "/admin/login") {
  const [isLoading, setIsLoading] = useState(true)
  const [user, setUser] = useState<User | null>(null)
  const isAuthenticated = !!user
  const router = useRouter()

  const checkAuth = async () => {
    try {
      const response = await adminFetch("/api/admin/auth/verify", { method: "POST" })
      const data = response.ok ? await response.json() : null
      setUser(data?.valid ? data.user : null)
    } catch {
      setUser(null)
    } finally {
      setIsLoading(false)
    }
  }

  const logout = async () => {
    try {
      const response = await adminFetch("/api/admin/auth/logout", { method: "POST" })
      if (response.status !== 204) throw new Error()
      window.location.replace(destination)
    } catch {
      window.alert("Не удалось подтвердить выход. Повторите попытку.")
    }
  }

  useEffect(() => { void checkAuth() }, [])

  // Перенаправление на страницу входа, если не авторизован
  useEffect(() => {
    try {
      if (!isLoading && !isAuthenticated && typeof window !== "undefined") {
        const currentPath = window.location.pathname
        if (currentPath.startsWith("/admin") && currentPath !== "/admin/login") {
          router.push("/admin/login")
        }
      }
    } catch (error) {
      console.error("Error in redirect effect:")
    }
  }, [isAuthenticated, isLoading, router])

  return {
    isAuthenticated,
    isLoading,
    user,
    logout,
    checkAuth,
  }
}
