import { useEffect, useRef, useState } from 'react'
import { Check, Pencil, Trash2, X } from 'lucide-react'
import { normalizeTag, TAG_MAX_LENGTH } from '../utils/library.js'

// Керування тегами користувача: перейменування й видалення в усіх іграх одразу.
// tags це [{ id, name, count }]. onRename повертає текст помилки або null,
// onDelete виконує видалення
export default function TagManager({ tags, onRename, onDelete }) {
  // Тег, що зараз перейменовується: { id, draft }
  const [editing, setEditing] = useState(null)
  const [confirmId, setConfirmId] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const renameInputRef = useRef(null)

  const editingId = editing?.id ?? null

  // Поле перейменування отримує фокус один раз, коли з'являється для вибраного тегу
  useEffect(() => {
    if (editingId !== null) renameInputRef.current?.focus()
  }, [editingId])

  function startEdit(tag) {
    setEditing({ id: tag.id, draft: tag.name })
    setConfirmId(null)
    setError('')
  }

  function cancelEdit() {
    setEditing(null)
    setError('')
  }

  function startDelete(tag) {
    setConfirmId(tag.id)
    setEditing(null)
    setError('')
  }

  async function submitRename(event, tag) {
    event.preventDefault()
    if (busy) return

    const name = normalizeTag(editing.draft)
    if (!name) {
      setError('Enter a tag name')
      return
    }
    if (name === tag.name) {
      cancelEdit()
      return
    }

    setBusy(true)
    const message = await onRename(tag, name)
    setBusy(false)

    if (message) setError(message)
    else cancelEdit()
  }

  async function confirmDelete(tag) {
    if (busy) return

    setBusy(true)
    await onDelete(tag)
    setBusy(false)
    setConfirmId(null)
  }

  return (
    <section className="tag-manager" aria-label="Manage tags">
      <p className="tag-manager-hint">
        Renaming or deleting a tag applies to every game that uses it.
      </p>

      <ul className="tag-manager-grid">
        {tags.map((tag) => {
          const isEditing = editing?.id === tag.id

          return (
            <li className={isEditing ? 'tag-card tag-card-wide' : 'tag-card'} key={tag.id}>
              {isEditing ? (
                <form className="tag-card-form" onSubmit={(event) => submitRename(event, tag)}>
                  <input
                    ref={renameInputRef}
                    className="input"
                    type="text"
                    value={editing.draft}
                    maxLength={TAG_MAX_LENGTH}
                    aria-label={`New name for tag ${tag.name}`}
                    disabled={busy}
                    onChange={(event) => {
                      setEditing({ id: tag.id, draft: event.target.value })
                      setError('')
                    }}
                  />
                  <button
                    type="submit"
                    className="lib-icon-button lib-icon-button-accent"
                    disabled={busy}
                    title="Save"
                    aria-label="Save new name"
                  >
                    <Check className="lib-icon" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="lib-icon-button"
                    disabled={busy}
                    title="Cancel"
                    aria-label="Cancel renaming"
                    onClick={cancelEdit}
                  >
                    <X className="lib-icon" aria-hidden="true" />
                  </button>
                  {error && (
                    <p className="tag-card-error" role="alert">
                      {error}
                    </p>
                  )}
                </form>
              ) : (
                <>
                  <div className="tag-card-info">
                    <span className="lib-tag">{tag.name}</span>
                    <span className="tag-card-count">
                      {tag.count} {tag.count === 1 ? 'game' : 'games'}
                    </span>
                  </div>

                  {confirmId === tag.id ? (
                    <div className="tag-card-actions">
                      <span className="tag-card-confirm">Delete?</span>
                      <button
                        type="button"
                        className="button"
                        disabled={busy}
                        onClick={() => confirmDelete(tag)}
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        className="button"
                        disabled={busy}
                        onClick={() => setConfirmId(null)}
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <div className="tag-card-actions">
                      <button
                        type="button"
                        className="lib-icon-button"
                        title="Rename"
                        aria-label={`Rename tag ${tag.name}`}
                        onClick={() => startEdit(tag)}
                      >
                        <Pencil className="lib-icon" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="lib-icon-button lib-icon-button-danger"
                        title="Delete"
                        aria-label={`Delete tag ${tag.name}`}
                        onClick={() => startDelete(tag)}
                      >
                        <Trash2 className="lib-icon" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}