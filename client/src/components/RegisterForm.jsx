import { useEffect, useRef, useState } from 'react'
import AuthField from './AuthField.jsx'
import { ApiError } from '../api/http.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useNotice } from '../context/NoticeContext.jsx'
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  USERNAME_MAX_LENGTH,
  checkEmail,
  checkPassword,
  checkUsername,
  getErrorText,
} from '../utils/authForm.js'

export default function RegisterForm() {
  const { register } = useAuth()
  const notify = useNotice()

  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const usernameRef = useRef(null)

  useEffect(() => {
    usernameRef.current?.focus()
  }, [])

  // Кнопка яскрава, коли всі поля заповнені, жодне не має помилки
  // і запит не виконується
  const allFilled =
    username.trim() !== '' && email.trim() !== '' && password !== '' && confirmPassword !== ''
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

    const trimmedUsername = username.trim()
    const trimmedEmail = email.trim()

    const problems = {}

    const usernameError = checkUsername(trimmedUsername)
    if (usernameError) problems.username = usernameError

    const emailError = checkEmail(trimmedEmail)
    if (emailError) problems.email = emailError

    const passwordError = checkPassword(password)
    if (passwordError) problems.password = passwordError
    else if (password !== confirmPassword) problems.confirmPassword = 'Passwords do not match'

    setErrors(problems)
    setFormError('')
    if (Object.keys(problems).length > 0) return

    setSubmitting(true)
    try {
      const user = await register({
        username: trimmedUsername,
        email: trimmedEmail,
        password,
        confirmPassword,
      })
      notify(`Account created. Welcome, ${user.username}!`)
    } catch (error) {
      // Помилки окремих полів сервер повертає в error.data.fields
      const fields = error instanceof ApiError ? error.data?.fields : null
      if (fields && Object.keys(fields).length > 0) setErrors(fields)
      else setFormError(getErrorText(error))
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
        id="register-username"
        label="Username"
        value={username}
        onChange={(value) => {
          setUsername(value)
          clearErrors('username')
        }}
        placeholder="gamer_name"
        autoComplete="username"
        maxLength={USERNAME_MAX_LENGTH}
        hint="3 to 30 characters: letters, digits, _ . - Saved in lowercase"
        error={errors.username}
        inputRef={usernameRef}
      />

      <AuthField
        id="register-email"
        label="Email"
        type="email"
        value={email}
        onChange={(value) => {
          setEmail(value)
          clearErrors('email')
        }}
        placeholder="email@example.com"
        autoComplete="email"
        maxLength={EMAIL_MAX_LENGTH}
        error={errors.email}
      />

      <AuthField
        id="register-password"
        label="Password"
        type="password"
        value={password}
        onChange={(value) => {
          setPassword(value)
          clearErrors('password', 'confirmPassword')
        }}
        placeholder="min. 10 characters"
        autoComplete="new-password"
        maxLength={PASSWORD_MAX_LENGTH}
        hint="At least 10 characters, with letters and digits"
        error={errors.password}
      />

      <AuthField
        id="register-confirm"
        label="Confirm password"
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
        {submitting ? 'Creating account...' : 'Create account'}
      </button>
    </form>
  )
}