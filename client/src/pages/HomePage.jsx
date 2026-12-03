import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, Star } from 'lucide-react'
import Reveal from '../components/Reveal.jsx'
import SafeImage from '../components/SafeImage.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { getGames } from '../api/gamesApi.js'
import { STATUS_OPTIONS } from '../utils/library.js'
import './HomePage.css'

// Скільки ігор запитується за популярністю: одна головна й решта в рейтингу
const POPULAR_COUNT = 6
const SKELETON_ROWS = POPULAR_COUNT - 1
const MOON_SRC = '/images/moon.webp'

// Швидкість анімації рядка пошуку, мілісекунди
const TYPE_MS = 95
const ERASE_MS = 40
const HOLD_MS = 1500
const PAUSE_MS = 400

// Фільтри в рядку пошуку лише прикрашають блок і не клікаються
const DEMO_FILTERS = [
  { label: 'RPG', active: true },
  { label: 'Action' },
  { label: 'PC (Microsoft Windows)' },
  { label: 'PlayStation 5' },
  { label: 'From 2015', active: true },
  { label: 'Rating 7.0 and higher', active: true },
]

// Загальні дані зразка запису. Назва, обкладинка й жанри беруться з реальної гри,
// решта підходить до будь-якої
const DEMO_ENTRY = {
  status: 'IN_PROGRESS',
  tags: ['favourite', 'weekend', 'replay'],
  rating: 8.5,
  author: 'N',
  comment: 'Really enjoying this one so far.',
}

// Гра для зразка, поки реальні ще не завантажились або їх немає
const FALLBACK_GAME = {
  title: 'Your next favourite',
  coverUrl: null,
  releaseDate: null,
  genres: [{ name: 'RPG' }, { name: 'Action' }],
}

const STAR_COUNT = 10
const DEMO_GENRES_SHOWN = 2

// Рік з дати у форматі ISO. Для відсутньої або некоректної дати повертає null
function getYear(value) {
  if (!value) return null
  const year = new Date(value).getUTCFullYear()
  return Number.isNaN(year) ? null : year
}

// Перший жанр і рік у короткий підпис
function describe(game) {
  return [game.genres?.[0]?.name, getYear(game.releaseDate)].filter(Boolean).join(', ')
}

// Рейтинг гри зі значком. Без рейтингу нічого не показує
function Score({ value, className }) {
  if (typeof value !== 'number') return null

  return (
    <span className={className}>
      <Star className="home-score-icon" aria-hidden="true" />
      {value.toFixed(1)}
    </span>
  )
}

// Наскільки заповнена зірка з номером index (від 1): 0, 0.5 або 1
function fillOf(value, index) {
  if (value >= index) return 1
  if (value === index - 0.5) return 0.5
  return 0
}

// Нерухомий ряд із десяти зірок для зразка оцінки
function DemoStars({ value }) {
  return (
    <span className="demo-stars" role="img" aria-label={`${value} out of 10`}>
      {Array.from({ length: STAR_COUNT }, (_, position) => {
        const index = position + 1
        const fill = fillOf(value, index)

        return (
          <span className="demo-star" key={index}>
            <Star className="demo-star-base" aria-hidden="true" />
            <span
              className="demo-star-fill"
              style={{ clipPath: `inset(0 ${(1 - fill) * 100}% 0 0)` }}
            >
              <Star className="demo-star-icon" aria-hidden="true" />
            </span>
          </span>
        )
      })}
    </span>
  )
}

// Рядок пошуку, у якому по черзі друкуються й стираються назви популярних ігор.
// Весь блок веде в каталог. Висота рядка фіксована, тому друк не зсуває сторінку.
// Без назв (завантаження, помилка) показується звичайна підказка
function TypingSearch({ titles }) {
  const [text, setText] = useState('')

  useEffect(() => {
    setText('')
    if (titles.length === 0) return undefined

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setText(titles[0])
      return undefined
    }

    const words = titles.map((title) => Array.from(title))
    let wordIndex = 0
    let length = 0
    let deleting = false
    let timer = null

    function tick() {
      const word = words[wordIndex]

      if (!deleting) {
        length += 1
        setText(word.slice(0, length).join(''))

        if (length === word.length) {
          deleting = true
          timer = setTimeout(tick, HOLD_MS)
        } else {
          timer = setTimeout(tick, TYPE_MS)
        }
        return
      }

      length -= 1
      setText(word.slice(0, length).join(''))

      if (length === 0) {
        deleting = false
        wordIndex = (wordIndex + 1) % words.length
        timer = setTimeout(tick, PAUSE_MS)
      } else {
        timer = setTimeout(tick, ERASE_MS)
      }
    }

    tick()
    return () => clearTimeout(timer)
  }, [titles])

  return (
    <Link to="/catalog" className="find-demo" aria-label="Open the catalog and search games">
      <span className="find-bar">
        <Search className="find-icon" aria-hidden="true" />
        {titles.length === 0 ? (
          <span className="find-placeholder">Search games</span>
        ) : (
          <span className="find-typed" aria-hidden="true">
            {text}
          </span>
        )}
      </span>

      <span className="find-chips" aria-hidden="true">
        {DEMO_FILTERS.map((filter) => (
          <span className={filter.active ? 'chip chip-active' : 'chip'} key={filter.label}>
            {filter.label}
          </span>
        ))}
      </span>
    </Link>
  )
}

