import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import GameCard, { GameCardSkeleton } from '../components/GameCard.jsx'
import FilterPanel from '../components/FilterPanel.jsx'
import Pagination from '../components/Pagination.jsx'
import { getFilters, getGames } from '../api/gamesApi.js'
import './CatalogPage.css'

// 60 ділиться на 2, 3, 4, 5 і 6, тому останній ряд сітки заповнений
// за будь-якої кількості колонок. Не більше за MAX_LIMIT на сервері
const PAGE_SIZE = 60
const SEARCH_DELAY_MS = 400
const SEARCH_MAX_LENGTH = 100
const SKELETON_COUNT = 20
const DEFAULT_SORT = 'popularity_desc'

// Параметри адреси, які передаються на сервер. Інші ігноруються
const QUERY_KEYS = ['q', 'genre', 'platform', 'yearFrom', 'yearTo', 'minRating', 'sort', 'page']

const SORT_OPTIONS = [
  { value: 'popularity_desc', label: 'Most popular' },
  { value: 'rating_desc', label: 'Rating: high to low' },
  { value: 'rating_asc', label: 'Rating: low to high' },
  { value: 'release_desc', label: 'Newest first' },
  { value: 'release_asc', label: 'Oldest first' },
  { value: 'title_asc', label: 'Title: A to Z' },
  { value: 'title_desc', label: 'Title: Z to A' },
]

// Список з рядка через кому: "RPG,Action" дає ["RPG", "Action"]
function splitList(value) {
  return value ? value.split(',').filter(Boolean) : []
}

