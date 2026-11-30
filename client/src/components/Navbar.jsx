import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  ChevronDown,
  LayoutGrid,
  Library,
  LogOut,
  Menu,
  Plus,
  Settings,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react'
import SafeImage from './SafeImage.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import './Navbar.css'

// Сторінки, доступні всім, сторінки авторизованого користувача і сторінки адміністратора.
// Icon показується біля пункту в бічній панелі. Нові сторінки додаються сюди
const PUBLIC_LINKS = [{ to: '/catalog', label: 'Catalog', Icon: LayoutGrid }]
const USER_LINKS = [
  { to: '/library', label: 'My library', Icon: Library },
  { to: '/recommendations', label: 'Recommendations', Icon: Sparkles },
]
const ADMIN_LINKS = [{ to: '/admin/games/new', label: 'Add game', Icon: Plus }]

// Від цієї ширини шапка показує посилання й кнопки акаунта поруч,
// а бічна панель не використовується. Значення збігається з межею в Navbar.css
const DESKTOP_QUERY = '(min-width: 961px)'

// Аватар користувача: фото або перша літера нікнейма на градієнті
function Avatar({ user }) {
  const initial = (Array.from(user.username)[0] ?? '?').toUpperCase()

  return (
    <span className="navbar-avatar" aria-hidden="true">
      <SafeImage
        className="navbar-avatar-image"
        src={user.avatarUrl}
        fallback={<span>{initial}</span>}
      />
    </span>
  )
}

function UserInfo({ user }) {
  return (
    <div className="user-info">
      <p className="user-info-name">{user.username}</p>
      <p className="user-info-email">{user.email}</p>
    </div>
  )
}

// Бічна панель: виїжджає справа, решта екрана затемнюється
function Drawer({ title, onClose, children }) {
  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} aria-hidden="true"></div>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="drawer-head">
          <h2 className="drawer-title">{title}</h2>
          <button type="button" className="drawer-close" onClick={onClose} aria-label="Close">
            <X className="drawer-close-icon" aria-hidden="true" />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
      </aside>
    </>
  )
}

