import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { useNotice } from '../context/NoticeContext.jsx'
import { getMyRating, removeRating, setRating } from '../api/reviewsApi.js'
import { getErrorText } from '../utils/authForm.js'
import './RatingStars.css'

const STAR_COUNT = 10

// Оцінка від 0.5 до 10 з кроком 0.5: одна зірка дорівнює одному балу.
// Повертає, наскільки заповнена зірка з номером index (від 1): 0, 0.5 або 1
function fillOf(value, index) {
  if (value >= index) return 1
  if (value === index - 0.5) return 0.5
  return 0
}

// Оцінка гри поточним користувачем. Кожна зірка має дві зони натискання:
// ліва ставить x.5 бала, права x балів. onSummary отримує новий підсумковий
// рейтинг гри { rating, ratingsCount } після кожної зміни
export default function RatingStars({ gameId, onSummary }) {
  const notify = useNotice()

  // loading, ready або error
  const [state, setState] = useState('loading')
  // Збільшується при натисканні "Try again" і перезапускає завантаження
  const [attempt, setAttempt] = useState(0)
  const [value, setValue] = useState(null)
  // Значення, над яким зараз курсор або фокус
  const [hover, setHover] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    setState('loading')

    getMyRating(gameId, controller.signal)
      .then((data) => {
        setValue(data.value)
        setState('ready')
      })
      .catch((error) => {
        // Скасований запит не є помилкою
        if (error.name === 'AbortError') return
        setState('error')
      })

    return () => controller.abort()
  }, [gameId, attempt])

  // Виконує запит і застосовує відповідь сервера
  async function apply(action) {
    if (busy) return

    setBusy(true)
    try {
      const data = await action()
      setValue(data.value)
      onSummary(data.game)
    } catch (error) {
      if (error.status === 404) notify('This game is no longer available')
      else notify(getErrorText(error))
    } finally {
      setBusy(false)
    }
  }

  if (state === 'loading') {
    return <div className="rating-box" aria-busy="true"></div>
  }

  if (state === 'error') {
    return (
      <div className="rating-box">
        <span className="rating-note">Could not load your rating.</span>
        <button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>
          Try again
        </button>
      </div>
    )
  }

  const shown = hover ?? value ?? 0
  const label = hover === null && value === null ? 'Not rated' : `${shown} / 10`

  return (
    <div className="rating-box">
      <span className="rating-title">Your rating</span>

      <div className="rating-stars" onMouseLeave={() => setHover(null)}>
        {Array.from({ length: STAR_COUNT }, (_, position) => {
          const index = position + 1
          const fill = fillOf(shown, index)

          return (
            <span className="rating-star" key={index}>
              <Star className="rating-star-base" aria-hidden="true" />
              <span
                className="rating-star-fill"
                style={{ clipPath: `inset(0 ${(1 - fill) * 100}% 0 0)` }}
              >
                <Star className="rating-star-icon" aria-hidden="true" />
              </span>

              {[index - 0.5, index].map((points) => (
                <button
                  type="button"
                  key={points}
                  className={
                    points === index ? 'rating-hit rating-hit-right' : 'rating-hit rating-hit-left'
                  }
                  disabled={busy}
                  aria-label={`Rate ${points} out of 10`}
                  aria-pressed={value === points}
                  onMouseEnter={() => setHover(points)}
                  onFocus={() => setHover(points)}
                  onBlur={() => setHover(null)}
                  onClick={() => apply(() => setRating(gameId, points))}
                />
              ))}
            </span>
          )
        })}
      </div>

      <div className="rating-footer">
        <span className="rating-value">{label}</span>

        {value !== null && (
          <button
            type="button"
            className="rating-clear"
            disabled={busy}
            onClick={() => {
              setHover(null)
              void apply(() => removeRating(gameId))
            }}
          >
            Remove rating
          </button>
        )}
      </div>
    </div>
  )
}