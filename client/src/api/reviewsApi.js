import { apiDelete, apiGet, apiPost, apiPut } from './http.js'

const gamePath = (gameId) => `/api/games/${encodeURIComponent(gameId)}`

// Моя оцінка гри в балах: { value }. value дорівнює null, якщо оцінки немає
export function getMyRating(gameId, signal) {
  return apiGet(`${gamePath(gameId)}/rating`, {}, signal)
}

// Поставити або змінити оцінку в балах: від 0.5 до 10 з кроком 0.5.
// Повертає { value, game: { rating, ratingsCount } }
export function setRating(gameId, value) {
  return apiPut(`${gamePath(gameId)}/rating`, { value })
}

// Прибрати оцінку. Повертає { value: null, game: { rating, ratingsCount } }
export function removeRating(gameId) {
  return apiDelete(`${gamePath(gameId)}/rating`)
}

// Порція коментарів: { items, total, hasMore }. Параметри: limit і before
// (id останнього отриманого коментаря)
export function getComments(gameId, params = {}, signal) {
  return apiGet(`${gamePath(gameId)}/comments`, params, signal)
}

// Новий коментар. Повертає { comment, total }
export function postComment(gameId, text) {
  return apiPost(`${gamePath(gameId)}/comments`, { text })
}

// Видалення коментаря. Повертає { total }
export function deleteComment(id) {
  return apiDelete(`/api/comments/${encodeURIComponent(id)}`)
}