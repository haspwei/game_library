import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Clock, Star } from 'lucide-react'
import AdminGameActions from '../components/AdminGameActions.jsx'
import CommentList from '../components/CommentList.jsx'
import LibraryPanel from '../components/LibraryPanel.jsx'
import RatingStars from '../components/RatingStars.jsx'
import SafeImage from '../components/SafeImage.jsx'
import Screenshots from '../components/Screenshots.jsx'
import SimilarGames from '../components/SimilarGames.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { getGame } from '../api/gamesApi.js'
import { formatPlaytime } from '../utils/playtime.js'
import './GamePage.css'

// Висота місця, яке займають блок бібліотеки й оцінка авторизованого користувача:
// два блоки по 2.5rem з відступом знизу 1.75rem. Поки токен перевіряється,
// це місце резервується, щоб вміст нижче не зсунувся, коли блоки з'являться
const AUTH_BLOCKS_HEIGHT = '8.5rem'

// Дати релізу зберігаються як північ за UTC, тому й форматуються за UTC
const DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
})

// Дата у читабельному вигляді. Для відсутньої або некоректної дати повертає null
function formatDate(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : DATE_FORMAT.format(date)
}

// Рік з дати у форматі ISO. Для відсутньої або некоректної дати повертає null
function getYear(value) {
  if (!value) return null
  const year = new Date(value).getUTCFullYear()
  return Number.isNaN(year) ? null : year
}

// Заглушка на час завантаження гри. Займає висоту екрана, щоб підвал сторінки
// не опинявся в полі зору і не стрибав донизу, коли дані з'являться
function GameSkeleton() {
  return (
    <div className="game-layout game-layout-loading" aria-hidden="true">
      <div className="game-cover-column">
        <div className="game-cover game-skeleton"></div>
      </div>
      <div className="game-main">
        <div className="game-skeleton game-skeleton-title"></div>
        <div className="game-skeleton game-skeleton-line"></div>
        <div className="game-skeleton game-skeleton-line game-skeleton-short"></div>
        <div className="game-skeleton game-skeleton-block"></div>
      </div>
    </div>
  )
}

