import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import TagEditor from './TagEditor.jsx'
import './TagModal.css'

// Вікно редагування тегів однієї гри. Відкривається поверх сторінки, закривається
// клавішею Escape, кліком по затемненню або кнопками. Поки йде збереження, закрити його
// не можна. onSave отримує новий список тегів і повертає проміс: true при успіху,
// тоді вікно закриває той, хто його відкрив
export default function TagModal({ title, initialTags, suggestions, saving, onSave, onClose }) {
  const [tags, setTags] = useState(initialTags)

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

  // Затемнення не є елементом керування: закриття з клавіатури виконує Escape,
  // тому для допоміжних технологій воно позначене як декоративне
  return (
    <div className="tag-modal-backdrop" role="presentation" onMouseDown={handleBackdropDown}>
      <div className="tag-modal" role="dialog" aria-modal="true" aria-label={`Tags for ${title}`}>
        <div className="tag-modal-head">
          <div className="tag-modal-heading">
            <h2 className="tag-modal-title">Edit tags</h2>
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

        <div className="tag-modal-body">
          <TagEditor tags={tags} onChange={setTags} suggestions={suggestions} disabled={saving} />
        </div>

        <div className="tag-modal-actions">
          <button
            type="button"
            className="button button-primary"
            disabled={saving}
            onClick={() => onSave(tags)}
          >
            {saving ? 'Saving...' : 'Save tags'}
          </button>
          <button type="button" className="button" disabled={saving} onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}