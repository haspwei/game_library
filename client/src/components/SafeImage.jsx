import { useState } from 'react'
import { API_URL } from '../api/http.js'

// Файли, завантажені на наш сервер, мають відносні адреси
const UPLOADS_PREFIX = '/uploads/'

// Картинка, яка не ламає верстку. Якщо файлу немає або він не завантажився,
// замість неї показується fallback (за замовчуванням нічого).
// Відносні адреси завантажених файлів (/uploads/...) вказують на сервер API,
// тому до них додається його адреса.
// Запам'ятовується саме адреса, що не завантажилась, тому при зміні src
// компонент пробує завантажити нову картинку
export default function SafeImage({ src, alt = '', fallback = null, ...props }) {
  const [failedSrc, setFailedSrc] = useState(null)

  if (!src || failedSrc === src) return fallback

  const resolved = src.startsWith(UPLOADS_PREFIX) ? `${API_URL}${src}` : src

  return <img src={resolved} alt={alt} onError={() => setFailedSrc(src)} {...props} />
}