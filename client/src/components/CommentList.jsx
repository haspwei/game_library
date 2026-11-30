import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import SafeImage from './SafeImage.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useNotice } from '../context/NoticeContext.jsx'
import { deleteComment, getComments, postComment } from '../api/reviewsApi.js'
import { getErrorText } from '../utils/authForm.js'
import './CommentList.css'

const PAGE_SIZE = 10
// Збігається з обмеженням на сервері
const COMMENT_MAX_LENGTH = 1000

const DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
})

// Дата у читабельному вигляді. Для некоректної дати повертає порожній рядок
function formatDate(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : DATE_FORMAT.format(date)
}

// Секція коментарів на сторінці гри: форма для авторизованих користувачів і список
// з підвантаженням старіших коментарів. Видаляти може автор коментаря
// або адміністратор
export default function CommentList({ gameId }) {
  const { user, isAdmin, loading: authLoading, openAuth } = useAuth()
  const notify = useNotice()

  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  // loading, ready або error
  const [status, setStatus] = useState('loading')
  // Збільшується при натисканні "Try again" і перезапускає завантаження
  const [attempt, setAttempt] = useState(0)
  const [loadingMore, setLoadingMore] = useState(false)

  const [text, setText] = useState('')
  const [posting, setPosting] = useState(false)
  const [formError, setFormError] = useState('')

  const [confirmId, setConfirmId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    setStatus('loading')

    getComments(gameId, { limit: PAGE_SIZE }, controller.signal)
      .then((data) => {
        setItems(data.items)
        setTotal(data.total)
        setHasMore(data.hasMore)
        setStatus('ready')
      })
      .catch((error) => {
        // Скасований запит не є помилкою
        if (error.name === 'AbortError') return
        setStatus('error')
      })

    return () => controller.abort()
  }, [gameId, attempt])

  // Якщо всі завантажені коментарі видалено, а на сервері є ще, список вантажиться заново
  useEffect(() => {
    if (status === 'ready' && items.length === 0 && hasMore) setAttempt((value) => value + 1)
  }, [status, items.length, hasMore])

  async function loadMore() {
    if (loadingMore || items.length === 0) return

    setLoadingMore(true)
    try {
      const data = await getComments(gameId, {
        limit: PAGE_SIZE,
        before: items[items.length - 1].id,
      })

      setItems((previous) => {
        const known = new Set(previous.map((item) => item.id))
        return [...previous, ...data.items.filter((item) => !known.has(item.id))]
      })
      setTotal(data.total)
      setHasMore(data.hasMore)
    } catch (error) {
      notify(getErrorText(error))
    } finally {
      setLoadingMore(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()

    const value = text.trim()
    if (!value || posting) return

    setPosting(true)
    setFormError('')

    try {
      const data = await postComment(gameId, value)
      setItems((previous) => [
        data.comment,
        ...previous.filter((item) => item.id !== data.comment.id),
      ])
      setTotal(data.total)
      setText('')
    } catch (error) {
      setFormError(getErrorText(error))
    } finally {
      setPosting(false)
    }
  }

  function dropComment(id, nextTotal) {
    setItems((previous) => previous.filter((item) => item.id !== id))
    setTotal(nextTotal)
  }

  async function handleDelete(comment) {
    if (deletingId !== null) return

    setDeletingId(comment.id)
    try {
      const data = await deleteComment(comment.id)
      dropComment(comment.id, data.total)
    } catch (error) {
      // Коментар уже видалено в іншій вкладці, у списку він теж має зникнути
      if (error.status === 404) dropComment(comment.id, Math.max(0, total - 1))
      else notify(getErrorText(error))
    } finally {
      setDeletingId(null)
      setConfirmId(null)
    }
  }

  function renderForm() {
    if (authLoading) return null

    if (!user) {
      return (
        <div className="comments-login">
          <p className="comments-login-text">Log in to leave a comment.</p>
          <button type="button" className="button" onClick={() => openAuth('login')}>
            Log in
          </button>
        </div>
      )
    }

    const nearLimit = text.length >= COMMENT_MAX_LENGTH * 0.9

    return (
      <form className="comments-form" onSubmit={handleSubmit}>
        <textarea
          className="input comments-input"
          value={text}
          rows={3}
          maxLength={COMMENT_MAX_LENGTH}
          disabled={posting}
          placeholder="Share your thoughts about this game"
          aria-label="Write a comment"
          onChange={(event) => {
            setText(event.target.value)
            setFormError('')
          }}
        />

        <div className="comments-form-row">
          <span className={nearLimit ? 'comments-counter comments-counter-full' : 'comments-counter'}>
            {text.length} / {COMMENT_MAX_LENGTH}
          </span>
          <button
            type="submit"
            className="button button-primary"
            disabled={!text.trim() || posting}
            aria-busy={posting}
          >
            {posting ? 'Posting...' : 'Post comment'}
          </button>
        </div>

        {formError && (
          <p className="comments-error" role="alert">
            {formError}
          </p>
        )}
      </form>
    )
  }

  function renderList() {
    if (status === 'loading') {
      return (
        <div className="comments-message" aria-busy="true">
          <p>Loading comments</p>
        </div>
      )
    }

    if (status === 'error') {
      return (
        <div className="comments-message">
          <p>Could not load comments. Check your connection and try again.</p>
          <button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
        </div>
      )
    }

    if (items.length === 0) {
      return (
        <div className="comments-message">
          <p>No comments yet. Be the first to share your thoughts.</p>
        </div>
      )
    }

    return (
      <>
        <ul className="comments-list">
          {items.map((comment) => {
            const canDelete = Boolean(user) && (user.id === comment.user.id || isAdmin)
            const busy = deletingId === comment.id
            const initial = (Array.from(comment.user.username)[0] ?? '?').toUpperCase()

            return (
              <li className="comment" key={comment.id}>
                <span className="comment-avatar" aria-hidden="true">
                  <SafeImage
                    className="comment-avatar-image"
                    src={comment.user.avatarUrl}
                    fallback={<span>{initial}</span>}
                  />
                </span>

                <div className="comment-body">
                  <div className="comment-head">
                    <span className="comment-author">{comment.user.username}</span>
                    <time className="comment-date" dateTime={comment.createdAt}>
                      {formatDate(comment.createdAt)}
                    </time>
                  </div>
                  <p className="comment-text">{comment.text}</p>
                </div>

                {canDelete &&
                  (confirmId === comment.id ? (
                    <div className="comment-actions">
                      <span className="comment-confirm">Delete?</span>
                      <button
                        type="button"
                        className="button"
                        disabled={busy}
                        onClick={() => handleDelete(comment)}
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
                    </div>
                  ) : (
                    <div className="comment-actions">
                      <button
                        type="button"
                        className="comment-delete"
                        title="Delete comment"
                        aria-label="Delete comment"
                        onClick={() => setConfirmId(comment.id)}
                      >
                        <Trash2 className="comment-delete-icon" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
              </li>
            )
          })}
        </ul>

        {hasMore && (
          <div className="comments-more">
            <button type="button" className="button" disabled={loadingMore} onClick={loadMore}>
              {loadingMore ? 'Loading...' : 'Show more comments'}
            </button>
          </div>
        )}
      </>
    )
  }

  return (
    <section className="game-section" aria-label="Comments">
      <h2 className="game-section-title">
        Comments
        {status === 'ready' && total > 0 && <span className="comments-count">{total}</span>}
      </h2>
      {renderForm()}
      {renderList()}
    </section>
  )
}