import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { MAX_TAGS_PER_ENTRY, TAG_MAX_LENGTH, normalizeTag } from '../utils/library.js'
import './TagEditor.css'

// Редактор списку тегів. tags це масив назв, onChange отримує новий масив.
// suggestions це наявні теги користувача: вони показуються пігулками, клік додає тег.
// Новий тег вводиться в поле: Enter, кома або вихід з поля додають його до списку
export default function TagEditor({ tags, onChange, suggestions = [], disabled = false }) {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')

  const limitReached = tags.length >= MAX_TAGS_PER_ENTRY
  const available = suggestions.filter((name) => !tags.includes(name))

  function addTag(value) {
    const name = normalizeTag(value)
    if (!name) {
      setDraft('')
      return
    }
    if (tags.includes(name)) {
      setError('This tag is already added')
      return
    }
    if (limitReached) {
      setError(`A game can have at most ${MAX_TAGS_PER_ENTRY} tags`)
      return
    }

    onChange([...tags, name])
    setDraft('')
    setError('')
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      addTag(draft)
    }
  }

  return (
    <div className="tag-editor">
      {tags.length > 0 && (
        <ul className="tag-list">
          {tags.map((tag) => (
            <li className="tag-pill" key={tag}>
              <span className="tag-pill-name">{tag}</span>
              <button
                type="button"
                className="tag-pill-remove"
                disabled={disabled}
                aria-label={`Remove tag ${tag}`}
                onClick={() => onChange(tags.filter((name) => name !== tag))}
              >
                <X className="tag-pill-remove-icon" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="tag-input-wrap">
        <Plus className="tag-input-icon" aria-hidden="true" />
        <input
          className="input tag-input"
          type="text"
          value={draft}
          disabled={disabled}
          maxLength={TAG_MAX_LENGTH}
          placeholder="Create a new tag"
          aria-label="Create a new tag"
          autoComplete="off"
          onChange={(event) => {
            setDraft(event.target.value)
            setError('')
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => addTag(draft)}
        />
      </div>

      <div className="tag-meta">
        <span>{error ? '' : 'Press Enter to add'}</span>
        <span className={limitReached ? 'tag-count tag-count-full' : 'tag-count'}>
          {tags.length} / {MAX_TAGS_PER_ENTRY}
        </span>
      </div>

      {error && (
        <p className="tag-error" role="alert">
          {error}
        </p>
      )}

      {available.length > 0 && (
        <div className="tag-suggestions">
          <p className="tag-suggestions-title">Your tags</p>
          <div className="tag-suggestions-list">
            {available.map((name) => (
              <button
                type="button"
                className="tag-suggestion"
                key={name}
                disabled={disabled || limitReached}
                // Не забирає фокус із поля, щоб незавершений текст не додався раніше за клік
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => addTag(name)}
              >
                <Plus className="tag-suggestion-icon" aria-hidden="true" />
                {name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}