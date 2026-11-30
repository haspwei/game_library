import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

// Сторінка лише для адміністратора. Роль береться з даних, які сервер віддає
// за токеном, а сам сервер ще раз перевіряє її на кожному запиті
export default function AdminRoute({ children }) {
  const { user, isAdmin, loading } = useAuth()

  // Токен ще перевіряється на сервері
  if (loading) return <div className="container screen" aria-busy="true"></div>

  if (!user || !isAdmin) return <Navigate to="/" replace />

  return children
}