export default function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams()

  const [result, setResult] = useState(null)
  // loading, ready або error
  const [status, setStatus] = useState('loading')
  // Збільшується при натисканні "Try again" і перезапускає завантаження
  const [attempt, setAttempt] = useState(0)

  const [filters, setFilters] = useState(null)
  const [filtersStatus, setFiltersStatus] = useState('loading')
  const [filtersOpen, setFiltersOpen] = useState(false)

  // Поточні значення беремо з адреси, тому вона єдине джерело правди
  const q = searchParams.get('q') ?? ''
  const sort = searchParams.get('sort') ?? DEFAULT_SORT
  const selected = {
    genres: splitList(searchParams.get('genre')),
    platforms: splitList(searchParams.get('platform')),
    yearFrom: searchParams.get('yearFrom') ?? '',
    yearTo: searchParams.get('yearTo') ?? '',
    minRating: searchParams.get('minRating') ?? '',
  }

  // Змінює параметри адреси. Порожнє значення прибирає параметр.
  // Якщо серед змін немає page, сторінка скидається на першу
  const updateParams = useCallback(
    (changes, replace = false) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          for (const [key, value] of Object.entries(changes)) {
            if (value === undefined || value === null || value === '') next.delete(key)
            else next.set(key, String(value))
          }
          if (!('page' in changes)) next.delete('page')
          return next
        },
        { replace }
      )
    },
    [setSearchParams]
  )

  // Текст у полі пошуку живе окремо і потрапляє в адресу із затримкою,
  // щоб не робити запит на кожну літеру
  const [searchText, setSearchText] = useState(q)

  useEffect(() => {
    setSearchText(q)
  }, [q])

  useEffect(() => {
    const trimmed = searchText.trim()
    if (trimmed === q) return undefined

    const timer = setTimeout(() => updateParams({ q: trimmed }, true), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [searchText, q, updateParams])

  // Дані для панелі фільтрів вантажимо один раз
  useEffect(() => {
    const controller = new AbortController()

    getFilters(controller.signal)
      .then((data) => {
        setFilters(data)
        setFiltersStatus('ready')
      })
      .catch((error) => {
        if (error.name === 'AbortError') return
        setFiltersStatus('error')
      })

    return () => controller.abort()
  }, [])

  // Список ігор вантажиться щоразу, коли змінилась адреса
  const queryString = searchParams.toString()

  useEffect(() => {
    const controller = new AbortController()
    const source = new URLSearchParams(queryString)
    const params = { limit: PAGE_SIZE }
    for (const key of QUERY_KEYS) {
      if (source.has(key)) params[key] = source.get(key)
    }

    setStatus('loading')

    getGames(params, controller.signal)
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
  }, [queryString, attempt])

  // Відкрита панель фільтрів блокує прокрутку сторінки, Escape її закриває
  useEffect(() => {
    if (!filtersOpen) return undefined

    function handleKey(event) {
      if (event.key === 'Escape') setFiltersOpen(false)
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKey)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', handleKey)
    }
  }, [filtersOpen])

  // Обрані фільтри у вигляді міток, кожну можна прибрати окремо
  const chips = [
    ...selected.genres.map((name) => ({
      key: `genre-${name}`,
      label: name,
      remove: () => updateParams({ genre: selected.genres.filter((n) => n !== name).join(',') }),
    })),
    ...selected.platforms.map((name) => ({
      key: `platform-${name}`,
      label: name,
      remove: () =>
        updateParams({ platform: selected.platforms.filter((n) => n !== name).join(',') }),
    })),
  ]
  if (selected.yearFrom) {
    chips.push({
      key: 'yearFrom',
      label: `From ${selected.yearFrom}`,
      remove: () => updateParams({ yearFrom: '' }),
    })
  }
  if (selected.yearTo) {
    chips.push({
      key: 'yearTo',
      label: `To ${selected.yearTo}`,
      remove: () => updateParams({ yearTo: '' }),
    })
  }
  if (selected.minRating) {
    chips.push({
      key: 'minRating',
      label: `Rating ${selected.minRating}+`,
      remove: () => updateParams({ minRating: '' }),
    })
  }

  function resetFilters() {
    updateParams({ genre: '', platform: '', yearFrom: '', yearTo: '', minRating: '' })
  }

  function resetAll() {
    setSearchParams({})
  }

  function changePage(next) {
    updateParams({ page: next > 1 ? next : '' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function renderResults() {
    if (status === 'loading') {
      return (
        <div className="catalog-grid">
          {Array.from({ length: SKELETON_COUNT }, (_, index) => (
            <GameCardSkeleton key={index} />
          ))}
        </div>
      )
    }

    if (status === 'error') {
      return (
        <div className="catalog-message">
          <p>Could not load games. Check your connection and try again.</p>
          <button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
        </div>
      )
    }

    if (!result || result.items.length === 0) {
      return (
        <div className="catalog-message">
          <p>No games match your search. Try changing or clearing the filters.</p>
          <button type="button" className="button" onClick={resetAll}>
            Reset search and filters
          </button>
        </div>
      )
    }

    return (
      <>
        <div className="catalog-grid">
          {result.items.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>
        <Pagination page={result.page} pages={result.pages} onChange={changePage} />
      </>
    )
  }

  return (
    <div className="catalog">
      <div className="container">
        <h1 className="catalog-title">Catalog</h1>
        <p className="catalog-subtitle">
          {status === 'ready' && result
            ? `${result.total.toLocaleString('en-US')} games`
            : 'Browse every game in the library'}
        </p>

        <div className="catalog-toolbar">
          <div className="catalog-search">
            <Search className="catalog-search-icon" aria-hidden="true" />
            <input
              className="input"
              type="search"
              value={searchText}
              maxLength={SEARCH_MAX_LENGTH}
              placeholder="Search games"
              aria-label="Search games"
              onChange={(event) => setSearchText(event.target.value)}
            />
            {searchText && (
              <button
                type="button"
                className="catalog-search-clear"
                aria-label="Clear search"
                onClick={() => {
                  setSearchText('')
                  updateParams({ q: '' }, true)
                }}
              >
                <X className="catalog-icon" />
              </button>
            )}
          </div>

          <select
            className="input catalog-sort"
            value={sort}
            aria-label="Sort games"
            onChange={(event) =>
              updateParams({ sort: event.target.value === DEFAULT_SORT ? '' : event.target.value })
            }
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="button catalog-filters-toggle"
            onClick={() => setFiltersOpen(true)}
          >
            <SlidersHorizontal className="catalog-icon" />
            Filters
            {chips.length > 0 && <span className="catalog-badge">{chips.length}</span>}
          </button>
        </div>

        <div className="catalog-layout">
          <FilterPanel
            filters={filters}
            filtersStatus={filtersStatus}
            selected={selected}
            activeCount={chips.length}
            open={filtersOpen}
            onChange={updateParams}
            onReset={resetFilters}
            onClose={() => setFiltersOpen(false)}
          />

          <section className="catalog-results" aria-live="polite">
            {chips.length > 0 && (
              <div className="active-chips">
                {chips.map((chip) => (
                  <button type="button" className="active-chip" key={chip.key} onClick={chip.remove}>
                    <span className="active-chip-label">{chip.label}</span>
                    <X className="catalog-icon" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
            {renderResults()}
          </section>
        </div>
      </div>
    </div>
  )
}