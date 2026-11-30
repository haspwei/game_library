import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AuthField from './AuthField.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useNotice } from '../context/NoticeContext.jsx'
import { deleteAccount } from '../api/profileApi.js'
import { PASSWORD_MAX_LENGTH, getErrorText, getFieldErrors } from '../utils/authForm.js'

// Вихід з акаунта і його видалення. Видалення незворотне, тому потребує пароля
export default function DangerZone() {
  const { logout } = useAuth()
  const notify = useNotice()
  const navigate = useNavigate()

  const [confirming, setConfirming] = useState(false)
  const [password, setPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function handleLogout() {
    logout()
    navigate('/')
  }

  function cancelDelete() {
    setConfirming(false)
    setPassword('')
    setPasswordError('')
    setFormError('')
  }

  async function handleDelete(event) {
    event.preventDefault()
    if (submitting) return

    if (!password) {
      setPasswordError('Enter your password to confirm')
      return
    }

    setSubmitting(true)
    setPasswordError('')
    setFormError('')

    try {
      await deleteAccount(password)
      logout()
      navigate('/', { replace: true })
      notify('Your account has been deleted')
    } catch (error) {
      const fields = getFieldErrors(error)
      if (fields?.password) setPasswordError(fields.password)
      else setFormError(getErrorText(error))
      setSubmitting(false)
    }
  }

  return (
    <section className="profile-card profile-danger" aria-labelledby="profile-danger-title">
      <h2 className="profile-card-title" id="profile-danger-title">
        Danger zone
      </h2>

      <div className="profile-danger-row">
        <div className="profile-danger-text">
          <p className="profile-danger-name">Log out</p>
          <p className="profile-hint">End the session on this device.</p>
        </div>
        <button type="button" className="button" onClick={handleLogout}>
          Log out
        </button>
      </div>

      <div className="profile-danger-row">
        <div className="profile-danger-text">
          <p className="profile-danger-name">Delete account</p>
          <p className="profile-hint">
            Permanently removes your account, library, tags, ratings and comments. This cannot be
            undone.
          </p>
        </div>
        {!confirming && (
          <button
            type="button"
            className="button button-danger"
            onClick={() => setConfirming(true)}
          >
            Delete account
          </button>
        )}
      </div>

      {confirming && (
        <form className="auth-form profile-danger-form" onSubmit={handleDelete} noValidate>
          {formError && (
            <p className="auth-form-error" role="alert">
              {formError}
            </p>
          )}

          <AuthField
            id="delete-password"
            label="Password"
            type="password"
            value={password}
            onChange={(value) => {
              setPassword(value)
              setPasswordError('')
              setFormError('')
            }}
            autoComplete="current-password"
            maxLength={PASSWORD_MAX_LENGTH}
            hint="Enter your password to confirm"
            error={passwordError}
          />

          <div className="profile-actions">
            <button
              type="submit"
              className="button button-danger"
              disabled={submitting || !password}
              aria-busy={submitting}
            >
              {submitting ? 'Deleting...' : 'Delete my account'}
            </button>
            <button type="button" className="button" disabled={submitting} onClick={cancelDelete}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  )
}