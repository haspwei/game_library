import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { getCurrentUser, loginUser, registerUser } from '../api/authApi.js'
import {
  UNAUTHORIZED_EVENT,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from '../api/http.js'

const AuthContext = createContext(null)

// Хто увійшов, яка вкладка вікна входу відкрита (null, 'login' або 'register')
// та дії входу, реєстрації й виходу. Токен лежить у сховищі браузера,
// при відкритті сайту за ним відновлюється користувач
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  // true, поки збережений токен перевіряється на сервері
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()))
  const [authTab, setAuthTab] = useState(null)

  useEffect(() => {
    if (!getStoredToken()) return undefined

    const controller = new AbortController()

    getCurrentUser(controller.signal)
      .then((data) => {
        setUser(data.user)
        setLoading(false)
      })
      .catch((error) => {
        // Скасований запит не є помилкою
        if (error.name === 'AbortError') return
        // Недійсний токен видаляється, а збій мережі токен не чіпає
        if (error.status === 401) clearStoredToken()
        setLoading(false)
      })

    return () => controller.abort()
  }, [])

  // Сервер відхилив токен під час роботи (термін минув або вихід в іншій вкладці):
  // користувач стає гостем, а сторінки для авторизованих пропонують увійти знову
  useEffect(() => {
    function handleUnauthorized() {
      setUser(null)
    }

    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
  }, [])

  async function login(credentials) {
    const data = await loginUser(credentials)
    setStoredToken(data.token)
    setUser(data.user)
    setAuthTab(null)
  }

  // Повертає створеного користувача
  async function register(details) {
    const data = await registerUser(details)
    setStoredToken(data.token)
    setUser(data.user)
    setAuthTab(null)
    return data.user
  }

  function logout() {
    clearStoredToken()
    setUser(null)
  }

  // Оновлює дані користувача після змін у профілі. Якщо сервер видав новий токен
  // (після зміни пароля), він зберігається замість старого, який вже недійсний
  const updateUser = useCallback((nextUser, token) => {
    if (token) setStoredToken(token)
    setUser(nextUser)
  }, [])

  function openAuth(tab = 'login') {
    setAuthTab(tab)
  }

  // Стабільна функція, бо вікно входу використовує її в залежностях ефекту
  const closeAuth = useCallback(() => setAuthTab(null), [])

  const value = {
    user,
    isAdmin: user?.role === 'ADMIN',
    loading,
    authTab,
    openAuth,
    closeAuth,
    login,
    register,
    logout,
    updateUser,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}