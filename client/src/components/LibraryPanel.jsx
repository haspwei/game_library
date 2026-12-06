import { useEffect, useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import LibraryModal from './LibraryModal.jsx'
import { useLibrary } from '../context/LibraryContext.jsx'
import { useNotice } from '../context/NoticeContext.jsx'
import {
  addToLibrary,
  getLibraryEntry,
  removeFromLibrary,
  updateLibraryEntry,
} from '../api/libraryApi.js'
import { DEFAULT_STATUS, STATUS_OPTIONS } from '../utils/library.js'
import { getErrorText } from '../utils/authForm.js'
import './LibraryPanel.css'

// Рядок на сторінці гри для авторизованого користувача. Якщо гри немає в бібліотеці,
// показує кнопку додавання. Якщо є, показує статус і теги з олівцем для змін.
// Додавання і зміни виконуються у вікні LibraryModal
export default function LibraryPanel({ game }) {
  const notify = useNotice()
  const { markAdded, markRemoved } = useLibrary()

  // loading, ready або error
  const [state, setState] = useState('loading')
  // Збільшується при натисканні "Try again" і перезапускає завантаження
  const [attempt, setAttempt] = useState(0)

  const [inLibrary, setInLibrary] = useState(false)
  const [status, setStatus] = useState(DEFAULT_STATUS)
  const [tags, setTags] = useState([])
  const [suggestions, setSuggestions] = useState([])
  const [modalOpen, setModalOpen] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    setState('loading')

    getLibraryEntry(game.id, controller.signal)
      .then((data) => {
        setInLibrary(Boolean(data.entry))
        setStatus(data.entry?.status ?? DEFAULT_STATUS)
        setTags(data.entry ? data.entry.tags.map((tag) => tag.name) : [])
        setSuggestions(data.tags)
        setState('ready')
      })
      .catch((error) => {
        // Скасований запит не є помилкою
        if (error.name === 'AbortError') return
        setState('error')
      })

    return () => controller.abort()
  }, [game.id, attempt])

  // Запам'ятовує запис, який повернув сервер
  function applyEntry(entry) {
    const names = entry.tags.map((tag) => tag.name)

    setInLibrary(true)
    setStatus(entry.status)
    setTags(names)
    setSuggestions((current) => [...new Set([...current, ...names])].sort((a, b) => a.localeCompare(b)))
    markAdded(game.id)
  }

  // Гри вже немає в бібліотеці: видалена тут або в іншій вкладці
  function applyRemoved() {
    setInLibrary(false)
    setStatus(DEFAULT_STATUS)
    setTags([])
    markRemoved(game.id)
  }

  // Повертає текст помилки або null
  async function save(data) {
    const wasInLibrary = inLibrary

    try {
      const result = wasInLibrary
        ? await updateLibraryEntry(game.id, data)
        : await addToLibrary({ gameId: game.id, ...data })

      applyEntry(result.entry)
      notify(wasInLibrary ? 'Library entry updated' : 'Game added to your library')
      setModalOpen(false)
      return null
    } catch (error) {
      if (error.status === 409) {
        // Гру вже додано в іншій вкладці: наступне збереження оновить запис
        setInLibrary(true)
        markAdded(game.id)
        return 'This game is already in your library. Save again to update it.'
      }
      if (error.status === 404 && wasInLibrary) {
        applyRemoved()
        return 'This game is no longer in your library. Save to add it again.'
      }
      return getErrorText(error)
    }
  }

  // Повертає текст помилки або null
  async function remove() {
    try {
      await removeFromLibrary(game.id)
    } catch (error) {
      // 404 означає, що гри там уже немає, тобто результат той самий
      if (error.status !== 404) return getErrorText(error)
    }

    applyRemoved()
    notify('Game removed from your library')
    setModalOpen(false)
    return null
  }

  if (state === 'loading') {
    return <div className="library-state-row" aria-busy="true"></div>
  }

  if (state === 'error') {
    return (
      <div className="library-state-row">
        <span className="library-note">Could not load your library data.</span>
        <button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>
          Try again
        </button>
      </div>
    )
  }

  const statusLabel = STATUS_OPTIONS.find((option) => option.value === status)?.label

  return (
    <>
      <div className="library-state-row">
        {inLibrary ? (
          <>
            <span className="library-status" data-status={status}>
              {statusLabel}
            </span>
            {tags.map((name) => (
              <span className="library-tag" key={name}>
                {name}
              </span>
            ))}
            <button
              type="button"
              className="library-edit"
              title="Edit library entry"
              aria-label="Edit library entry"
              onClick={() => setModalOpen(true)}
            >
              <Pencil className="library-edit-icon" aria-hidden="true" />
            </button>
          </>
        ) : (
          <button
            type="button"
            className="button button-primary library-add"
            onClick={() => setModalOpen(true)}
          >
            <Plus className="library-add-icon" aria-hidden="true" />
            Add to library
          </button>
        )}
      </div>

      {modalOpen && (
        <LibraryModal
          title={game.title}
          inLibrary={inLibrary}
          initialStatus={status}
          initialTags={tags}
          suggestions={suggestions}
          onSave={save}
          onRemove={remove}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  )
}