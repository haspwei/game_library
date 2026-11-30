import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import SafeImage from './SafeImage.jsx'
import './Screenshots.css'

const MAIN_SIZE = 't_1080p'
const THUMB_SIZE = 't_screenshot_med'

// Підставляє потрібний розмір в адресу зображення IGDB.
// Адреса іншого вигляду повертається без змін
function withSize(url, size) {
  return url.replace(/\/t_[a-z0-9_]+\//, `/${size}/`)
}

// Галерея скріншотів: велике зображення зі стрілками та стрічка мініатюр.
// Керується мишею, дотиком до мініатюр і стрілками клавіатури
export default function Screenshots({ urls, title }) {
  const [index, setIndex] = useState(0)
  const thumbsRef = useRef(null)

  const count = urls.length

  // Активна мініатюра прокручується до центру стрічки без прокрутки сторінки
  useEffect(() => {
    const strip = thumbsRef.current
    const thumb = strip?.children[index]
    if (!strip || !thumb) return

    strip.scrollTo({
      left: thumb.offsetLeft - (strip.clientWidth - thumb.clientWidth) / 2,
      behavior: 'smooth',
    })
  }, [index])

  if (count === 0) return null

  function go(next) {
    setIndex((next + count) % count)
  }

  function handleKey(event) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      go(index - 1)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      go(index + 1)
    }
  }

  return (
    <div className="shots" tabIndex={0} onKeyDown={handleKey} aria-label="Screenshots">
      <div className="shots-viewer">
        <SafeImage
          key={urls[index]}
          className="shots-image"
          src={withSize(urls[index], MAIN_SIZE)}
          alt={`${title}, screenshot ${index + 1} of ${count}`}
          fallback={<div className="shots-missing">Image is unavailable</div>}
        />

        {count > 1 && (
          <>
            <button
              type="button"
              className="shots-nav shots-nav-prev"
              onClick={() => go(index - 1)}
              aria-label="Previous screenshot"
            >
              <ChevronLeft className="shots-nav-icon" />
            </button>
            <button
              type="button"
              className="shots-nav shots-nav-next"
              onClick={() => go(index + 1)}
              aria-label="Next screenshot"
            >
              <ChevronRight className="shots-nav-icon" />
            </button>
            <span className="shots-counter">
              {index + 1} / {count}
            </span>
          </>
        )}
      </div>

      {count > 1 && (
        <div className="shots-thumbs" ref={thumbsRef}>
          {urls.map((url, position) => (
            <button
              type="button"
              key={url}
              className={position === index ? 'shots-thumb shots-thumb-active' : 'shots-thumb'}
              onClick={() => setIndex(position)}
              aria-label={`Show screenshot ${position + 1}`}
              aria-current={position === index ? 'true' : undefined}
            >
              <SafeImage
                className="shots-thumb-image"
                src={withSize(url, THUMB_SIZE)}
                loading="lazy"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}