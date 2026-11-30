import { apiGet, apiPost } from './http.js'

// Реєстрація: { username, email, password, confirmPassword }. Повертає { token, user }
export function registerUser(data) {
  return apiPost('/api/auth/register', data)
}

// Вхід: { email, password }. Повертає { token, user }
export function loginUser(data) {
  return apiPost('/api/auth/login', data)
}

// Поточний користувач за збереженим токеном. Повертає { user }
export function getCurrentUser(signal) {
  return apiGet('/api/auth/me', {}, signal)
}

// Запит листа для скидання пароля: { email }. Відповідь однакова для будь-якої пошти
// і містить лише { message }
export function forgotPassword(data) {
  return apiPost('/api/auth/forgot-password', data)
}

// Новий пароль за посиланням з листа: { token, newPassword, confirmPassword }.
// Повертає { message }. Недійсне або прострочене посилання дає 400 з code INVALID_RESET_LINK
export function resetPassword(data) {
  return apiPost('/api/auth/reset-password', data)
}