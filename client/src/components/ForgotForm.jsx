import { useEffect, useRef, useState } from 'react'
import AuthField from './AuthField.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { forgotPassword } from '../api/authApi.js'
import { EMAIL_MAX_LENGTH, checkEmail, getErrorText, getFieldErrors } from '../utils/authForm.js'

// Форма запиту листа для скидання пароля. Відповідь сервера однакова для будь-якої
// пошти, тому після успіху завжди показується одне й те саме повідомлення
export default function ForgotForm() {
  const { openAuth } = useAuth()

  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // Текст відповіді сервера після успішного запиту
  const [sentMessage, setSentMessage] = useState('')
  const emailRef = useRef(null)

  useEffect(() => {
    emailRef.current?.focus()
  }, [])

  const canSubmit = email.trim() !== '' && !submitting

  async function handleSubmit(event) {
    event.preventDefault()
    if (!canSubmit) return

    const trimmed = email.trim()
    const problem = checkEmail(trimmed)
    setEmailError(problem ?? '')
    setFormError('')
    if (problem) return

    setSubmitting(true)
    try {
      const data = await forgotPassword({ email: trimmed })
      setSentMessage(data.message)
    } catch (error) {
      const fields = getFieldErrors(error)
      if (fields?.email) setEmailError(fields.email)
      else setFormError(getErrorText(error))
    } finally {
      setSubmitting(false)
    }
  }

  if (sentMessage) {
    return (
      <div className="auth-form">
        <p className="auth-success" role="status">
          {sentMessage}
        </p>
        <p className="auth-text">
          The link works once and expires soon. If the letter does not arrive, check the spam
          folder.
        </p>
        <button
          type="button"
          className="button button-primary auth-submit"
          onClick={() => openAuth('login')}
        >
          Back to log in
        </button>
      </div>
    )
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit} noValidate>
      <p className="auth-text">
        Enter the email of your account and we will send a link to choose a new password.
      </p>

      {formError && (
        <p className="auth-form-error" role="alert">
          {formError}
        </p>
      )}

      <AuthField
        id="forgot-email"
        label="Email"
        type="email"
        value={email}
        onChange={(value) => {
          setEmail(value)
          setEmailError('')
          setFormError('')
        }}
        placeholder="email@example.com"
        autoComplete="email"
        maxLength={EMAIL_MAX_LENGTH}
        error={emailError}
        inputRef={emailRef}
      />

      <button
        type="submit"
        className="button button-primary auth-submit"
        disabled={!canSubmit}
        aria-busy={submitting}
      >
        {submitting ? 'Sending...' : 'Send reset link'}
      </button>

      <button type="button" className="auth-link auth-back" onClick={() => openAuth('login')}>
        Back to log in
      </button>
    </form>
  )
}