export default function GamePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { user, loading: authLoading, openAuth } = useAuth()

  const [game, setGame] = useState(null)
  const [similar, setSimilar] = useState([])
  // loading, ready, notfound або error
  const [status, setStatus] = useState('loading')
  // Збільшується при натисканні "Try again" і перезапускає завантаження
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setStatus('loading')

    getGame(id, controller.signal)
      .then((data) => {
        setGame(data.game)
        setSimilar(data.similar)
        setStatus('ready')
      })
      .catch((error) => {
        // Скасований запит не є помилкою
        if (error.name === 'AbortError') return
        setStatus(error.status === 404 ? 'notfound' : 'error')
      })

    return () => controller.abort()
  }, [id, attempt])

  // Повертає туди, звідки користувач прийшов (каталог зі збереженими фільтрами).
  // Якщо сторінку відкрито за прямим посиланням, веде в каталог
  function goBack() {
    if (location.key !== 'default') navigate(-1)
    else navigate('/catalog')
  }

  // Підсумковий рейтинг гри змінився після оцінки користувача
  function handleRatingSummary(summary) {
    setGame((previous) =>
      previous
        ? { ...previous, rating: summary.rating, ratingsCount: summary.ratingsCount }
        : previous
    )
  }

  function renderContent() {
    if (status === 'loading') return <GameSkeleton />

    if (status === 'notfound') {
      return (
        <div className="game-message">
          <h1 className="game-message-title">Game not found</h1>
          <p>This game does not exist or has been removed from the catalog.</p>
          <Link to="/catalog" className="button button-primary">
            Back to catalog
          </Link>
        </div>
      )
    }

    if (status === 'error') {
      return (
        <div className="game-message">
          <p>Could not load the game. Check your connection and try again.</p>
          <button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
        </div>
      )
    }

    const year = getYear(game.releaseDate)
    const releaseDate = formatDate(game.releaseDate)
    const hasRating = typeof game.rating === 'number'

    // Час проходження показується пігулкою під обкладинкою на широких екранах
    // і пунктом блоку подробиць на вузьких. Без даних formatPlaytime повертає
    // порожній рядок, і обидва елементи не виводяться
    const playtimeText = formatPlaytime(game.playtime)

    // Рядки блоку з подробицями. Порожні значення не показуються
    const details = [
      { label: 'Release date', value: releaseDate },
      { label: 'Developer', value: game.developer },
      { label: 'Publisher', value: game.publisher },
    ].filter((row) => row.value)

    return (
      <>
        <article className="game-layout">
          <div className="game-cover-column">
            <div className="game-cover">
              <SafeImage
                className="game-cover-image"
                src={game.coverUrl}
                alt={`${game.title} cover`}
              />
            </div>

            {playtimeText && (
              <div className="game-playtime">
                <span className="game-playtime-icon" aria-hidden="true">
                  <Clock className="game-playtime-icon-svg" strokeWidth={2} />
                </span>
                <span className="game-playtime-body">
                  <span className="game-playtime-label">Average playtime</span>
                  <span className="game-playtime-value">{playtimeText}</span>
                </span>
              </div>
            )}
          </div>

          <div className="game-main">
            <h1 className="game-title">{game.title}</h1>

            <div className="game-facts">
              {year !== null && <span className="game-year">{year}</span>}
              {hasRating && (
                <span className="game-rating">
                  <Star className="game-rating-icon" aria-hidden="true" />
                  <span className="game-rating-value">{game.rating.toFixed(1)}</span>
                  <span className="game-rating-scale">/ 10</span>
                </span>
              )}
              {game.ratingsCount > 0 && (
                <span className="game-rating-count">
                  {game.ratingsCount} {game.ratingsCount === 1 ? 'user rating' : 'user ratings'}
                </span>
              )}
            </div>

            {game.genres.length > 0 && (
              <div className="game-chips">
                {game.genres.map((genre) => (
                  <span className="chip" key={genre.name}>
                    {genre.name}
                  </span>
                ))}
              </div>
            )}

            <AdminGameActions gameId={game.id} />

            {game.description && <p className="game-description">{game.description}</p>}

            {authLoading && <div style={{ height: AUTH_BLOCKS_HEIGHT }} aria-hidden="true"></div>}

            {user && (
              <>
                <LibraryPanel key={game.id} game={game} />
                <RatingStars key={game.id} gameId={game.id} onSummary={handleRatingSummary} />
              </>
            )}

            {!authLoading && !user && (
              <div className="game-actions">
                <p className="game-actions-text">
                  Log in to add this game to your library, rate it and leave a comment.
                </p>
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => openAuth('login')}
                >
                  Log in
                </button>
              </div>
            )}

            {(details.length > 0 || playtimeText) && (
              <dl
                className={details.length > 0 ? 'game-details' : 'game-details game-details-compact'}
              >
                {details.map((row) => (
                  <div className="game-detail" key={row.label}>
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}

                {playtimeText && (
                  <div className="game-detail game-detail-playtime">
                    <dt>Average playtime</dt>
                    <dd>
                      <Clock className="game-detail-playtime-icon" aria-hidden="true" />
                      {playtimeText}
                    </dd>
                  </div>
                )}
              </dl>
            )}

            {game.platforms.length > 0 && (
              <div className="game-platforms">
                <h2 className="game-block-title">Platforms</h2>
                <div className="game-chips">
                  {game.platforms.map((platform) => (
                    <span className="chip" key={platform.name}>
                      {platform.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </article>

        {game.screenshots.length > 0 && (
          <section className="game-section">
            <h2 className="game-section-title">Screenshots</h2>
            <Screenshots key={game.id} urls={game.screenshots} title={game.title} />
          </section>
        )}

        <SimilarGames key={game.id} games={similar} />

        <CommentList key={game.id} gameId={game.id} />
      </>
    )
  }

  return (
    <div className="game-page">
      {status === 'ready' && game?.coverUrl && (
        <div className="game-backdrop" key={game.id} aria-hidden="true">
          <SafeImage className="game-backdrop-image" src={game.coverUrl} />
        </div>
      )}

      <div className="container">
        <button type="button" className="game-back" onClick={goBack}>
          <ArrowLeft className="game-back-icon" aria-hidden="true" />
          Back
        </button>
        {renderContent()}
      </div>
    </div>
  )
}