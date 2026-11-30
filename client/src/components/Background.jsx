import { useEffect, useRef } from 'react'
import './Background.css'

// Одна зірка на стільки пікселів площі екрана
const PIXELS_PER_STAR = 4500
const SHOOTING_LIFETIME = 50
const SHOOTING_TRAIL = 130

// Наскільки далекі зірки зсуваються за курсором (px) і при прокручуванні
const POINTER_SHIFT = 40
const SCROLL_SHIFT = 0.45
// Частка шляху до курсора за кадр: менше значення дає плавніший рух
const POINTER_EASING = 0.05

const WHITE = { r: 255, g: 255, b: 255 }

// Відтінки зірок: більшість білі, решта з легким кольором
const STAR_TINTS = [
  WHITE,
  WHITE,
  { r: 205, g: 195, b: 255 },
  { r: 255, g: 205, b: 232 },
  { r: 195, g: 228, b: 255 },
]

// Створює масив зірок. depth від 0.1 до 1: чим більше, тим сильніше зірка зсувається
function createStars(width, height) {
  const count = Math.round((width * height) / PIXELS_PER_STAR)
  const stars = []

  for (let i = 0; i < count; i++) {
    const bright = Math.random() < 0.07
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      depth: Math.random() * 0.9 + 0.1,
      radius: bright ? Math.random() + 1.4 : Math.random() + 0.3,
      color: STAR_TINTS[Math.floor(Math.random() * STAR_TINTS.length)],
      phase: Math.random() * Math.PI * 2,
      speed: Math.random() * 1.2 + 0.4,
      bright,
    })
  }

  return stars
}

// Рядок кольору для canvas: відтінок і прозорість
function colorString(color, alpha) {
  return `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha})`
}

// Повертає значення в межах від 0 до max, щоб зірка, що вийшла за край, з'являлась з протилежного
function wrap(value, max) {
  return ((value % max) + max) % max
}

// Чотирипроменева іскра для яскравих зірок
function drawSparkle(ctx, x, y, size, fillStyle) {
  ctx.fillStyle = fillStyle
  ctx.beginPath()
  ctx.moveTo(x, y - size)
  ctx.quadraticCurveTo(x, y, x + size, y)
  ctx.quadraticCurveTo(x, y, x, y + size)
  ctx.quadraticCurveTo(x, y, x - size, y)
  ctx.quadraticCurveTo(x, y, x, y - size)
  ctx.fill()
}

export default function Background() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let stars = []
    let shooting = []
    let width = 0
    let height = 0
    let frameId = 0

    // Положення курсора від -0.5 до 0.5 і згладжений зсув, який наздоганяє його
    let pointerX = 0
    let pointerY = 0
    let offsetX = 0
    let offsetY = 0

    // Підганяє полотно під розмір екрана і чіткість дисплея
    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      width = document.documentElement.clientWidth
      height = window.innerHeight
      canvas.width = width * ratio
      canvas.height = height * ratio
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      stars = createStars(width, height)
    }

    // На телефонах рядок адреси змінює висоту під час прокручування.
    // Такі дрібні зміни ігноруємо, щоб зірки не перемальовувались
    function handleResize() {
      const sameWidth = document.documentElement.clientWidth === width
      const smallHeightChange = Math.abs(window.innerHeight - height) < 150
      if (sameWidth && smallHeightChange) return
      resize()
      if (reduceMotion) draw(0)
    }

    function handlePointerMove(event) {
      pointerX = event.clientX / width - 0.5
      pointerY = event.clientY / height - 0.5
    }

    // Коли курсор залишає сторінку, зірки повертаються на місце
    function handlePointerLeave() {
      pointerX = 0
      pointerY = 0
    }

    // Зірки, що падають: з'являються рідко, не більше двох одночасно
    function drawShootingStars() {
      if (shooting.length < 2 && Math.random() < 0.004) {
        shooting.push({
          x: Math.random() * width * 0.9 + width * 0.1,
          y: Math.random() * height * 0.5,
          age: 0,
          speed: 9 + Math.random() * 6,
        })
      }

      shooting = shooting.filter((item) => {
        item.age += 1
        item.x -= item.speed
        item.y += item.speed / 2

        const alpha = Math.max(0, 1 - item.age / SHOOTING_LIFETIME)
        const gradient = ctx.createLinearGradient(
          item.x,
          item.y,
          item.x + SHOOTING_TRAIL,
          item.y - SHOOTING_TRAIL / 2
        )
        gradient.addColorStop(0, colorString(WHITE, alpha))
        gradient.addColorStop(1, colorString(WHITE, 0))

        ctx.strokeStyle = gradient
        ctx.lineWidth = 2
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(item.x, item.y)
        ctx.lineTo(item.x + SHOOTING_TRAIL, item.y - SHOOTING_TRAIL / 2)
        ctx.stroke()

        return item.age < SHOOTING_LIFETIME
      })
    }

    function draw(time) {
      ctx.clearRect(0, 0, width, height)
      const seconds = time / 1000

      // При зменшених анімаціях фон нерухомий
      if (!reduceMotion) {
        offsetX += (pointerX - offsetX) * POINTER_EASING
        offsetY += (pointerY - offsetY) * POINTER_EASING
      }
      const scroll = reduceMotion ? 0 : window.scrollY

      for (const star of stars) {
        const x = wrap(star.x - offsetX * star.depth * POINTER_SHIFT, width)
        const y = wrap(
          star.y - scroll * star.depth * SCROLL_SHIFT - offsetY * star.depth * POINTER_SHIFT,
          height
        )

        // Яскравість плавно змінюється від 0.25 до 1
        const twinkle = 0.25 + 0.75 * Math.abs(Math.sin(seconds * star.speed + star.phase))

        if (star.bright) {
          ctx.shadowColor = colorString(star.color, 0.9)
          ctx.shadowBlur = 14
          ctx.fillStyle = colorString(star.color, twinkle)
          ctx.beginPath()
          ctx.arc(x, y, star.radius, 0, Math.PI * 2)
          ctx.fill()
          ctx.shadowBlur = 0
          drawSparkle(ctx, x, y, star.radius * 4 * twinkle + 2, colorString(star.color, twinkle * 0.6))
        } else {
          // Далекі зірки тьмяніші за ближні
          ctx.fillStyle = colorString(star.color, twinkle * (0.4 + star.depth * 0.6))
          ctx.beginPath()
          ctx.arc(x, y, star.radius, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      if (!reduceMotion) drawShootingStars()
    }

    function frame(time) {
      draw(time)
      frameId = requestAnimationFrame(frame)
    }

    resize()
    if (reduceMotion) {
      draw(0)
    } else {
      frameId = requestAnimationFrame(frame)
      window.addEventListener('pointermove', handlePointerMove, { passive: true })
      document.documentElement.addEventListener('pointerleave', handlePointerLeave)
    }
    window.addEventListener('resize', handleResize)

    return () => {
      cancelAnimationFrame(frameId)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('pointermove', handlePointerMove)
      document.documentElement.removeEventListener('pointerleave', handlePointerLeave)
    }
  }, [])

  return (
    <div className="background" aria-hidden="true">
      <div className="nebula nebula-violet"></div>
      <div className="nebula nebula-pink"></div>
      <div className="nebula nebula-blue"></div>
      <canvas ref={canvasRef} className="background-stars"></canvas>
    </div>
  )
}