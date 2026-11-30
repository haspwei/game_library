import { ChevronLeft, ChevronRight } from 'lucide-react'
import './Pagination.css'

// Номери сторінок для показу: перша, остання і по одній сусідній від поточної.
// null означає пропуск, який малюється як три крапки
function buildPages(page, pages) {
  const numbers = new Set([1, pages, page - 1, page, page + 1])
  const sorted = [...numbers].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)

  const result = []
  sorted.forEach((n, index) => {
    if (index > 0 && n - sorted[index - 1] > 1) result.push(null)
    result.push(n)
  })
  return result
}

// Перемикач сторінок. onChange отримує номер сторінки, яку треба показати
export default function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null

  const items = buildPages(page, pages)

  return (
    <nav className="pagination" aria-label="Pagination">
      <button
        type="button"
        className="pagination-button"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        aria-label="Previous page"
      >
        <ChevronLeft className="pagination-icon" />
      </button>

      {items.map((item, index) =>
        item === null ? (
          <span className="pagination-gap" key={`gap-${index}`}>
            ...
          </span>
        ) : (
          <button
            type="button"
            key={item}
            className={item === page ? 'pagination-button pagination-current' : 'pagination-button'}
            onClick={() => onChange(item)}
            aria-current={item === page ? 'page' : undefined}
          >
            {item}
          </button>
        )
      )}

      <button
        type="button"
        className="pagination-button"
        onClick={() => onChange(page + 1)}
        disabled={page >= pages}
        aria-label="Next page"
      >
        <ChevronRight className="pagination-icon" />
      </button>
    </nav>
  )
}