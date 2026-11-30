import { useEffect, useRef, useState } from 'react'

// Секція з'являється плавно, коли потрапляє у видиму область екрана
export default function Reveal({ children, className = '', ...props }) {
  const ref = useRef(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    // Старі браузери без IntersectionObserver просто показують секцію
    if (!('IntersectionObserver' in window)) {
      setVisible(true)
      return undefined
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.05 }
    )

    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])

  const classes = `reveal ${visible ? 'reveal-visible' : ''} ${className}`

  return (
    <section ref={ref} className={classes} {...props}>
      {children}
    </section>
  )
}