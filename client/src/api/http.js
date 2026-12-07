// Адреса сервера з client/.env
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'

// Ключ, під яким токен входу лежить у сховищі браузера
const TOKEN_KEY = 'gameLibraryToken'

// Токен входу це JWT з трьох частин у base64url, розділених крапками.
// Значення іншого вигляду у сховище не потрапляє
const TOKEN_PATTERN = /^[\w-]+\.[\w-]+\.[\w-]+$/

// Усі запити йдуть лише на API нашого сервера
const API_PATH_PREFIX = '/api/'

// Подія, яку отримує AuthContext, коли сервер відхилив токен користувача
export const UNAUTHORIZED_EVENT = 'auth:unauthorized'

// Сховище може бути недоступним (приватний режим, заборона в налаштуваннях),
// тому всі звернення до нього захищені. Без сховища вхід діє до перезавантаження
export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setStoredToken(token) {
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) return

  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch {
    // Нічого зберігати
  }
}

export function clearStoredToken() {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Нічого видаляти
  }
}

// Помилка відповіді сервера. status містить код відповіді, data тіло відповіді
// (наприклад, { error, fields }). Повідомлення береться з поля error
export class ApiError extends Error {
  constructor(status, data) {
    super(data?.error || `Request failed with status ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.data = data ?? null
  }
}

// Шлях має починатися з /api/ і не містити сегментів, які виводять за його межі
// або підміняють адресу сервера
function isSafeApiPath(path) {
  return (
    typeof path === 'string' &&
    path.startsWith(API_PATH_PREFIX) &&
    !path.includes('//') &&
    !path.includes('\\') &&
    !path.split('/').includes('..')
  )
}

// Відповідь 401 на запит із токеном означає, що вхід більше не дійсний: термін минув
// або користувач вийшов в іншій вкладці. Запити входу й реєстрації не враховуються,
// бо там 401 означає неправильні дані. Токен видаляється лише якщо в сховищі
// досі лежить той самий, з яким надіслано запит: інакше запит, що завис до нового
// входу, стер би свіжий токен
function handleRejectedToken(path, token) {
  if (!token || path.startsWith('/api/auth/login') || path.startsWith('/api/auth/register')) {
    return
  }

  if (getStoredToken() === token) clearStoredToken()
  window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
}

// Запит до API. Порожні параметри відкидаємо, щоб не засмічувати адресу.
// Токен додається, коли користувач увійшов. signal дозволяє скасувати запит,
// коли сторінку закрили раніше за відповідь. Тіло типу FormData (завантаження файлів)
// надсилається як є, інше тіло як JSON.
// Повертає JSON або викидає ApiError, яку обробляє той, хто викликав.
// Відповідь без тіла (наприклад, 204) дає null
async function request(method, path, { params = {}, body, signal } = {}) {
  if (!isSafeApiPath(path)) throw new Error('Invalid API path')

  const query = new URLSearchParams()

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, value)
    }
  }

  const queryString = query.toString()
  const url = `${API_URL}${path}${queryString ? `?${queryString}` : ''}`

  const isForm = body instanceof FormData

  const headers = {}
  const token = getStoredToken()
  if (token) headers.Authorization = `Bearer ${token}`
  // Для FormData заголовок із межами частин браузер виставляє сам
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'

  let payload
  if (body !== undefined) payload = isForm ? body : JSON.stringify(body)

  const response = await fetch(url, { method, headers, body: payload, signal })

  let data = null
  try {
    data = await response.json()
  } catch {
    // Відповідь порожня або не є JSON
  }

  if (!response.ok) {
    if (response.status === 401) handleRejectedToken(path, token)
    throw new ApiError(response.status, data)
  }
  return data
}

export function apiGet(path, params = {}, signal) {
  return request('GET', path, { params, signal })
}

export function apiPost(path, body = {}, signal) {
  return request('POST', path, { body, signal })
}

export function apiPut(path, body = {}, signal) {
  return request('PUT', path, { body, signal })
}

export function apiPatch(path, body = {}, signal) {
  return request('PATCH', path, { body, signal })
}

// Тіло потрібне лише там, де сервер вимагає підтвердження (наприклад, пароль)
export function apiDelete(path, body, signal) {
  return request('DELETE', path, { body, signal })
}