// Обкладинка в блоці з фіксованим співвідношенням сторін: картинка будь-якого розміру
// заповнює його і не розтягує сторінку. Градієнт видно, поки фото немає
function Cover({ game, className }) {
  return (
    <span className={className}>
      <SafeImage className="top-cover-image" src={game.coverUrl} alt={`${game.title} cover`} />
    </span>
  )
}

// Найпопулярніша гра великою карткою
function FeaturedGame({ game }) {
  return (
    <Link to={`/games/${game.id}`} className="top-feature">
      <Cover game={game} className="top-cover" />
      <span className="top-info">
        <span className="top-label">No. 1 right now</span>
        <span className="top-name">{game.title}</span>
        <span className="top-meta">{describe(game)}</span>
        <Score value={game.rating} className="top-score" />
      </span>
    </Link>
  )
}

// Решта популярних ігор рядками з номером місця
function TopRow({ game, place }) {
  return (
    <li>
      <Link to={`/games/${game.id}`} className="top-row">
        <span className="top-rank" aria-hidden="true">
          {place}
        </span>
        <Cover game={game} className="top-thumb" />
        <span className="top-row-text">
          <span className="top-row-name">{game.title}</span>
          <span className="top-meta">{describe(game)}</span>
        </span>
        <Score value={game.rating} className="top-row-score" />
      </Link>
    </li>
  )
}

// Заглушка на час завантаження
function TopSkeleton() {
  return (
    <div className="top-grid" aria-busy="true">
      <div className="top-feature top-skeleton">
        <div className="top-cover"></div>
      </div>
      <div className="top-list">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <div className="top-skeleton-row" key={index}></div>
        ))}
      </div>
    </div>
  )
}

function PopularContent({ games, status, onRetry }) {
  if (status === 'loading') return <TopSkeleton />

  if (status === 'error') {
    return (
      <div className="home-message">
        <p>Could not load games. Check your connection and try again.</p>
        <button type="button" className="button" onClick={onRetry}>
          Try again
        </button>
      </div>
    )
  }

  if (games.length === 0) {
    return (
      <div className="home-message">
        <p>No games in the catalog yet.</p>
      </div>
    )
  }

  const [first, ...rest] = games

  return (
    <div className={rest.length > 0 ? 'top-grid' : 'top-grid top-grid-single'}>
      <FeaturedGame game={first} />
      {rest.length > 0 && (
        <ol className="top-list">
          {rest.map((game, index) => (
            <TopRow key={game.id} game={game} place={index + 2} />
          ))}
        </ol>
      )}
    </div>
  )
}

// Картка зразка запису бібліотеки: реальна гра зі статусом, тегами, оцінкою і коментарем
function LibraryShowcase({ game }) {
  const genres = game.genres.slice(0, DEMO_GENRES_SHOWN).map((genre) => genre.name)
  const meta = describe(game)
  const letter = (Array.from(game.title)[0] ?? '?').toUpperCase()

  return (
    <div className="demo">
      <div className="demo-card">
        <div className="demo-head">
          <span className="demo-cover" aria-hidden="true">
            <SafeImage
              className="demo-cover-image"
              src={game.coverUrl}
              fallback={<span>{letter}</span>}
            />
          </span>
          <div className="demo-head-text">
            <p className="demo-name">{game.title}</p>
            {meta && <p className="top-meta">{meta}</p>}
          </div>
        </div>

        <dl className="demo-list">
          <div className="demo-row">
            <dt>Status</dt>
            <dd>
              {STATUS_OPTIONS.map((option) => (
                <span
                  className={
                    option.value === DEMO_ENTRY.status
                      ? 'demo-status demo-status-active'
                      : 'demo-status'
                  }
                  data-status={option.value}
                  key={option.value}
                >
                  {option.label}
                </span>
              ))}
            </dd>
          </div>

          <div className="demo-row">
            <dt>My tags</dt>
            <dd>
              {DEMO_ENTRY.tags.map((tag) => (
                <span className="demo-tag" key={tag}>
                  {tag}
                </span>
              ))}
            </dd>
          </div>

          <div className="demo-row">
            <dt>My rating</dt>
            <dd className="demo-rating">
              <DemoStars value={DEMO_ENTRY.rating} />
              <span className="demo-score">{DEMO_ENTRY.rating}</span>
            </dd>
          </div>

          <div className="demo-row">
            <dt>Comment</dt>
            <dd className="demo-comment">
              <span className="demo-avatar" aria-hidden="true">
                {DEMO_ENTRY.author}
              </span>
              <p>{DEMO_ENTRY.comment}</p>
            </dd>
          </div>
        </dl>
      </div>

      <div className="demo-reco">
        <p className="demo-reco-main">
          {genres.length > 0 ? (
            <>
              Because you like <span>{genres.join(', ')}</span>
            </>
          ) : (
            'Matches your library'
          )}
        </p>
        <p className="top-meta">Similar to {game.title}</p>
      </div>
    </div>
  )
}

