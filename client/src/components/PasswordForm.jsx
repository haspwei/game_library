import { useState } from 'react'
import AuthField from './AuthField.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useNotice } from '../context/NoticeContext.jsx'
import { changePassword } from '../api/profileApi.js'
import {
  PASSWORD_MAX_LENGTH,
  checkPassword,
  getErrorText,
  getFieldErrors,
} from '../utils/authForm.js'

// Форма зміни пароля. Після успіху сервер повертає новий токен для цього пристрою,
// а на інших пристроях вхід припиняється
export default function PasswordForm() {
  const { updateUser } = useAuth()
  const notify = useNotice()

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const allFilled = currentPassword !== '' && newPassword !== '' && confirmPassword !== ''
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
      const data = await changePassword({ currentPassword, newPassword, confirmPassword })

      updateUser(data.user, data.token)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      notify('Password changed')
    } catch (error) {
      const fields = getFieldErrors(error)
      if (fields) setErrors(fields)
      else setFormError(getErrorText(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="profile-card" aria-labelledby="profile-password-title">
      <h2 className="profile-card-title" id="profile-password-title">
        Password
      </h2>
      <p className="profile-card-text">
        After a change you stay logged in here and are logged out on other devices.
      </p>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {formError && (
          <p className="auth-form-error" role="alert">
            {formError}
          </p>
        )}

        <AuthField
          id="password-current"
          label="Current password"
          type="password"
          value={currentPassword}
          onChange={(value) => {
            setCurrentPassword(value)
            clearErrors('currentPassword')
          }}
          autoComplete="current-password"
          maxLength={PASSWORD_MAX_LENGTH}
          error={errors.currentPassword}
        />

        <AuthField
          id="password-new"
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
          id="password-confirm"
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

        <div className="profile-actions">
          <button
            type="submit"
            className="button button-primary profile-submit"
            disabled={!canSubmit}
            aria-busy={submitting}
          >
            {submitting ? 'Saving...' : 'Change password'}
          </button>
        </div>
      </form>
    </section>
  )
}