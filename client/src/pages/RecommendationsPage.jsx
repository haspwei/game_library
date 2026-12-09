import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import GameCard, { GameCardSkeleton } from '../components/GameCard.jsx'
import { getRecommendations } from '../api/libraryApi.js'
import './RecommendationsPage.css'

const SKELETON_COUNT = 12
const PLATFORMS_SHOWN = 3

// Скільки перших карток вантажать обкладинки одразу: це ті, що видно без прокрутки
const EAGER_COUNT = 6

// Головний рядок пояснення: за якими жанрами чи платформами гру запропоновано
function describeMatch(reason) {
  if (reason.genres.length > 0) return `Because you like ${reason.genres.join(', ')}`
  if (reason.platforms.length > 0) return `Matches your platforms: ${reason.platforms.join(', ')}`
  return 'Matches your library'
}

// Сторінка персональних рекомендацій. Підстава показується під кожною грою
export default function RecommendationsPage() {
  const [result, setResult] = useState(null)
  // loading, ready або error
  const [status, setStatus] = useState('loading')
  // Збільшується при натисканні "Try again" і перезапускає завантаження
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setStatus('loading')

    getRecommendations(controller.signal)
      .then((data) => {
        setResult(data)
        setStatus('ready')
      })
      .catch((error) => {
        // Скасований запит не є помилкою
        if (error.name === 'AbortError') return
        setStatus('error')
      })

    return () => controller.abort()
  }, [attempt])

  function renderContent() {
    // Заглушка має ту саму будову, що й готовий елемент (картка і місце під підпис),
    // щоб сторінка не стрибала при появі даних
    if (status === 'loading') {
      return (
        <div className="recs-grid" aria-busy="true">
          {Array.from({ length: SKELETON_COUNT }, (_, index) => (
            <div className="recs-item" key={index}>
              <GameCardSkeleton />
              <div className="recs-reason-placeholder" aria-hidden="true"></div>
            </div>
          ))}
        </div>
      )
    }

    if (status === 'error') {
      return (
        <div className="recs-message">
          <p>Could not load recommendations. Check your connection and try again.</p>
          <button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
        </div>
      )
    }

    if (result.libraryEmpty) {
      return (
        <div className="recs-message">
          <p>Your library is empty. Add games you play or like to get recommendations.</p>
          <Link to="/catalog" className="button button-primary">
            Browse catalog
          </Link>
        </div>
      )
    }

    if (result.items.length === 0) {
      return (
        <div className="recs-message">
          <p>
            There is not enough data about your taste yet. Add more games you enjoy or rate the
            ones you have played.
          </p>
          <Link to="/library" className="button">
            Open my library
          </Link>
        </div>
      )
    }

    return (
      <div className="recs-grid">
        {result.items.map((game, index) => (
          <div className="recs-item" key={game.id}>
            <GameCard game={game} eager={index < EAGER_COUNT} />
            <div className="recs-reason">
              <p className="recs-reason-main">{describeMatch(game.reason)}</p>
              {game.reason.basedOn && (
                <p className="recs-reason-extra">
                  Similar to{' '}
                  <Link to={`/games/${game.reason.basedOn.id}`} className="recs-reason-link">
                    {game.reason.basedOn.title}
                  </Link>
                </p>
              )}
              {game.platforms.length > 0 && (
                <p className="recs-reason-extra">
                  {game.platforms
                    .slice(0, PLATFORMS_SHOWN)
                    .map((platform) => platform.name)
                    .join(', ')}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="recs">
      <div className="container">
        <h1 className="recs-title">Recommendations</h1>
        <p className="recs-subtitle">Games picked from the genres and platforms in your library.</p>
        {renderContent()}
      </div>
    </div>
  )
}