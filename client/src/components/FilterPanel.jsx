import { useEffect, useState } from 'react'
import { Search, X } from 'lucide-react'
import './FilterPanel.css'

// Скільки варіантів показувати у списку, поки його не розгорнули.
// Списки довші за це число отримують поле пошуку
const VISIBLE_BY_DEFAULT = 8

// Межі років збігаються з тими, що приймає сервер
const FALLBACK_YEAR_MIN = 1950
const FALLBACK_YEAR_MAX = 2100

const RATING_OPTIONS = [
  { value: '', label: 'Any rating' },
  { value: '6', label: '6.0 and higher' },
  { value: '7', label: '7.0 and higher' },
  { value: '8', label: '8.0 and higher' },
  { value: '9', label: '9.0 and higher' },
]

// Список прапорців з кількістю ігор. Довгий список спочатку скорочений
// і має поле пошуку. Під час пошуку показуються всі збіги, а вибрані варіанти,
// які не збігаються із запитом, лишаються зверху, щоб їх не можна було загубити
function CheckList({ title, searchPlaceholder, items, selected, onToggle }) {
  const [expanded, setExpanded] = useState(false)
  const [query, setQuery] = useState('')

  if (items.length === 0) return null

  const needle = query.trim().toLowerCase()
  const searching = needle !== ''
  const searchable = items.length > VISIBLE_BY_DEFAULT

  let visible
  if (searching) {
    const matches = items.filter((item) => item.name.toLowerCase().includes(needle))
    const pinned = items.filter((item) => selected.includes(item.name) && !matches.includes(item))
    visible = [...pinned, ...matches]
  } else {
    visible = expanded ? items : items.slice(0, VISIBLE_BY_DEFAULT)
  }

  const scrollable = expanded || searching

  return (
    <fieldset className="filter-group">
      <legend className="filter-title">{title}</legend>

      {searchable && (
        <div className="filter-search">
          <Search className="filter-search-icon" aria-hidden="true" />
          <input
            className="input"
            type="search"
            value={query}
            maxLength={50}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button
              type="button"
              className="filter-search-clear"
              aria-label="Clear search"
              onClick={() => setQuery('')}
            >
              <X className="filter-search-clear-icon" />
            </button>
          )}
        </div>
      )}

      {visible.length === 0 ? (
        <p className="filter-empty">Nothing found</p>
      ) : (
        <div className={scrollable ? 'filter-list filter-list-scroll' : 'filter-list'}>
          {visible.map((item) => (
            <label className="filter-option" key={item.name}>
              <input
                type="checkbox"
                checked={selected.includes(item.name)}
                onChange={() => onToggle(item.name)}
              />
              <span className="filter-option-name">{item.name}</span>
              <span className="filter-option-count">{item.count}</span>
            </label>
          ))}
        </div>
      )}

      {searchable && !searching && (
        <button type="button" className="filter-more" onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Show less' : `Show all ${items.length}`}
        </button>
      )}
    </fieldset>
  )
}

// Поле року. Значення застосовується, коли користувач завершив ввід
// (втрата фокусу або Enter), а не після кожної цифри
function YearField({ label, value, placeholder, min, max, onCommit }) {
  const [draft, setDraft] = useState(value)

  useEffect(() => {
    setDraft(value)
  }, [value])

  function commit() {
    if (draft === value) return

    const number = Number.parseInt(draft, 10)
    if (Number.isNaN(number)) {
      setDraft('')
      onCommit('')
      return
    }

    const clamped = String(Math.min(Math.max(number, min), max))
    setDraft(clamped)
    onCommit(clamped)
  }

  return (
    <label className="year-field">
      <span className="year-label">{label}</span>
      <input
        className="input"
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft}
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
        }}
      />
    </label>
  )
}

// Панель фільтрів. На великих екранах стоїть збоку, на телефоні виїжджає знизу.
// onChange отримує об'єкт зі змінами в тому ж форматі, що й параметри адреси:
// genre і platform передаються одним рядком через кому.
// Вміст лежить у внутрішньому блоці, який прокручується окремо від рамки панелі
export default function FilterPanel({
  filters,
  filtersStatus,
  selected,
  activeCount,
  open,
  onChange,
  onReset,
  onClose,
}) {
  // paramKey це назва параметра адреси, listKey це ключ у selected
  function toggle(paramKey, listKey, name) {
    const current = selected[listKey]
    const next = current.includes(name) ? current.filter((n) => n !== name) : [...current, name]
    onChange({ [paramKey]: next.join(',') })
  }

  const yearMin = filters?.yearMin ?? FALLBACK_YEAR_MIN
  const yearMax = filters?.yearMax ?? FALLBACK_YEAR_MAX

  return (
    <>
      <div
        className={open ? 'filters-backdrop filters-backdrop-open' : 'filters-backdrop'}
        onClick={onClose}
        aria-hidden="true"
      ></div>

      <aside className={open ? 'filters filters-open' : 'filters'} aria-label="Filters">
        <div className="filters-scroll">
          <div className="filters-head">
            <h2 className="filters-heading">Filters</h2>
            {activeCount > 0 && (
              <button type="button" className="filters-reset" onClick={onReset}>
                Clear all
              </button>
            )}
            <button
              type="button"
              className="filters-close"
              onClick={onClose}
              aria-label="Close filters"
            >
              <X className="filters-close-icon" />
            </button>
          </div>

          <div className="filter-group">
            <label className="filter-title" htmlFor="filter-rating">
              Rating
            </label>
            <select
              id="filter-rating"
              className="input"
              value={selected.minRating}
              onChange={(event) => onChange({ minRating: event.target.value })}
            >
              {RATING_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <span className="filter-title">Release year</span>
            <div className="year-row">
              <YearField
                label="From"
                value={selected.yearFrom}
                placeholder={String(filters?.yearMin ?? '')}
                min={yearMin}
                max={yearMax}
                onCommit={(value) => onChange({ yearFrom: value })}
              />
              <YearField
                label="To"
                value={selected.yearTo}
                placeholder={String(filters?.yearMax ?? '')}
                min={yearMin}
                max={yearMax}
                onCommit={(value) => onChange({ yearTo: value })}
              />
            </div>
          </div>

          {filtersStatus === 'loading' && <p className="filters-note">Loading filters</p>}
          {filtersStatus === 'error' && (
            <p className="filters-note">Genres and platforms are unavailable right now.</p>
          )}

          {filters && (
            <>
              <CheckList
                title="Genre"
                searchPlaceholder="Search genres"
                items={filters.genres}
                selected={selected.genres}
                onToggle={(name) => toggle('genre', 'genres', name)}
              />
              <CheckList
                title="Platform"
                searchPlaceholder="Search platforms"
                items={filters.platforms}
                selected={selected.platforms}
                onToggle={(name) => toggle('platform', 'platforms', name)}
              />
            </>
          )}

          <button type="button" className="button button-primary filters-apply" onClick={onClose}>
            Show results
          </button>
        </div>
      </aside>
    </>
  )
}