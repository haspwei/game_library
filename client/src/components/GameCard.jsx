import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Plus } from 'lucide-react'
import SafeImage from './SafeImage.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useLibrary } from '../context/LibraryContext.jsx'
import { useNotice } from '../context/NoticeContext.jsx'
import { addToLibrary } from '../api/libraryApi.js'
import { DEFAULT_STATUS } from '../utils/library.js'
import { getErrorText } from '../utils/authForm.js'
import './GameCard.css'

// Обкладинка в базі має подвійний розмір. Звичайна версія лежить поруч під сусіднім
// сегментом адреси і для екранів без високої щільності пікселів цілком достатня
const DOUBLE_COVER_SEGMENT = '/t_cover_big_2x/'
const SINGLE_COVER_SEGMENT = '/t_cover_big/'

// Значення srcSet для обкладинки: звичайна версія для звичайних екранів,
// подвійна для екранів з високою щільністю пікселів. Для адрес іншого вигляду
// (наприклад, власних завантажень) повертає undefined, і діє лише src
function getCoverSrcSet(url) {
  if (typeof url !== 'string' || !url.includes(DOUBLE_COVER_SEGMENT)) return undefined
  const single = url.replace(DOUBLE_COVER_SEGMENT, SINGLE_COVER_SEGMENT)
  return `${single} 1x, ${url} 2x`
}

// Рік з дати у форматі ISO. Для відсутньої або некоректної дати повертає null
function getYear(dateString) {
  if (!dateString) return null
  const year = new Date(dateString).getUTCFullYear()
  return Number.isNaN(year) ? null : year
}

// Кнопка швидкого додавання гри до бібліотеки зі статусом за замовчуванням.
// Для гри, що вже в бібліотеці, показує позначку. Гостям і поки список
// бібліотеки не завантажено нічого не показує. Картка є посиланням,
// тому клік не має переходити на сторінку гри
function QuickAdd({ gameId }) {
  const { user } = useAuth()
  const { ready, gameIds, markAdded } = useLibrary()
  const notify = useNotice()
  const [busy, setBusy] = useState(false)

  if (!user || !ready) return null

  if (gameIds.has(gameId)) {
    return (
      <span className="game-card-badge" title="In your library">
        <Check className="game-card-badge-icon" aria-label="In your library" />
      </span>
    )
  }

  async function handleClick(event) {
    event.preventDefault()
    event.stopPropagation()
    if (busy) return

    setBusy(true)
    try {
      await addToLibrary({ gameId, status: DEFAULT_STATUS, tags: [] })
      markAdded(gameId)
      notify('Added to your library as "Want to play"')
    } catch (error) {
      if (error.status === 409) {
        markAdded(gameId)
        notify('This game is already in your library')
      } else {
        notify(getErrorText(error))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      className="game-card-add"
      disabled={busy}
      onClick={handleClick}
      title="Add to library"
      aria-label="Add to library"
    >
      <Plus className="game-card-add-icon" aria-hidden="true" />
    </button>
  )
}

// Картка гри. Дані мають формат відповіді GET /api/games.
// eager вмикають для карток, які видно без прокрутки: їхня обкладинка вантажиться
// одразу, а в решти лише коли наближається до екрана
export default function GameCard({ game, eager = false }) {
  const genre = game.genres?.[0]?.name
  const year = getYear(game.releaseDate)
  const meta = [genre, year].filter(Boolean).join(', ')
  const hasRating = typeof game.rating === 'number'

  return (
    <Link to={`/games/${game.id}`} className="game-card">
      <div className="game-card-cover">
        <SafeImage
          className="game-card-image"
          src={game.coverUrl}
          srcSet={getCoverSrcSet(game.coverUrl)}
          loading={eager ? 'eager' : 'lazy'}
        />
        <QuickAdd gameId={game.id} />
      </div>
      <h3 className="game-card-title" title={game.title}>
        {game.title}
      </h3>
      <p className="game-card-meta">
        <span>{meta}</span>
        {hasRating && <span className="game-card-rating">{game.rating.toFixed(1)}</span>}
      </p>
    </Link>
  )
}

// Заглушка на час завантаження списку
export function GameCardSkeleton() {
  return (
    <div className="game-card game-card-skeleton" aria-hidden="true">
      <div className="game-card-cover"></div>
      <div className="skeleton-line skeleton-line-title"></div>
      <div className="skeleton-line skeleton-line-meta"></div>
    </div>
  )
}