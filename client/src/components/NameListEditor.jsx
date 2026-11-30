import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import './NameListEditor.css'

const NAME_MAX_LENGTH = 60
const SUGGESTIONS_SHOWN = 10

// Редактор списку назв (жанри, платформи). selected це масив назв, onChange отримує новий масив.
// options це наявні в каталозі назви у форматі [{ name, count }]: вони показуються як підказки,
// клік додає назву. Нову назву можна ввести в поле: Enter, кома або вихід з поля додають її.
// noun використовується в текстах помилок: genre або platform
export default function NameListEditor({
  id,
  label,
  noun,
  options,
  selected,
  onChange,
  maxCount,
  error = '',
  disabled = false,
}) {
  const [draft, setDraft] = useState('')
  const [localError, setLocalError] = useState('')

  const chosen = new Set(selected.map((name) => name.toLowerCase()))
  const limitReached = selected.length >= maxCount

  const needle = draft.trim().toLowerCase()
  const suggestions = options
    .filter(
      (option) =>
        !chosen.has(option.name.toLowerCase()) &&
        (!needle || option.name.toLowerCase().includes(needle))
    )
    .slice(0, SUGGESTIONS_SHOWN)

  function addName(value) {
    const name = value.replace(/\s+/g, ' ').trim()
    if (!name) {
      setDraft('')
      return
    }
    if (name.length > NAME_MAX_LENGTH) {
      setLocalError(`A ${noun} name can be at most ${NAME_MAX_LENGTH} characters long`)
      return
    }
    if (chosen.has(name.toLowerCase())) {
      setLocalError(`This ${noun} is already added`)
      return
    }
    if (limitReached) {
      setLocalError(`Choose at most ${maxCount} ${noun} values`)
      return
    }

    // Назва, яка вже є в каталозі, береться в її написанні, щоб не плодити дублікати за регістром
    const known = options.find((option) => option.name.toLowerCase() === name.toLowerCase())
    onChange([...selected, known ? known.name : name])
    setDraft('')
    setLocalError('')
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      addName(draft)
    }
  }

  const shownError = error || localError

  return (
    <div className="names">
      <label className="auth-label" htmlFor={id}>
        {label}
      </label>

      {selected.length > 0 && (
        <ul className="names-list">
          {selected.map((name) => (
            <li className="names-pill" key={name}>
              <span className="names-pill-name">{name}</span>
              <button
                type="button"
                className="names-pill-remove"
                disabled={disabled}
                aria-label={`Remove ${name}`}
                onClick={() => {
                  onChange(selected.filter((item) => item !== name))
                  setLocalError('')
                }}
              >
                <X className="names-pill-remove-icon" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="names-input-wrap">
        <Plus className="names-input-icon" aria-hidden="true" />
        <input
          id={id}
          className={shownError ? 'input names-input-invalid' : 'input'}
          type="text"
          value={draft}
          disabled={disabled}
          maxLength={NAME_MAX_LENGTH}
          placeholder={`Search or add a ${noun}`}
          autoComplete="off"
          aria-invalid={shownError ? 'true' : undefined}
          onChange={(event) => {
            setDraft(event.target.value)
            setLocalError('')
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => addName(draft)}
        />
      </div>

      <div className="names-meta">
        <span>Press Enter to add</span>
        <span className={limitReached ? 'names-count-full' : undefined}>
          {selected.length} / {maxCount}
        </span>
      </div>

      {shownError && (
        <p className="names-error" role="alert">
          {shownError}
        </p>
      )}

      {suggestions.length > 0 && (
        <div className="names-suggestions">
          {suggestions.map((option) => (
            <button
              type="button"
              className="names-suggestion"
              key={option.name}
              disabled={disabled || limitReached}
              // Не забирає фокус із поля, щоб незавершений текст не додався раніше за клік
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => addName(option.name)}
            >
              <Plus className="names-suggestion-icon" aria-hidden="true" />
              {option.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}