import { ApiError } from '../api/http.js'

// Правила збігаються з тими, що перевіряє сервер
const USERNAME_PATTERN = /^[\p{L}\p{N}_.-]+$/u

export const EMAIL_MAX_LENGTH = 254
export const USERNAME_MAX_LENGTH = 30
export const PASSWORD_MAX_LENGTH = 72

const USERNAME_MIN_LENGTH = 3
const PASSWORD_MIN_LENGTH = 10

// Чи має адреса вигляд "частина@домен.зона": без пробілів, рівно одна @,
// непорожня частина до неї, а в домені після першого символу є крапка,
// за якою йдуть щонайменше два символи
function hasEmailShape(email) {
  if (/\s/.test(email)) return false

  const parts = email.split('@')
  if (parts.length !== 2) return false

  const [local, domain] = parts
  if (local === '') return false

  return domain.slice(1, -2).includes('.')
}

// Функції перевірки повертають текст помилки або null
export function checkEmail(email) {
  if (!email) return 'Enter your email'
  if (email.length > EMAIL_MAX_LENGTH) return 'Email is too long'
  if (!hasEmailShape(email)) return 'Enter a valid email address'
  return null
}

export function checkUsername(username) {
  if (!username) return 'Enter a username'
  if (username.length < USERNAME_MIN_LENGTH) {
    return `Username must be at least ${USERNAME_MIN_LENGTH} characters long`
  }
  if (username.length > USERNAME_MAX_LENGTH) {
    return `Username must be at most ${USERNAME_MAX_LENGTH} characters long`
  }
  if (!USERNAME_PATTERN.test(username)) {
    return 'Username can contain letters, digits, underscore, dot and hyphen'
  }
  return null
}

export function checkPassword(password) {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters long`
  }
  // bcrypt враховує лише перші 72 байти пароля
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_LENGTH) {
    return 'Password is too long'
  }
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) {
    return 'Password must contain letters and digits'
  }
  return null
}

// Текст помилки, яка стосується всієї форми, а не окремого поля
export function getErrorText(error) {
  if (!(error instanceof ApiError)) {
    return 'Could not reach the server. Check your connection and try again.'
  }
  if (error.status >= 500) return 'Something went wrong on the server. Try again later.'
  return error.message
}

// Помилки окремих полів з відповіді сервера ({ поле: текст }).
// Якщо відповідь їх не містить, повертає null
export function getFieldErrors(error) {
  const fields = error instanceof ApiError ? error.data?.fields : null
  return fields && Object.keys(fields).length > 0 ? fields : null
}