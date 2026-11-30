import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import GameCard from './GameCard.jsx'
import './SimilarGames.css'

// Допуск у пікселях для порівняння позиції прокрутки з краєм стрічки
const EDGE_TOLERANCE = 3

// Ряд схожих ігор з прокруткою. На початку стрічки стрілка назад переносить
// в кінець, а в кінці стрілка вперед повертає на початок. Стрілки видно лише
// тоді, коли картки не вміщаються в один екран
export default function SimilarGames({ games }) {
  const trackRef = useRef(null)
  const [scrollable, setScrollable] = useState(false)

  useEffect(() => {
    const track = trackRef.current
    if (!track) return undefined

    function measure() {
      setScrollable(track.scrollWidth > track.clientWidth + EDGE_TOLERANCE)
    }

    measure()

    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(measure)
    observer.observe(track)
    return () => observer.disconnect()
  }, [games])

  if (games.length === 0) return null

  function scroll(direction) {
    const track = trackRef.current
    if (!track) return

    const maxLeft = track.scrollWidth - track.clientWidth

    if (direction > 0 && track.scrollLeft >= maxLeft - EDGE_TOLERANCE) {
      track.scrollTo({ left: 0, behavior: 'smooth' })
    } else if (direction < 0 && track.scrollLeft <= EDGE_TOLERANCE) {
      track.scrollTo({ left: maxLeft, behavior: 'smooth' })
    } else {
      track.scrollBy({ left: direction * track.clientWidth * 0.85, behavior: 'smooth' })
    }
  }

  return (
    <section className="similar">
      <div className="similar-head">
        <h2 className="similar-title">Similar games</h2>

        {scrollable && (
          <div className="similar-controls">
            <button
              type="button"
              className="similar-nav"
              onClick={() => scroll(-1)}
              aria-label="Previous games"
            >
              <ChevronLeft className="similar-nav-icon" />
            </button>
            <button
              type="button"
              className="similar-nav"
              onClick={() => scroll(1)}
              aria-label="Next games"
            >
              <ChevronRight className="similar-nav-icon" />
            </button>
          </div>
        )}
      </div>

      <div className="similar-track" ref={trackRef}>
        {games.map((game) => (
          <GameCard key={game.id} game={game} />
        ))}
      </div>
    </section>
  )
}