import { profileRequest } from "@/lib/profile-client"
import { useState, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'
import type { User, LoginCredentials, RegisterCredentials, AuthState } from '../types/auth'

export function useAuth() {
  const [state, setState] = useState<AuthState>({
    user: null,
    isAuthenticated: false,
    isLoading: true
  })

  const version = useRef(0)

  // Проверка текущей сессии
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
      const current = ++version.current
      setState({ user: null, isAuthenticated: !!session, isLoading: !!session })
      if (!session) return
      getUserProfile(session.access_token).then(user => {
        if (current === version.current) setState({ user, isAuthenticated: true, isLoading: false })
      })
    })
    return () => { version.current++; subscription.unsubscribe() }
  }, [])

  // Получение профиля пользователя
  const getUserProfile = async (token: string): Promise<User | null> => {
    try {
      const response = await profileRequest(token)
      if (response.ok) {
        return await response.json()
      }
      return null
    } catch (error) {
      console.error('Error fetching profile:')
      return null
    }
  }

  // Вход в систему
  const login = async (credentials: LoginCredentials) => {
    try {
      const { error } = await supabase.auth.signInWithPassword(credentials)
      if (error) throw error
      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  // Регистрация
  const register = async (credentials: RegisterCredentials) => {
    try {
      // Создаем пользователя в Supabase Auth
      const { error: authError } = await supabase.auth.signUp({
        email: credentials.email,
        password: credentials.password
      })
      
      if (authError) throw authError

      // Автоматически входим после регистрации
      const { data, error: loginError } = await supabase.auth.signInWithPassword({
        email: credentials.email,
        password: credentials.password
      })
      
      if (loginError) throw loginError

      // Создаем профиль пользователя
      if (!data.session) throw new Error("Войдите в аккаунт")
      const { name, phone, question } = credentials
      const response = await profileRequest(data.session.access_token, { name, phone, question })

      if (!response.ok) {
        throw new Error('Failed to create profile')
      }

      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  // Выход из системы
  const logout = async () => {
    try {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  // Обновление профиля
  const updateProfile = async (updates: Partial<User>) => {
    try {
      const current = version.current
      const { data: { session } } = await supabase.auth.getSession()
      if (!session || state.user?.email !== session.user.email) throw new Error("Войдите заново")
      const { name, phone, question, files } = updates
      const response = await profileRequest(session.access_token, { name, phone, question, files })

      if (!response.ok) {
        throw new Error('Failed to update profile')
      }

      const updatedProfile = await response.json()
      if (current !== version.current) throw new Error("Сессия изменилась")
      setState(prev => ({
        ...prev,
        user: updatedProfile
      }))

      return { success: true, user: updatedProfile }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  return {
    ...state,
    login,
    register,
    logout,
    updateProfile
  }
} 