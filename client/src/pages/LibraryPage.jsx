import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import LibraryTable from '../components/LibraryTable.jsx'
import Pagination from '../components/Pagination.jsx'
import TagManager from '../components/TagManager.jsx'
import { useLibrary } from '../context/LibraryContext.jsx'
import { useNotice } from '../context/NoticeContext.jsx'
import {
  deleteTag,
  getLibrary,
  removeFromLibrary,
  renameTag,
  updateLibraryEntry,
} from '../api/libraryApi.js'
import { STATUS_OPTIONS } from '../utils/library.js'
import { getErrorText } from '../utils/authForm.js'
import './LibraryPage.css'

const PAGE_SIZE = 20
const SEARCH_MAX_LENGTH = 100
const DEFAULT_SORT = 'added_desc'

const SORT_OPTIONS = [
  { value: 'added_desc', label: 'Recently added' },
  { value: 'added_asc', label: 'Oldest added' },
  { value: 'release_desc', label: 'Newest release' },
  { value: 'release_asc', label: 'Oldest release' },
  { value: 'rating_desc', label: 'Rating: high to low' },
  { value: 'my_rating_desc', label: 'My rating: high to low' },
  { value: 'my_rating_asc', label: 'My rating: low to high' },
  { value: 'title_asc', label: 'Title: A to Z' },
  { value: 'title_desc', label: 'Title: Z to A' },
]

const byName = (a, b) => a.name.localeCompare(b.name)

// Дата ISO у мілісекундах. Для відсутньої або некоректної дати повертає null
function toTime(value) {
  if (!value) return null
  const time = Date.parse(value)
  return Number.isNaN(time) ? null : time
}

// Порівняння чисел, де відсутнє значення завжди йде в кінець списку.
// direction дорівнює 1 за зростанням і -1 за спаданням
function compareNumbers(a, b, direction) {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  return direction * (a - b)
}

const ratingOf = (item) => (typeof item.game.rating === 'number' ? item.game.rating : null)
const myRatingOf = (item) => (typeof item.myRating === 'number' ? item.myRating : null)

const COMPARATORS = {
  added_desc: (a, b) => compareNumbers(toTime(a.addedAt), toTime(b.addedAt), -1),
  added_asc: (a, b) => compareNumbers(toTime(a.addedAt), toTime(b.addedAt), 1),
  release_desc: (a, b) =>
    compareNumbers(toTime(a.game.releaseDate), toTime(b.game.releaseDate), -1),
  release_asc: (a, b) => compareNumbers(toTime(a.game.releaseDate), toTime(b.game.releaseDate), 1),
  rating_desc: (a, b) => compareNumbers(ratingOf(a), ratingOf(b), -1),
  my_rating_desc: (a, b) => compareNumbers(myRatingOf(a), myRatingOf(b), -1),
  my_rating_asc: (a, b) => compareNumbers(myRatingOf(a), myRatingOf(b), 1),
  title_asc: (a, b) => a.game.title.localeCompare(b.game.title),
  title_desc: (a, b) => b.game.title.localeCompare(a.game.title),
}

