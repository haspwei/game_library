import { useEffect, useRef, useState } from 'react'
import AuthField from './AuthField.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { EMAIL_MAX_LENGTH, PASSWORD_MAX_LENGTH, getErrorText } from '../utils/authForm.js'

export default function LoginForm() {
  const { login, openAuth } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const emailRef = useRef(null)

  useEffect(() => {
    emailRef.current?.focus()
  }, [])

  // Кнопка яскрава, коли обидва поля заповнені і запит не виконується
  const canSubmit = email.trim() !== '' && password !== '' && !submitting

  async function handleSubmit(event) {
    event.preventDefault()
    if (!canSubmit) return

    setFormError('')
    setSubmitting(true)

    try {
      await login({ email: email.trim(), password })
    } catch (error) {
      setFormError(getErrorText(error))
      setSubmitting(false)
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit} noValidate>
      {formError && (
        <p className="auth-form-error" role="alert">
          {formError}
        </p>
      )}

      <AuthField
        id="login-email"
        label="Email"
        type="email"
        value={email}
        onChange={(value) => {
          setEmail(value)
          setFormError('')
        }}
        placeholder="email@example.com"
        autoComplete="email"
        maxLength={EMAIL_MAX_LENGTH}
        inputRef={emailRef}
      />

      <AuthField
        id="login-password"
        label="Password"
        type="password"
        value={password}
        onChange={(value) => {
          setPassword(value)
          setFormError('')
        }}
        autoComplete="current-password"
        maxLength={PASSWORD_MAX_LENGTH}
      />

      <div className="auth-forgot">
        <button type="button" className="auth-link" onClick={() => openAuth('forgot')}>
          Forgot password?
        </button>
      </div>

      <button
        type="submit"
        className="button button-primary auth-submit"
        disabled={!canSubmit}
        aria-busy={submitting}
      >
        {submitting ? 'Logging in...' : 'Log In'}
      </button>
    </form>
  )
}