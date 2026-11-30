import { useState } from 'react'
import AuthField from './AuthField.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useNotice } from '../context/NoticeContext.jsx'
import { updateProfile } from '../api/profileApi.js'
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  USERNAME_MAX_LENGTH,
  checkEmail,
  checkUsername,
  getErrorText,
  getFieldErrors,
} from '../utils/authForm.js'

// Форма нікнейма й пошти. Для зміни пошти потрібен поточний пароль,
// тому це поле з'являється лише тоді, коли пошту змінено
export default function ProfileDetails() {
  const { user, updateUser } = useAuth()
  const notify = useNotice()

  const [username, setUsername] = useState(user.username)
  const [email, setEmail] = useState(user.email)
  const [currentPassword, setCurrentPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Сервер зберігає обидва значення малими літерами без пробілів на краях,
  // тому порівнювати з поточними треба в такому ж вигляді
  const normalizedUsername = username.trim().toLowerCase()
  const normalizedEmail = email.trim().toLowerCase()
  const usernameChanged = normalizedUsername !== user.username
  const emailChanged = normalizedEmail !== user.email

  const hasErrors = Object.keys(errors).length > 0
  const canSubmit =
    (usernameChanged || emailChanged) &&
    (!emailChanged || currentPassword !== '') &&
    !hasErrors &&
    !submitting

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

    const usernameError = checkUsername(normalizedUsername)
    if (usernameError) problems.username = usernameError

    const emailError = checkEmail(normalizedEmail)
    if (emailError) problems.email = emailError

    setErrors(problems)
    setFormError('')
    if (Object.keys(problems).length > 0) return

    setSubmitting(true)
    try {
      const data = await updateProfile({
        username: normalizedUsername,
        email: normalizedEmail,
        currentPassword: emailChanged ? currentPassword : undefined,
      })

      updateUser(data.user)
      setUsername(data.user.username)
      setEmail(data.user.email)
      setCurrentPassword('')
      notify('Profile updated')
    } catch (error) {
      const fields = getFieldErrors(error)
      if (fields) setErrors(fields)
      else setFormError(getErrorText(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="profile-card" aria-labelledby="profile-details-title">
      <h2 className="profile-card-title" id="profile-details-title">
        Account details
      </h2>
      <p className="profile-card-text">Your username is public, your email is not.</p>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {formError && (
          <p className="auth-form-error" role="alert">
            {formError}
          </p>
        )}

        <AuthField
          id="profile-username"
          label="Username"
          value={username}
          onChange={(value) => {
            setUsername(value)
            clearErrors('username')
          }}
          autoComplete="username"
          maxLength={USERNAME_MAX_LENGTH}
          hint="3 to 30 characters: letters, digits, _ . - Saved in lowercase"
          error={errors.username}
        />

        <AuthField
          id="profile-email"
          label="Email"
          type="email"
          value={email}
          onChange={(value) => {
            setEmail(value)
            clearErrors('email', 'currentPassword')
          }}
          autoComplete="email"
          maxLength={EMAIL_MAX_LENGTH}
          hint="Double check the address: it is used to recover your password"
          error={errors.email}
        />

        {emailChanged && (
          <AuthField
            id="profile-email-password"
            label="Current password"
            type="password"
            value={currentPassword}
            onChange={(value) => {
              setCurrentPassword(value)
              clearErrors('currentPassword')
            }}
            autoComplete="current-password"
            maxLength={PASSWORD_MAX_LENGTH}
            hint="Required to change your email"
            error={errors.currentPassword}
          />
        )}

        <div className="profile-actions">
          <button
            type="submit"
            className="button button-primary profile-submit"
            disabled={!canSubmit}
            aria-busy={submitting}
          >
            {submitting ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </form>
    </section>
  )
}