export default function LibraryPage() {
  const notify = useNotice()
  const { markRemoved } = useLibrary()

  const [items, setItems] = useState([])
  // loading, ready або error
  const [loadState, setLoadState] = useState('loading')
  // Збільшується при натисканні "Try again" і перезапускає завантаження
  const [attempt, setAttempt] = useState(0)
  // Ігри, для яких зараз виконується запит
  const [busyIds, setBusyIds] = useState(() => new Set())

  const [search, setSearch] = useState('')
  const [sort, setSort] = useState(DEFAULT_SORT)
  const [statusFilter, setStatusFilter] = useState('')
  const [selectedTags, setSelectedTags] = useState([])
  const [tagsOpen, setTagsOpen] = useState(false)
  const [page, setPage] = useState(1)

  useEffect(() => {
    const controller = new AbortController()
    setLoadState('loading')

    getLibrary(controller.signal)
      .then((data) => {
        setItems(data.items)
        setLoadState('ready')
      })
      .catch((error) => {
        // Скасований запит не є помилкою
        if (error.name === 'AbortError') return
        setLoadState('error')
      })

    return () => controller.abort()
  }, [attempt])

  // Теги користувача з кількістю ігор. Беруться із записів, тому завжди актуальні
  const tagStats = useMemo(() => {
    const stats = new Map()
    for (const item of items) {
      for (const tag of item.tags) {
        const current = stats.get(tag.id) ?? { id: tag.id, name: tag.name, count: 0 }
        current.count += 1
        stats.set(tag.id, current)
      }
    }
    return [...stats.values()].sort(byName)
  }, [items])

  // Вибрані теги, які ще існують: видалений або перейменований тег з фільтра зникає
  const activeTags = useMemo(
    () => selectedTags.filter((name) => tagStats.some((tag) => tag.name === name)),
    [selectedTags, tagStats]
  )

  const statusCounts = useMemo(() => {
    const counts = {}
    for (const item of items) counts[item.status] = (counts[item.status] ?? 0) + 1
    return counts
  }, [items])

  const needle = search.trim().toLowerCase()

  // Усі вибрані теги мають бути в грі. Після відбору список сортується
  const visible = useMemo(
    () =>
      items
        .filter(
          (item) =>
            (!statusFilter || item.status === statusFilter) &&
            activeTags.every((name) => item.tags.some((tag) => tag.name === name)) &&
            (!needle || item.game.title.toLowerCase().includes(needle))
        )
        .sort(COMPARATORS[sort] ?? COMPARATORS[DEFAULT_SORT]),
    [items, statusFilter, activeTags, needle, sort]
  )

  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE))
  const currentPage = Math.min(page, pages)
  const pageItems = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const hasFilters = Boolean(statusFilter || activeTags.length > 0 || needle)

  function resetFilters() {
    setSearch('')
    setStatusFilter('')
    setSelectedTags([])
    setPage(1)
  }

  function chooseStatus(value) {
    setStatusFilter(value)
    setPage(1)
  }

  function toggleTag(name) {
    setSelectedTags(
      activeTags.includes(name) ? activeTags.filter((n) => n !== name) : [...activeTags, name]
    )
    setPage(1)
  }

  function changePage(next) {
    setPage(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function setBusy(gameId, busy) {
    setBusyIds((previous) => {
      const next = new Set(previous)
      if (busy) next.add(gameId)
      else next.delete(gameId)
      return next
    })
  }

  // Гри вже немає в бібліотеці (наприклад, видалена в іншій вкладці)
  function dropItem(gameId) {
    setItems((previous) => previous.filter((item) => item.game.id !== gameId))
    markRemoved(gameId)
  }

  // Зберігає зміни запису. Повертає true при успіху
  async function saveEntry(item, changes) {
    const gameId = item.game.id
    setBusy(gameId, true)

    try {
      const data = await updateLibraryEntry(gameId, {
        status: changes.status ?? item.status,
        tags: changes.tags ?? item.tags.map((tag) => tag.name),
      })
      setItems((previous) => previous.map((entry) => (entry.game.id === gameId ? data.entry : entry)))
      return true
    } catch (error) {
      if (error.status === 404) {
        dropItem(gameId)
        notify('This game is no longer in your library')
      } else {
        notify(getErrorText(error))
      }
      return false
    } finally {
      setBusy(gameId, false)
    }
  }

  async function removeEntry(item) {
    const gameId = item.game.id
    setBusy(gameId, true)

    try {
      await removeFromLibrary(gameId)
      dropItem(gameId)
      notify('Game removed from your library')
    } catch (error) {
      if (error.status === 404) dropItem(gameId)
      else notify(getErrorText(error))
    } finally {
      setBusy(gameId, false)
    }
  }

  // Повертає текст помилки або null
  async function renameTagEverywhere(tag, name) {
    try {
      const data = await renameTag(tag.id, name)

      setItems((previous) =>
        previous.map((item) => ({
          ...item,
          tags: item.tags
            .map((t) => (t.id === tag.id ? { ...t, name: data.tag.name } : t))
            .sort(byName),
        }))
      )
      setSelectedTags((previous) => previous.map((n) => (n === tag.name ? data.tag.name : n)))
      return null
    } catch (error) {
      if (error.status === 404) {
        setAttempt((value) => value + 1)
        return 'This tag no longer exists'
      }
      return getErrorText(error)
    }
  }

  async function deleteTagEverywhere(tag) {
    try {
      await deleteTag(tag.id)
    } catch (error) {
      // Тег уже видалено в іншій вкладці: у списку він теж має зникнути
      if (error.status !== 404) {
        notify(getErrorText(error))
        return
      }
    }

    setItems((previous) =>
      previous.map((item) => ({ ...item, tags: item.tags.filter((t) => t.id !== tag.id) }))
    )
  }

  function renderContent() {
    if (loadState === 'loading') {
      return (
        <div className="library-message" aria-busy="true">
          <p>Loading your library</p>
        </div>
      )
    }

    if (loadState === 'error') {
      return (
        <div className="library-message">
          <p>Could not load your library. Check your connection and try again.</p>
          <button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
        </div>
      )
    }

    if (items.length === 0) {
      return (
        <div className="library-message">
          <p>Your library is empty. Add games from the catalog to start your collection.</p>
          <Link to="/catalog" className="button button-primary">
            Browse catalog
          </Link>
        </div>
      )
    }

    return (
      <>
        <section className="library-controls" aria-label="Library filters">
          <div className="library-toolbar">
            <div className="library-search">
              <Search className="library-search-icon" aria-hidden="true" />
              <input
                className="input"
                type="search"
                value={search}
                maxLength={SEARCH_MAX_LENGTH}
                placeholder="Search in library"
                aria-label="Search in library"
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(1)
                }}
              />
            </div>

            <select
              className="input library-sort"
              value={sort}
              aria-label="Sort library"
              onChange={(event) => {
                setSort(event.target.value)
                setPage(1)
              }}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="library-row-filter">
            <span className="library-filters-label">Status</span>
            <div className="status-tabs" role="group" aria-label="Filter by status">
              <button
                type="button"
                className={statusFilter === '' ? 'status-tab status-tab-active' : 'status-tab'}
                aria-pressed={statusFilter === ''}
                onClick={() => chooseStatus('')}
              >
                All ({items.length})
              </button>
              {STATUS_OPTIONS.map((option) => (
                <button
                  type="button"
                  key={option.value}
                  data-status={option.value}
                  className={
                    statusFilter === option.value ? 'status-tab status-tab-active' : 'status-tab'
                  }
                  aria-pressed={statusFilter === option.value}
                  onClick={() => chooseStatus(option.value)}
                >
                  {option.label} ({statusCounts[option.value] ?? 0})
                </button>
              ))}
            </div>
          </div>

          {tagStats.length > 0 && (
            <div className="library-row-filter">
              <span className="library-filters-label">Tags</span>
              <div className="tag-filters" role="group" aria-label="Filter by tag">
                {tagStats.map((tag) => (
                  <button
                    type="button"
                    key={tag.id}
                    className={
                      activeTags.includes(tag.name)
                        ? 'tag-filter tag-filter-active'
                        : 'tag-filter'
                    }
                    aria-pressed={activeTags.includes(tag.name)}
                    onClick={() => toggleTag(tag.name)}
                  >
                    {tag.name} ({tag.count})
                  </button>
                ))}
                <button
                  type="button"
                  className="library-link"
                  aria-expanded={tagsOpen}
                  onClick={() => setTagsOpen(!tagsOpen)}
                >
                  {tagsOpen ? 'Hide tag manager' : 'Manage tags'}
                </button>
              </div>
            </div>
          )}

          {hasFilters && (
            <button type="button" className="library-link library-clear" onClick={resetFilters}>
              Clear filters
            </button>
          )}
        </section>

        {tagsOpen && tagStats.length > 0 && (
          <TagManager tags={tagStats} onRename={renameTagEverywhere} onDelete={deleteTagEverywhere} />
        )}

        {visible.length === 0 ? (
          <div className="library-message">
            <p>No games match your filters.</p>
            {hasFilters && (
              <button type="button" className="button" onClick={resetFilters}>
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <>
            <LibraryTable
              items={pageItems}
              tagNames={tagStats.map((tag) => tag.name)}
              busyIds={busyIds}
              onStatusChange={(item, status) => saveEntry(item, { status })}
              onTagsSave={(item, tags) => saveEntry(item, { tags })}
              onRemove={removeEntry}
            />
            <Pagination page={currentPage} pages={pages} onChange={changePage} />
          </>
        )}
      </>
    )
  }

  let subtitle = 'Your personal collection'
  if (loadState === 'ready') {
    const noun = items.length === 1 ? 'game' : 'games'
    subtitle = hasFilters
      ? `${visible.length} of ${items.length} ${noun}`
      : `${items.length} ${noun}`
  }

  return (
    <div className="library">
      <div className="container">
        <h1 className="library-title">My library</h1>
        <p className="library-subtitle">{subtitle}</p>
        {renderContent()}
      </div>
    </div>
  )
}