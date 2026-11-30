import { useEffect } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import Background from './components/Background.jsx'
import Navbar from './components/Navbar.jsx'
import Footer from './components/Footer.jsx'
import AuthModal from './components/AuthModal.jsx'
import AdminRoute from './components/AdminRoute.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import HomePage from './pages/HomePage.jsx'
import CatalogPage from './pages/CatalogPage.jsx'
import GamePage from './pages/GamePage.jsx'
import GameFormPage from './pages/GameFormPage.jsx'
import LibraryPage from './pages/LibraryPage.jsx'
import RecommendationsPage from './pages/RecommendationsPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import ResetPasswordPage from './pages/ResetPasswordPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'

// Каркас сайту: фон лежить окремо під усім, решта йде в колонку.
// Анімований фон лише на головній, на інших сторінках статичний градієнт.
// Вікно входу одне на весь сайт і лежить поверх усього.
// Сторінки для будь-якого авторизованого користувача (включно з адміністратором)
// обгортаємо в ProtectedRoute, сторінки лише для адміністратора в AdminRoute.
// Нові сторінки підключаємо в Routes
export default function App() {
  const { pathname } = useLocation()
  const isLanding = pathname === '/'

  // При переході на іншу сторінку повертаємось на її початок
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <>
      {isLanding ? <Background /> : <div className="page-bg" aria-hidden="true"></div>}
      <div className="app">
        <Navbar />
        <main className="app-main">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/catalog" element={<CatalogPage />} />
            <Route path="/games/:id" element={<GamePage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route
              path="/library"
              element={
                <ProtectedRoute>
                  <LibraryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/recommendations"
              element={
                <ProtectedRoute>
                  <RecommendationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/games/new"
              element={
                <AdminRoute>
                  <GameFormPage />
                </AdminRoute>
              }
            />
            <Route
              path="/admin/games/:id/edit"
              element={
                <AdminRoute>
                  <GameFormPage />
                </AdminRoute>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </main>
        <Footer />
      </div>
      <AuthModal />
    </>
  )
}