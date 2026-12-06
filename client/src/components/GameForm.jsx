import { useEffect, useRef, useState } from 'react'
import AuthField from './AuthField.jsx'
import NameListEditor from './NameListEditor.jsx'
import SafeImage from './SafeImage.jsx'
import { getErrorText, getFieldErrors } from '../utils/authForm.js'
import { formatPlaytime } from '../utils/playtime.js'
import './GameForm.css'

// Обмеження збігаються з тими, що перевіряє сервер
const TITLE_MAX_LENGTH = 200
const DESCRIPTION_MAX_LENGTH = 5000
const COMPANY_MAX_LENGTH = 200
const PLAYTIME_MAX = 600000
const MAX_GENRES = 20
const MAX_PLATFORMS = 30
const YEAR_MIN = 1950
const YEAR_MAX = 2100

const COVER_MAX_BYTES = 5 * 1024 * 1024
const COVER_TYPES = ['image/jpeg', 'image/png']

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

// Дата з бази (ISO, північ за UTC) у значення поля дати РРРР-ММ-ДД.
// Для відсутньої або некоректної дати повертає порожній рядок
function toDateInput(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10)
}

// Повертає помилки полів у форматі { поле: текст }. Порожній об'єкт означає, що все гаразд
function validate(values) {
  const problems = {}

  const title = values.title.trim()
  if (!title) problems.title = 'Enter a title'
  else if (title.length > TITLE_MAX_LENGTH) {
    problems.title = `Title must be at most ${TITLE_MAX_LENGTH} characters long`
  }

  if (values.description.length > DESCRIPTION_MAX_LENGTH) {
    problems.description = `Description must be at most ${DESCRIPTION_MAX_LENGTH} characters long`
  }

  if (values.developer.trim().length > COMPANY_MAX_LENGTH) {
    problems.developer = `Developer must be at most ${COMPANY_MAX_LENGTH} characters long`
  }
  if (values.publisher.trim().length > COMPANY_MAX_LENGTH) {
    problems.publisher = `Publisher must be at most ${COMPANY_MAX_LENGTH} characters long`
  }

  if (values.releaseDate) {
    const match = DATE_PATTERN.exec(values.releaseDate)
    if (!match) {
      problems.releaseDate = 'Enter a date as YYYY-MM-DD'
    } else {
      const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
      const date = new Date(Date.UTC(year, month - 1, day))
      const isReal = date.getUTCMonth() === month - 1 && date.getUTCDate() === day

      if (year < YEAR_MIN || year > YEAR_MAX) {
        problems.releaseDate = `Year must be from ${YEAR_MIN} to ${YEAR_MAX}`
      } else if (!isReal) {
        problems.releaseDate = 'Enter a real date'
      }
    }
  }

  const playtime = values.playtime.trim()
  if (playtime) {
    const number = /^\d+$/.test(playtime) ? Number(playtime) : Number.NaN
    if (!Number.isInteger(number) || number < 1 || number > PLAYTIME_MAX) {
      problems.playtime = `Playtime must be a whole number of minutes from 1 to ${PLAYTIME_MAX}`
    }
  }

  if (values.genres.length === 0) problems.genres = 'Choose at least one genre'
  if (values.platforms.length === 0) problems.platforms = 'Choose at least one platform'

  return problems
}

