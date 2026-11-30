import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Library, Tag, Sparkles } from 'lucide-react'
import Reveal from '../components/Reveal.jsx'
import GameCard, { GameCardSkeleton } from '../components/GameCard.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { getGames } from '../api/gamesApi.js'
import './HomePage.css'

const POPULAR_COUNT = 4
const MOON_SRC = '/images/moon.webp'

// active: true показує тег заповненим, як вибраний статус
const FEATURES = [
  {
    id: 'library',
    title: 'Personal library',
    text: 'Add games and set a status for each one, so you always know where you left off.',
    Icon: Library,
    chips: [
      { label: 'Playing', active: true },
      { label: 'Completed' },
      { label: 'Want to play' },
    ],
  },
  {
    id: 'tags',
    title: 'Tags and filters',
    text: 'Make your own tags and filter by genre, platform or year.',
    Icon: Tag,
    chips: [{ label: 'Favourite' }, { label: 'Co-op' }, { label: 'Play this summer' }],
  },
  {
    id: 'recommendations',
    title: 'Recommendations',
    text: 'Picks based on the genres, platforms and tags already in your library.',
    Icon: Sparkles,
    chips: [{ label: 'Based on your games' }, { label: 'Popular in your genre' }],
  },
]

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

  function renderGames() {
    if (status === 'loading') {
      return (
        <div className="games-grid">
          {Array.from({ length: POPULAR_COUNT }, (_, index) => (
            <GameCardSkeleton key={index} />
          ))}
        </div>
      )
    }

    if (status === 'error') {
      return (
        <div className="games-message">
          <p>Could not load games. Check your connection and try again.</p>
          <button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
        </div>
      )
    }

    if (games.length === 0) {
      return (
        <div className="games-message">
          <p>No games in the catalog yet.</p>
        </div>
      )
    }

    return (
      <div className="games-grid">
        {games.map((game) => (
          <GameCard key={game.id} game={game} />
        ))}
      </div>
    )
  }

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-moon" aria-hidden="true">
          <img className="hero-moon-image" src={MOON_SRC} alt="" />
        </div>

        <div className="container hero-inner">
          <h1 className="hero-title">Your personal game library, all in one place</h1>
          <p className="hero-text">
            Catalog your games, track your progress and get recommendations that fit the way you
            play.
          </p>
          <div className="hero-actions">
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
      </section>

      <Reveal className="screen" id="popular">
        <div className="container">
          <h2 className="section-title">Popular games</h2>
          <p className="section-subtitle">What players are adding to their libraries right now.</p>
          {renderGames()}
          <div className="section-more">
            <Link to="/catalog" className="button">
              View full catalog
            </Link>
          </div>
        </div>
      </Reveal>

      <Reveal className="screen">
        <div className="container">
          <h2 className="section-title">Everything your collection needs</h2>
          <p className="section-subtitle">
            One place for every game you own, finished or still waiting.
          </p>

          <div className="features-grid">
            {FEATURES.map(({ id, title, text, Icon, chips }) => (
              <article className="feature-card" key={id}>
                <div className="feature-icon">
                  <Icon className="feature-icon-svg" strokeWidth={1.8} />
                </div>
                <h3 className="feature-title">{title}</h3>
                <p className="feature-text">{text}</p>
                <div className="feature-chips">
                  {chips.map((chip) => (
                    <span className={chip.active ? 'chip chip-active' : 'chip'} key={chip.label}>
                      {chip.label}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
      </Reveal>

      <Reveal className="screen end">
        <div className="container">
          <h2 className="section-title">
            {user ? 'Find your next game' : 'Start your collection tonight'}
          </h2>
          <p className="section-subtitle">
            {user
              ? 'Browse the catalog and pick what to play next.'
              : 'Free to join. Your library stays with your account.'}
          </p>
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
      </Reveal>
    </div>
  )
}