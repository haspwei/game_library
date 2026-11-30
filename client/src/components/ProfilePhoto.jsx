import { useRef, useState } from 'react'
import SafeImage from './SafeImage.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useNotice } from '../context/NoticeContext.jsx'
import { removeAvatar, uploadAvatar } from '../api/profileApi.js'
import { getErrorText } from '../utils/authForm.js'

// Обмеження збігаються з тими, що перевіряє сервер
const MAX_BYTES = 2 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png']

// Блок фото профілю: завантаження нового і видалення поточного
export default function ProfilePhoto() {
  const { user, updateUser } = useAuth()
  const notify = useNotice()
  const inputRef = useRef(null)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const initial = (Array.from(user.username)[0] ?? '?').toUpperCase()

  async function handleFile(event) {
    const file = event.target.files?.[0]
    // Скидання значення дозволяє вибрати той самий файл ще раз
    event.target.value = ''
    if (!file) return

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Only JPG and PNG images are allowed')
      return
    }
    if (file.size > MAX_BYTES) {
      setError('Image must be at most 2 MB')
      return
    }

    setBusy(true)
    setError('')
    try {
      const data = await uploadAvatar(file)
      updateUser(data.user)
      notify('Photo updated')
    } catch (requestError) {
      setError(getErrorText(requestError))
    } finally {
      setBusy(false)
    }
  }

  async function handleRemove() {
    if (busy) return

    setBusy(true)
    setError('')
    try {
      const data = await removeAvatar()
      updateUser(data.user)
      notify('Photo removed')
    } catch (requestError) {
      setError(getErrorText(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="profile-card" aria-labelledby="profile-photo-title">
      <h2 className="profile-card-title" id="profile-photo-title">
        Photo
      </h2>
      <p className="profile-card-text">Shown in the header and next to your comments.</p>

      <div className="profile-photo">
        <span className="profile-avatar" aria-hidden="true">
          <SafeImage
            className="profile-avatar-image"
            src={user.avatarUrl}
            fallback={<span>{initial}</span>}
          />
        </span>

        <div className="profile-photo-body">
          <div className="profile-actions">
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              {busy ? 'Working...' : 'Upload photo'}
            </button>
            {user.avatarUrl && (
              <button type="button" className="button" disabled={busy} onClick={handleRemove}>
                Remove photo
              </button>
            )}
          </div>

          <p className="profile-hint">JPG or PNG, up to 2 MB.</p>
          {error && (
            <p className="profile-error" role="alert">
              {error}
            </p>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png"
          hidden
          onChange={handleFile}
        />
      </div>
    </section>
  )
}