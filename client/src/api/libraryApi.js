import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from './http.js'

// Уся бібліотека: { items }
export function getLibrary(signal) {
  return apiGet('/api/library', {}, signal)
}

// Номери ігор бібліотеки: { gameIds }
export function getLibraryIds(signal) {
  return apiGet('/api/library/ids', {}, signal)
}

// Рекомендації: { items, libraryEmpty }. Кожна гра має поле reason
// { genres, platforms, basedOn } з поясненням, чому її запропоновано
export function getRecommendations(signal) {
  return apiGet('/api/library/recommendations', {}, signal)
}

// Запис для гри і назви тегів користувача: { entry, tags }. entry дорівнює null,
// якщо гри немає в бібліотеці
export function getLibraryEntry(gameId, signal) {
  return apiGet(`/api/library/${encodeURIComponent(gameId)}`, {}, signal)
}

// Додавання: { gameId, status, tags }. Повертає { entry }, якщо гра вже є, сервер відповідає 409
export function addToLibrary(data) {
  return apiPost('/api/library', data)
}

// Зміна статусу й тегів: { status, tags }. Повертає { entry }
export function updateLibraryEntry(gameId, data) {
  return apiPut(`/api/library/${encodeURIComponent(gameId)}`, data)
}

export function removeFromLibrary(gameId) {
  return apiDelete(`/api/library/${encodeURIComponent(gameId)}`)
}

// Перейменування тегу в усіх іграх. Повертає { tag }
export function renameTag(id, name) {
  return apiPatch(`/api/library/tags/${encodeURIComponent(id)}`, { name })
}

export function deleteTag(id) {
  return apiDelete(`/api/library/tags/${encodeURIComponent(id)}`)
}