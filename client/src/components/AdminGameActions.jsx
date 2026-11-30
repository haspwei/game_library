import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Pencil, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { useNotice } from '../context/NoticeContext.jsx'
import { deleteGame } from '../api/gamesApi.js'
import { getErrorText } from '../utils/authForm.js'
import './AdminTools.css'

// Кнопки редагування й видалення гри. Бачить їх лише адміністратор.
// Видалення незворотне і зачіпає всіх користувачів, тому потребує підтвердження
export default function AdminGameActions({ gameId }) {
  const { isAdmin } = useAuth()
  const notify = useNotice()
  const navigate = useNavigate()

  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  if (!isAdmin) return null

  async function handleDelete() {
    if (busy) return

    setBusy(true)
    try {
      await deleteGame(gameId)
      notify('Game deleted')
      navigate('/catalog', { replace: true })
    } catch (error) {
      // 404 означає, що гри вже немає, тобто результат той самий
      if (error.status === 404) {
        navigate('/catalog', { replace: true })
        return
      }
      notify(getErrorText(error))
      setBusy(false)
      setConfirming(false)
    }
  }

  return (
    <div className="admin-actions">
      {confirming ? (
        <>
          <span className="admin-actions-confirm">
            Delete this game for all users? Library entries, ratings and comments will be removed.
          </span>
          <button type="button" className="button button-danger" disabled={busy} onClick={handleDelete}>
            {busy ? 'Deleting...' : 'Yes, delete'}
          </button>
          <button type="button" className="button" disabled={busy} onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </>
      ) : (
        <>
          <Link to={`/admin/games/${gameId}/edit`} className="button">
            <Pencil className="admin-actions-icon" aria-hidden="true" />
            Edit game
          </Link>
          <button type="button" className="button button-danger" onClick={() => setConfirming(true)}>
            <Trash2 className="admin-actions-icon" aria-hidden="true" />
            Delete game
          </button>
        </>
      )}
    </div>
  )
}