import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

// Сторінка лише для авторизованих. Гість (у тому числі той, чий токен втратив
// чинність) потрапляє на головну сторінку
export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()

  // Токен ще перевіряється на сервері
  if (loading) return <div className="container screen" aria-busy="true"></div>

  if (!user) return <Navigate to="/" replace />

  return children
}