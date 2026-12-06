import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import TagEditor from './TagEditor.jsx'
import { STATUS_OPTIONS } from '../utils/library.js'
import './TagModal.css'

// Вікно додавання гри до бібліотеки або зміни її запису: статус, теги, видалення.
// onSave отримує { status, tags }, onRemove не отримує нічого. Обидві функції повертають
// проміс з текстом помилки або null; при успіху вікно закриває той, хто його відкрив.
// Поки йде запит, вікно закрити не можна
export default function LibraryModal({
  title,
  inLibrary,
  initialStatus,
  initialTags,
  suggestions,
  onSave,
  onRemove,
  onClose,
}) {
  const [status, setStatus] = useState(initialStatus)
  const [tags, setTags] = useState(initialTags)
  const [saving, setSaving] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [error, setError] = useState('')

  // Поки вікно відкрите, сторінка під ним не прокручується, а при закритті
  // фокус повертається на елемент, з якого вікно відкрили
  useEffect(() => {
    const previouslyFocused = document.activeElement

    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = ''
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus()
    }
  }, [])

  useEffect(() => {
    function handleKey(event) {
      if (event.key === 'Escape' && !saving) onClose()
    }

    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [saving, onClose])

  // Вікно закривається, лише якщо натискання відбулось саме на затемненні
  function handleBackdropDown(event) {
    if (event.target === event.currentTarget && !saving) onClose()
  }

  // Виконує запит і показує помилку, якщо вона є
  async function run(action) {
    if (saving) return

    setSaving(true)
    setError('')
    const message = await action()
    setSaving(false)

    if (message) {
      setError(message)
      setConfirmRemove(false)
    }
  }

  // Затемнення не є елементом керування: закриття з клавіатури виконує Escape,
  // тому для допоміжних технологій воно позначене як декоративне
  return (
    <div className="tag-modal-backdrop" role="presentation" onMouseDown={handleBackdropDown}>
      <div className="tag-modal" role="dialog" aria-modal="true" aria-label={`Library: ${title}`}>
        <div className="tag-modal-head">
          <div className="tag-modal-heading">
            <h2 className="tag-modal-title">{inLibrary ? 'Edit library entry' : 'Add to library'}</h2>
            <p className="tag-modal-subtitle">{title}</p>
          </div>
          <button
            type="button"
            className="tag-modal-close"
            disabled={saving}
            aria-label="Close"
            onClick={onClose}
          >
            <X className="tag-modal-close-icon" aria-hidden="true" />
          </button>
        </div>

        <div className="tag-modal-body library-modal-body">
          {error && (
            <p className="library-error" role="alert">
              {error}
            </p>
          )}

          <div className="library-field">
            <label className="library-label" htmlFor="library-status">
              Status
            </label>
            <select
              id="library-status"
              className="input"
              value={status}
              disabled={saving}
              onChange={(event) => setStatus(event.target.value)}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="library-field">
            <span className="library-label">Tags</span>
            <TagEditor tags={tags} onChange={setTags} suggestions={suggestions} disabled={saving} />
          </div>
        </div>

        <div className="tag-modal-actions library-modal-actions">
          <button
            type="button"
            className="button button-primary"
            disabled={saving}
            onClick={() => run(() => onSave({ status, tags }))}
          >
            {inLibrary ? 'Save changes' : 'Add to library'}
          </button>
          <button type="button" className="button" disabled={saving} onClick={onClose}>
            Cancel
          </button>

          {inLibrary && (
            <div className="library-modal-remove">
              {confirmRemove ? (
                <>
                  <span className="library-confirm">Remove?</span>
                  <button
                    type="button"
                    className="button"
                    disabled={saving}
                    onClick={() => run(onRemove)}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    className="button"
                    disabled={saving}
                    onClick={() => setConfirmRemove(false)}
                  >
                    No
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="library-remove-link"
                  disabled={saving}
                  onClick={() => setConfirmRemove(true)}
                >
                  Remove from library
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}