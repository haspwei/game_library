import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Star, Tags, Trash2 } from 'lucide-react'
import SafeImage from './SafeImage.jsx'
import TagModal from './TagModal.jsx'
import { STATUS_OPTIONS } from '../utils/library.js'

// Рік з дати у форматі ISO. Для відсутньої або некоректної дати повертає null
function getYear(value) {
  if (!value) return null
  const year = new Date(value).getUTCFullYear()
  return Number.isNaN(year) ? null : year
}

// Таблиця особистої бібліотеки. Статус змінюється прямо в рядку, теги редагуються
// у вікні, видалення потребує підтвердження.
// onStatusChange, onTagsSave і onRemove повертають проміс; onTagsSave дає true при успіху.
// busyIds це номери ігор, запит для яких зараз виконується
export default function LibraryTable({
  items,
  tagNames,
  busyIds,
  onStatusChange,
  onTagsSave,
  onRemove,
}) {
  // Гра, теги якої зараз редагуються у вікні: { gameId, title, tags }
  const [editing, setEditing] = useState(null)
  const [confirmId, setConfirmId] = useState(null)

  // Якщо гра зникла зі списку (видалена, відфільтрована), вікно закривається
  useEffect(() => {
    if (editing && !items.some((item) => item.game.id === editing.gameId)) setEditing(null)
  }, [items, editing])

  async function saveTags(tags) {
    const item = items.find((entry) => entry.game.id === editing.gameId)
    if (!item) {
      setEditing(null)
      return
    }

    const saved = await onTagsSave(item, tags)
    if (saved) setEditing(null)
  }

  async function confirmRemove(item) {
    await onRemove(item)
    setConfirmId(null)
  }

  return (
    <>
      <ul className="lib-list">
        <li className="lib-head" aria-hidden="true">
          <span>Game</span>
          <span>Status</span>
          <span>My tags</span>
          <span>Rating</span>
          <span>My rating</span>
          <span></span>
        </li>

        {items.map((item) => {
          const { game } = item
          const busy = busyIds.has(game.id)
          const meta = [game.genres[0]?.name, getYear(game.releaseDate)].filter(Boolean).join(', ')
          const hasRating = typeof game.rating === 'number'
          const hasMyRating = typeof item.myRating === 'number'

          return (
            <li className="lib-row" key={item.id}>
              <Link to={`/games/${game.id}`} className="lib-game">
                <span className="lib-cover">
                  <SafeImage
                    className="lib-cover-image"
                    src={game.coverUrl}
                    alt=""
                    loading="lazy"
                  />
                </span>
                <span className="lib-game-info">
                  <span className="lib-game-title">{game.title}</span>
                  {meta && <span className="lib-game-meta">{meta}</span>}
                </span>
              </Link>

              <div className="lib-cell lib-status" data-label="Status">
                <select
                  className="input"
                  value={item.status}
                  data-status={item.status}
                  disabled={busy}
                  aria-label={`Status of ${game.title}`}
                  onChange={(event) => onStatusChange(item, event.target.value)}
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lib-cell lib-tags" data-label="My tags">
                {item.tags.length > 0 ? (
                  item.tags.map((tag) => (
                    <span className="lib-tag" key={tag.id}>
                      {tag.name}
                    </span>
                  ))
                ) : (
                  <span className="lib-muted">No tags</span>
                )}
              </div>

              <div className="lib-cell lib-rating" data-label="Rating">
                {hasRating ? (
                  <span className="lib-rating-pill">
                    <Star className="lib-rating-icon" aria-hidden="true" />
                    {game.rating.toFixed(1)}
                  </span>
                ) : (
                  <span className="lib-muted">No rating</span>
                )}
              </div>

              <div className="lib-cell lib-rating" data-label="My rating">
                {hasMyRating ? (
                  <span className="lib-rating-pill lib-rating-pill-mine">
                    <Star className="lib-rating-icon" aria-hidden="true" />
                    {item.myRating}
                  </span>
                ) : (
                  <span className="lib-muted">Not rated</span>
                )}
              </div>

              <div className="lib-actions">
                {confirmId === game.id ? (
                  <>
                    <span className="lib-confirm">Remove?</span>
                    <button
                      type="button"
                      className="button"
                      disabled={busy}
                      onClick={() => confirmRemove(item)}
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
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="lib-icon-button"
                      disabled={busy}
                      title="Edit tags"
                      aria-label={`Edit tags of ${game.title}`}
                      onClick={() =>
                        setEditing({
                          gameId: game.id,
                          title: game.title,
                          tags: item.tags.map((tag) => tag.name),
                        })
                      }
                    >
                      <Tags className="lib-icon" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="lib-icon-button lib-icon-button-danger"
                      disabled={busy}
                      title="Remove from library"
                      aria-label={`Remove ${game.title} from library`}
                      onClick={() => setConfirmId(game.id)}
                    >
                      <Trash2 className="lib-icon" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      {editing && (
        <TagModal
          key={editing.gameId}
          title={editing.title}
          initialTags={editing.tags}
          suggestions={tagNames}
          saving={busyIds.has(editing.gameId)}
          onSave={saveTags}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}