// Іконка біля назви малюється в CSS (.navbar-logo-icon).
// На ПК посилання й кнопки акаунта стоять у шапці. На телефонах і планшетах в шапці
// лишаються логотип, іконка акаунта й бургер, а їхній вміст відкривається в бічній панелі.
// Панель лежить поза шапкою: розмиття шапки робить її власним контейнером
// для елементів із position: fixed, і панель не займала б весь екран
export default function Navbar() {
  const { user, isAdmin, loading, openAuth, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  // Гість бачить каталог, користувач додатково бібліотеку й рекомендації,
  // адміністратор ще й додавання гри
  let links = PUBLIC_LINKS
  if (user) links = [...PUBLIC_LINKS, ...USER_LINKS, ...(isAdmin ? ADMIN_LINKS : [])]

  // Випадне меню користувача на ПК
  const [dropdownOpen, setDropdownOpen] = useState(false)
  // Бічна панель: null, 'nav' (сторінки) або 'account' (акаунт)
  const [drawer, setDrawer] = useState(null)
  const userMenuRef = useRef(null)

  // Меню закриваються при переході на іншу сторінку
  useEffect(() => {
    setDropdownOpen(false)
    setDrawer(null)
  }, [pathname])

  // Випадне меню закривається кліком поза ним і клавішею Escape
  useEffect(() => {
    if (!dropdownOpen) return undefined

    function handlePointer(event) {
      if (!userMenuRef.current?.contains(event.target)) setDropdownOpen(false)
    }

    function handleKey(event) {
      if (event.key === 'Escape') setDropdownOpen(false)
    }

    document.addEventListener('pointerdown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [dropdownOpen])

  // Поки панель відкрита, сторінка під нею не прокручується. Панель закривається
  // клавішею Escape і коли вікно стає достатньо широким для шапки ПК
  useEffect(() => {
    if (!drawer) return undefined

    const desktop = window.matchMedia(DESKTOP_QUERY)

    function handleKey(event) {
      if (event.key === 'Escape') setDrawer(null)
    }

    function handleWidth(event) {
      if (event.matches) setDrawer(null)
    }

    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', handleKey)
    desktop.addEventListener('change', handleWidth)

    return () => {
      document.body.style.overflow = ''
      document.removeEventListener('keydown', handleKey)
      desktop.removeEventListener('change', handleWidth)
    }
  }, [drawer])

  // Випадне меню не має лишатися відкритим, коли шапка перемикається на мобільну
  useEffect(() => {
    if (!dropdownOpen) return undefined

    const desktop = window.matchMedia(DESKTOP_QUERY)

    function handleWidth(event) {
      if (!event.matches) setDropdownOpen(false)
    }

    desktop.addEventListener('change', handleWidth)
    return () => desktop.removeEventListener('change', handleWidth)
  }, [dropdownOpen])

  function closeDrawer() {
    setDrawer(null)
  }

  function handleAuth(tab) {
    closeDrawer()
    openAuth(tab)
  }

  // Після виходу користувач потрапляє на сторінку привітання
  function handleLogout() {
    setDropdownOpen(false)
    closeDrawer()
    logout()
    navigate('/')
  }

  return (
    <>
      <header className="navbar">
        <div className="navbar-inner">
          <Link to="/" className="navbar-logo">
            <span className="navbar-logo-icon" aria-hidden="true"></span>
            <span className="navbar-logo-text">Midnight Games</span>
          </Link>

          <nav className="navbar-links" aria-label="Main">
            {links.map((link) => (
              <NavLink key={link.to} to={link.to} className="navbar-link">
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="navbar-actions">
            {!loading && !user && (
              <>
                <button type="button" className="button" onClick={() => handleAuth('login')}>
                  Log In
                </button>
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => handleAuth('register')}
                >
                  Register
                </button>
              </>
            )}

            {!loading && user && (
              <div className="user-menu" ref={userMenuRef}>
                <button
                  type="button"
                  className="user-button"
                  onClick={() => setDropdownOpen(!dropdownOpen)}
                  aria-expanded={dropdownOpen}
                >
                  <Avatar user={user} />
                  <span className="user-name">{user.username}</span>
                  <ChevronDown className="user-chevron" aria-hidden="true" />
                </button>

                {dropdownOpen && (
                  <div className="user-dropdown">
                    <div className="user-dropdown-info">
                      <Avatar user={user} />
                      <div className="user-dropdown-text">
                        <UserInfo user={user} />
                        {isAdmin && <span className="user-role">Administrator</span>}
                      </div>
                    </div>

                    <div className="user-dropdown-divider"></div>

                    <Link to="/profile" className="user-dropdown-item">
                      <span className="user-dropdown-tile">
                        <Settings className="user-dropdown-icon" aria-hidden="true" />
                      </span>
                      Profile
                    </Link>
                    <button
                      type="button"
                      className="user-dropdown-item user-dropdown-logout"
                      onClick={handleLogout}
                    >
                      <span className="user-dropdown-tile">
                        <LogOut className="user-dropdown-icon" aria-hidden="true" />
                      </span>
                      Log out
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="navbar-mobile">
            {!loading && (
              <button
                type="button"
                className="navbar-icon-button"
                onClick={() => setDrawer('account')}
                aria-haspopup="dialog"
                aria-label="Account"
              >
                {user ? (
                  <Avatar user={user} />
                ) : (
                  <UserIcon className="navbar-icon" aria-hidden="true" />
                )}
              </button>
            )}

            <button
              type="button"
              className="navbar-icon-button"
              onClick={() => setDrawer('nav')}
              aria-haspopup="dialog"
              aria-label="Open menu"
            >
              <Menu className="navbar-icon" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {drawer === 'nav' && (
        <Drawer title="Menu" onClose={closeDrawer}>
          <nav aria-label="Main">
            {links.map(({ to, label, Icon }) => (
              <NavLink key={to} to={to} className="drawer-link" onClick={closeDrawer}>
                <span className="drawer-link-tile">
                  <Icon className="drawer-link-icon" aria-hidden="true" />
                </span>
                <span className="drawer-link-label">{label}</span>
              </NavLink>
            ))}
          </nav>
        </Drawer>
      )}

      {drawer === 'account' && (
        <Drawer title="Account" onClose={closeDrawer}>
          {user ? (
            <>
              <div className="drawer-user">
                <Avatar user={user} />
                <UserInfo user={user} />
              </div>
              <div className="drawer-actions">
                <Link to="/profile" className="button drawer-button">
                  Profile
                </Link>
                <button type="button" className="button drawer-button" onClick={handleLogout}>
                  Log out
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="drawer-text">
                Log in to add games to your library, rate them and get recommendations.
              </p>
              <div className="drawer-actions">
                <button
                  type="button"
                  className="button drawer-button"
                  onClick={() => handleAuth('login')}
                >
                  Log In
                </button>
                <button
                  type="button"
                  className="button button-primary drawer-button"
                  onClick={() => handleAuth('register')}
                >
                  Register
                </button>
              </div>
            </>
          )}
        </Drawer>
      )}
    </>
  )
}