import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import GameForm from '../components/GameForm.jsx'
import { useNotice } from '../context/NoticeContext.jsx'
import { createGame, getFilters, getGame, updateGame } from '../api/gamesApi.js'
import './GameFormPage.css'

// Сторінка додавання (/admin/games/new) і редагування (/admin/games/:id/edit) гри.
// Закрита AdminRoute, тому користувач тут завжди адміністратор
export default function GameFormPage() {
  const { id } = useParams()
  const isEdit = id !== undefined
  const navigate = useNavigate()
  const notify = useNotice()

  const [game, setGame] = useState(null)
  const [options, setOptions] = useState({ genres: [], platforms: [] })
  // loading, ready, notfound або error
  const [status, setStatus] = useState('loading')
  // Збільшується при натисканні "Try again" і перезапускає завантаження
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setStatus('loading')

    // Без підказок жанрів і платформ форма все одно працює, тому їхня помилка не критична
    const filtersRequest = getFilters(controller.signal).catch((error) => {
      if (error.name === 'AbortError') throw error
      return null
    })
    const gameRequest = isEdit ? getGame(id, controller.signal) : Promise.resolve(null)

    Promise.all([filtersRequest, gameRequest])
      .then(([filters, data]) => {
        setOptions({ genres: filters?.genres ?? [], platforms: filters?.platforms ?? [] })
        setGame(data ? data.game : null)
        setStatus('ready')
      })
      .catch((error) => {
        // Скасований запит не є помилкою
        if (error.name === 'AbortError') return
        setStatus(error.status === 404 ? 'notfound' : 'error')
      })

    return () => controller.abort()
  }, [id, isEdit, attempt])

  // Помилки запиту передаються формі, яка показує їх біля полів або над ними
  async function handleSubmit(form) {
    try {
      const data = isEdit ? await updateGame(id, form) : await createGame(form)
      notify(isEdit ? 'Game updated' : 'Game added to the catalog')
      navigate(`/games/${data.game.id}`)
    } catch (error) {
      if (isEdit && error.status === 404) {
        notify('This game no longer exists')
        navigate('/catalog', { replace: true })
        return
      }
      throw error
    }
  }

  function handleCancel() {
    navigate(isEdit ? `/games/${id}` : '/catalog')
  }

  function renderContent() {
    if (status === 'loading') {
      return (
        <div className="game-form-message" aria-busy="true">
          <p>Loading</p>
        </div>
      )
    }

    if (status === 'notfound') {
      return (
        <div className="game-form-message">
          <p>This game does not exist or has been removed from the catalog.</p>
          <Link to="/catalog" className="button button-primary">
            Back to catalog
          </Link>
        </div>
      )
    }

    if (status === 'error') {
      return (
        <div className="game-form-message">
          <p>Could not load the data. Check your connection and try again.</p>
          <button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
        </div>
      )
    }

    return (
      <GameForm
        key={game?.id ?? 'new'}
        initial={game}
        genreOptions={options.genres}
        platformOptions={options.platforms}
        submitLabel={isEdit ? 'Save changes' : 'Add game'}
        onSubmit={handleSubmit}
        onCancel={handleCancel}
      />
    )
  }

  return (
    <div className="game-form-page">
      <div className="container">
        <h1 className="game-form-title">{isEdit ? 'Edit game' : 'Add game'}</h1>
        <p className="game-form-subtitle">
          {isEdit
            ? 'A game edited here is no longer overwritten by catalog synchronization.'
            : 'The game appears in the catalog right after saving.'}
        </p>
        {renderContent()}
      </div>
    </div>
  )
}