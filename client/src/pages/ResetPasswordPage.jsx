import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AuthField from '../components/AuthField.jsx'
import { ApiError } from '../api/http.js'
import { resetPassword } from '../api/authApi.js'
import { useAuth } from '../context/AuthContext.jsx'
import { PASSWORD_MAX_LENGTH, checkPassword, getErrorText, getFieldErrors } from '../utils/authForm.js'
import './ResetPasswordPage.css'

// Збігається з форматом токена, який видає сервер: 32 байти в шістнадцятковому вигляді
const TOKEN_PATTERN = /^[a-f0-9]{64}$/

// Код, яким сервер позначає недійсне, прострочене або використане посилання
const INVALID_LINK_CODE = 'INVALID_RESET_LINK'

// Сторінка, на яку веде посилання з листа (/reset-password?token=...).
// Доступна без входу. Токен зчитується один раз у стан, а з адресного рядка
// одразу прибирається, щоб він не лишався в історії браузера.
// Після успіху локальний вхід завершується: сервер усе одно відхилить старі токени,
// тому клієнт не чекає наступного запиту
export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { openAuth, logout } = useAuth()

  const [token] = useState(() => (searchParams.get('token') ?? '').trim())

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // Сервер визнав посилання недійсним, простроченим або використаним
  const [linkInvalid, setLinkInvalid] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (searchParams.has('token')) navigate('/reset-password', { replace: true })
  }, [searchParams, navigate])

  const allFilled = newPassword !== '' && confirmPassword !== ''
  const hasErrors = Object.keys(errors).length > 0
  const canSubmit = allFilled && !hasErrors && !submitting

  // Помилка поля зникає, щойно користувач починає його виправляти
  function clearErrors(...names) {
    setErrors((current) => {
      const next = { ...current }
      names.forEach((name) => delete next[name])
      return next
    })
    setFormError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!canSubmit) return

    const problems = {}

    const passwordError = checkPassword(newPassword)
    if (passwordError) problems.newPassword = passwordError
    else if (newPassword !== confirmPassword) problems.confirmPassword = 'Passwords do not match'

    setErrors(problems)
    setFormError('')
    if (Object.keys(problems).length > 0) return

    setSubmitting(true)
    try {
      await resetPassword({ token, newPassword, confirmPassword })
      logout()
      setDone(true)
    } catch (error) {
      const fields = getFieldErrors(error)
      if (fields) {
        setErrors(fields)
      } else if (error instanceof ApiError && error.data?.code === INVALID_LINK_CODE) {
        setLinkInvalid(true)
      } else {
        setFormError(getErrorText(error))
      }
    } finally {
      setSubmitting(false)
    }
  }

  function renderContent() {
    if (done) {
      return (
        <>
          <h1 className="reset-title">Password changed</h1>
          <p className="reset-text">
            Your password has been changed. You were logged out on all devices, so log in with the
            new password.
          </p>
          <button
            type="button"
            className="button button-primary reset-button"
            onClick={() => openAuth('login')}
          >
            Log in
          </button>
        </>
      )
    }

    if (linkInvalid || !TOKEN_PATTERN.test(token)) {
      return (
        <>
          <h1 className="reset-title">This link does not work</h1>
          <p className="reset-text">
            The link is invalid, expired or has already been used. Request a new one to continue.
          </p>
          <button
            type="button"
            className="button button-primary reset-button"
            onClick={() => openAuth('forgot')}
          >
            Request a new link
          </button>
          <Link to="/" className="reset-link">
            Back to home
          </Link>
        </>
      )
    }

    return (
      <>
        <h1 className="reset-title">Choose a new password</h1>
        <p className="reset-text">Enter a new password for your account.</p>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          {formError && (
            <p className="auth-form-error" role="alert">
              {formError}
            </p>
          )}

          <AuthField
            id="reset-new"
            label="New password"
            type="password"
            value={newPassword}
            onChange={(value) => {
              setNewPassword(value)
              clearErrors('newPassword', 'confirmPassword')
            }}
            placeholder="min. 10 characters"
            autoComplete="new-password"
            maxLength={PASSWORD_MAX_LENGTH}
            hint="At least 10 characters, with letters and digits"
            error={errors.newPassword}
          />

          <AuthField
            id="reset-confirm"
            label="Confirm new password"
            type="password"
            value={confirmPassword}
            onChange={(value) => {
              setConfirmPassword(value)
              clearErrors('confirmPassword')
            }}
            autoComplete="new-password"
            maxLength={PASSWORD_MAX_LENGTH}
            error={errors.confirmPassword}
          />

          <button
            type="submit"
            className="button button-primary auth-submit"
            disabled={!canSubmit}
            aria-busy={submitting}
          >
            {submitting ? 'Saving...' : 'Change password'}
          </button>
        </form>
      </>
    )
  }

  return (
    <div className="reset">
      <div className="container">
        <div className="reset-card">{renderContent()}</div>
      </div>
    </div>
  )
}