export default function HomePage() {
  const { user, openAuth } = useAuth()

  const [games, setGames] = useState([])
  // loading, ready або error
  const [status, setStatus] = useState('loading')
  // Збільшується при натисканні "Try again" і перезапускає завантаження
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setStatus('loading')

    getGames({ sort: 'popularity_desc', limit: POPULAR_COUNT }, controller.signal)
      .then((data) => {
        setGames(data.items)
        setStatus('ready')
      })
      .catch((error) => {
        // Скасований запит не є помилкою
        if (error.name === 'AbortError') return
        setStatus('error')
      })

    return () => controller.abort()
  }, [attempt])

  // Ті самі ігри, що й у рейтингу, друкуються в рядку пошуку
  const titles = useMemo(
    () => (status === 'ready' ? games.map((game) => game.title.toLowerCase()) : []),
    [games, status]
  )

  // Найпопулярніша гра показується у зразку запису бібліотеки
  const showcaseGame = status === 'ready' && games.length > 0 ? games[0] : FALLBACK_GAME

  return (
    <div className="home">
      <section className="home-hero">
        <div className="home-moon" aria-hidden="true">
          <img className="home-moon-image" src={MOON_SRC} alt="" />
        </div>

        <div className="container">
          <div className="home-hero-box">
            <h1 className="home-hero-title">
              <span>Your personal game</span> <span>library, all</span> <span>in one place</span>
            </h1>
            <p className="home-hero-text">
              Catalog your games, track your progress and get recommendations that fit the way you
              play.
            </p>
            <div className="home-hero-actions">
              {!user && (
                <button
                  type="button"
                  className="button button-primary button-large"
                  onClick={() => openAuth('register')}
                >
                  Get started
                </button>
              )}
              <Link
                to="/catalog"
                className={user ? 'button button-primary button-large' : 'button button-large'}
              >
                Browse catalog
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Reveal className="home-section" id="popular">
        <div className="container">
          <div className="home-head">
            <div>
              <h2 className="home-title">Popular games</h2>
              <p className="home-sub">What players are adding to their libraries right now.</p>
            </div>
            <Link to="/catalog" className="button">
              View full catalog
            </Link>
          </div>

          <PopularContent
            games={games}
            status={status}
            onRetry={() => setAttempt(attempt + 1)}
          />
        </div>
      </Reveal>

      <Reveal className="home-section">
        <div className="container">
          <div className="find-inner">
            <h2 className="home-title">Find the next one</h2>
            <p className="home-sub">
              Search by title and narrow the catalog by genre, platform, release year and rating.
            </p>
            <TypingSearch titles={titles} />
          </div>
        </div>
      </Reveal>

      <Reveal className="home-section">
        <div className="container">
          <div className="own">
            <div className="own-text">
              <h2 className="home-title">Make every game yours</h2>
              <p className="own-lead">
                Give each game a status, add your own tags, rate it from 0.5 to 10 and leave a
                comment. Recommendations come from the genres and platforms in your library.
              </p>
            </div>
            <LibraryShowcase game={showcaseGame} />
          </div>
        </div>
      </Reveal>

      <Reveal className="home-end">
        <div className="container">
          <div className="home-end-box">
            <h2 className="home-end-title">
              {user ? 'Find your next game' : 'Start your collection tonight'}
            </h2>
            <p className="home-end-sub">
              {user
                ? 'Browse the catalog and pick what to play next.'
                : 'Free to join. Your library stays with your account.'}
            </p>
            <div className="home-end-action">
              {user ? (
                <Link to="/catalog" className="button button-primary button-large">
                  Browse catalog
                </Link>
              ) : (
                <button
                  type="button"
                  className="button button-primary button-large"
                  onClick={() => openAuth('register')}
                >
                  Create account
                </button>
              )}
            </div>
          </div>
        </div>
      </Reveal>
    </div>
  )
}