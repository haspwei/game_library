import { useEffect } from 'react'
import { X } from 'lucide-react'
import ForgotForm from './ForgotForm.jsx'
import LoginForm from './LoginForm.jsx'
import RegisterForm from './RegisterForm.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import './AuthModal.css'

// Вікно входу, реєстрації й відновлення пароля. Одне на весь сайт, відкривається
// з будь-якої сторінки через openAuth('login'), openAuth('register') або openAuth('forgot')
export default function AuthModal() {
  const { authTab, openAuth, closeAuth } = useAuth()
  const isOpen = authTab !== null

  // Поки вікно відкрите, сторінка під ним не прокручується, Escape закриває вікно,
  // а при закритті фокус повертається на елемент, з якого вікно відкрили
  useEffect(() => {
    if (!isOpen) return undefined

    const previouslyFocused = document.activeElement

    function handleKey(event) {
      if (event.key === 'Escape') closeAuth()
    }

    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', handleKey)

    return () => {
      document.body.style.overflow = ''
      document.removeEventListener('keydown', handleKey)
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus()
    }
  }, [isOpen, closeAuth])

  if (!isOpen) return null

  // Вікно закривається, лише якщо натискання відбулось саме на затемненні,
  // тому виділення тексту в полі за межі вікна його не закриває
  function handleBackdropDown(event) {
    if (event.target === event.currentTarget) closeAuth()
  }

  const isForgot = authTab === 'forgot'

  let form = <RegisterForm />
  if (authTab === 'login') form = <LoginForm />
  else if (isForgot) form = <ForgotForm />

  // Затемнення не є елементом керування: закриття з клавіатури виконує Escape,
  // тому для допоміжних технологій воно позначене як декоративне
  return (
    <div className="auth-backdrop" role="presentation" onMouseDown={handleBackdropDown}>
      <div
        className="auth-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Log in, register or reset password"
      >
        <div className="auth-tabs" role={isForgot ? undefined : 'tablist'}>
          {isForgot ? (
            <h2 className="auth-title">Reset password</h2>
          ) : (
            <>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'login'}
                className={authTab === 'login' ? 'auth-tab auth-tab-active' : 'auth-tab'}
                onClick={() => openAuth('login')}
              >
                Log In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'register'}
                className={authTab === 'register' ? 'auth-tab auth-tab-active' : 'auth-tab'}
                onClick={() => openAuth('register')}
              >
                Register
              </button>
            </>
          )}
          <button type="button" className="auth-close" onClick={closeAuth} aria-label="Close">
            <X className="auth-close-icon" aria-hidden="true" />
          </button>
        </div>

        <div className="auth-body" role={isForgot ? undefined : 'tabpanel'}>
          {form}
        </div>
      </div>
    </div>
  )
}