// Форма додавання й редагування гри. initial це гра у форматі GET /api/games/:id
// або null для нової. onSubmit отримує FormData і повертає проміс: якщо він завершується
// помилкою, форма показує її. Після успіху навігацію виконує той, хто відкрив форму.
// genreOptions і platformOptions це наявні в каталозі назви у форматі [{ name, count }]
export default function GameForm({
  initial,
  genreOptions,
  platformOptions,
  submitLabel,
  onSubmit,
  onCancel,
}) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [releaseDate, setReleaseDate] = useState(toDateInput(initial?.releaseDate))
  const [developer, setDeveloper] = useState(initial?.developer ?? '')
  const [publisher, setPublisher] = useState(initial?.publisher ?? '')
  const [playtime, setPlaytime] = useState(initial?.playtime ? String(initial.playtime) : '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [genres, setGenres] = useState(initial ? initial.genres.map((g) => g.name) : [])
  const [platforms, setPlatforms] = useState(initial ? initial.platforms.map((p) => p.name) : [])

  // Новий файл обкладинки і ознака того, що поточну треба прибрати
  const [coverFile, setCoverFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [removeCover, setRemoveCover] = useState(false)
  const [coverError, setCoverError] = useState('')
  const fileInputRef = useRef(null)

  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const formErrorRef = useRef(null)

  // Адреса для попереднього перегляду вибраного файлу звільняється, коли файл змінюється
  useEffect(() => {
    if (!coverFile) {
      setPreviewUrl('')
      return undefined
    }

    const url = URL.createObjectURL(coverFile)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [coverFile])

  // Помилка всієї форми стоїть над кнопками, тому при появі прокручується в центр екрана:
  // користувач бачить її одразу після натискання кнопки збереження
  useEffect(() => {
    if (formError) {
      formErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [formError])

  const shownCover = previewUrl || (removeCover ? null : (initial?.coverUrl ?? null))

  // Підказка під полем часу: введені хвилини у годинах
  const playtimeText = /^\d+$/.test(playtime.trim()) ? formatPlaytime(Number(playtime.trim())) : ''

  // Помилка поля зникає, щойно користувач починає його виправляти
  function clearErrors(...names) {
    setErrors((current) => {
      const next = { ...current }
      names.forEach((name) => delete next[name])
      return next
    })
    setFormError('')
  }

  function handleFile(event) {
    const file = event.target.files?.[0]
    // Скидання значення дозволяє вибрати той самий файл ще раз
    event.target.value = ''
    if (!file) return

    if (!COVER_TYPES.includes(file.type)) {
      setCoverError('Only JPG and PNG images are allowed')
      return
    }
    if (file.size > COVER_MAX_BYTES) {
      setCoverError('Image must be at most 5 MB')
      return
    }

    setCoverError('')
    setCoverFile(file)
    setRemoveCover(false)
    clearErrors('coverUrl')
  }

  function handleRemoveCover() {
    setCoverFile(null)
    setRemoveCover(true)
    setCoverError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    const problems = validate({
      title,
      releaseDate,
      developer,
      publisher,
      playtime,
      description,
      genres,
      platforms,
    })
    setErrors(problems)
    setFormError('')
    if (Object.keys(problems).length > 0) return

    const data = {
      title: title.trim(),
      description,
      releaseDate: releaseDate || null,
      developer,
      publisher,
      playtime: playtime.trim() ? Number(playtime.trim()) : null,
      genres,
      platforms,
    }
    // Відсутнє поле coverUrl залишає поточну обкладинку, null прибирає її.
    // Якщо вибрано новий файл, він замінює поточну обкладинку сам
    if (!coverFile && removeCover) data.coverUrl = null

    const form = new FormData()
    form.append('data', JSON.stringify(data))
    if (coverFile) form.append('cover', coverFile)

    setSubmitting(true)
    try {
      await onSubmit(form)
    } catch (error) {
      const fields = getFieldErrors(error)
      if (fields) setErrors(fields)
      else setFormError(getErrorText(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="auth-form game-form" onSubmit={handleSubmit} noValidate>
      <AuthField
        id="game-title"
        label="Title"
        value={title}
        onChange={(value) => {
          setTitle(value)
          clearErrors('title')
        }}
        maxLength={TITLE_MAX_LENGTH}
        error={errors.title}
      />

      <div className="game-form-row">
        <AuthField
          id="game-release-date"
          label="Release date"
          type="date"
          value={releaseDate}
          onChange={(value) => {
            setReleaseDate(value)
            clearErrors('releaseDate')
          }}
          min={`${YEAR_MIN}-01-01`}
          max={`${YEAR_MAX}-12-31`}
          hint="Optional"
          error={errors.releaseDate}
        />

        <AuthField
          id="game-playtime"
          label="Average playtime, minutes"
          value={playtime}
          onChange={(value) => {
            setPlaytime(value)
            clearErrors('playtime')
          }}
          inputMode="numeric"
          maxLength={6}
          hint={playtimeText ? `Whole minutes, ${playtimeText}` : 'Optional, whole minutes'}
          error={errors.playtime}
        />
      </div>

      <div className="game-form-row">
        <AuthField
          id="game-developer"
          label="Developer"
          value={developer}
          onChange={(value) => {
            setDeveloper(value)
            clearErrors('developer')
          }}
          maxLength={COMPANY_MAX_LENGTH}
          hint="Optional, several names separated by commas"
          error={errors.developer}
        />

        <AuthField
          id="game-publisher"
          label="Publisher"
          value={publisher}
          onChange={(value) => {
            setPublisher(value)
            clearErrors('publisher')
          }}
          maxLength={COMPANY_MAX_LENGTH}
          hint="Optional, several names separated by commas"
          error={errors.publisher}
        />
      </div>

      <div className="auth-field">
        <label className="auth-label" htmlFor="game-description">
          Description
        </label>
        <textarea
          id="game-description"
          className={
            errors.description
              ? 'input game-form-textarea game-form-textarea-invalid'
              : 'input game-form-textarea'
          }
          value={description}
          rows={8}
          maxLength={DESCRIPTION_MAX_LENGTH}
          aria-invalid={errors.description ? 'true' : undefined}
          onChange={(event) => {
            setDescription(event.target.value)
            clearErrors('description')
          }}
        />
        {errors.description ? (
          <p className="auth-error" role="alert">
            {errors.description}
          </p>
        ) : (
          <p className="auth-hint">Optional</p>
        )}
      </div>

      <NameListEditor
        id="game-genres"
        label="Genres"
        noun="genre"
        options={genreOptions}
        selected={genres}
        maxCount={MAX_GENRES}
        error={errors.genres}
        onChange={(next) => {
          setGenres(next)
          clearErrors('genres')
        }}
      />

      <NameListEditor
        id="game-platforms"
        label="Platforms"
        noun="platform"
        options={platformOptions}
        selected={platforms}
        maxCount={MAX_PLATFORMS}
        error={errors.platforms}
        onChange={(next) => {
          setPlatforms(next)
          clearErrors('platforms')
        }}
      />

      <div className="auth-field">
        <span className="auth-label">Cover</span>
        <div className="game-form-cover">
          <div className="game-form-cover-preview">
            {shownCover ? (
              <SafeImage
                className="game-form-cover-image"
                src={shownCover}
                alt="Cover preview"
                fallback={<span className="game-form-cover-empty">Image is unavailable</span>}
              />
            ) : (
              <span className="game-form-cover-empty">No cover</span>
            )}
          </div>

          <div className="game-form-cover-body">
            <div className="game-form-actions">
              <button
                type="button"
                className="button"
                disabled={submitting}
                onClick={() => fileInputRef.current?.click()}
              >
                {shownCover ? 'Replace image' : 'Choose image'}
              </button>
              {shownCover && (
                <button
                  type="button"
                  className="button"
                  disabled={submitting}
                  onClick={handleRemoveCover}
                >
                  Remove cover
                </button>
              )}
            </div>

            {coverError || errors.coverUrl ? (
              <p className="auth-error" role="alert">
                {coverError || errors.coverUrl}
              </p>
            ) : (
              <p className="auth-hint">Optional. JPG or PNG, up to 5 MB.</p>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png"
            hidden
            onChange={handleFile}
          />
        </div>
      </div>

      {formError && (
        <p className="auth-form-error game-form-alert" role="alert" ref={formErrorRef}>
          {formError}
        </p>
      )}

      <div className="game-form-actions">
        <button
          type="submit"
          className="button button-primary"
          disabled={submitting}
          aria-busy={submitting}
        >
          {submitting ? 'Saving...' : submitLabel}
        </button>
        <button type="button" className="button" disabled={submitting} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}