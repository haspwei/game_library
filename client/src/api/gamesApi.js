import { apiDelete, apiGet, apiPost, apiPut } from './http.js'

// Одна сторінка каталогу. Параметри ті самі, що приймає GET /api/games:
// q, genre, platform, yearFrom, yearTo, minRating, sort, page, limit
export function getGames(params = {}, signal) {
  return apiGet('/api/games', params, signal)
}

// Дані для панелі фільтрів: жанри й платформи з кількістю ігор, межі років
export function getFilters(signal) {
  return apiGet('/api/games/filters', {}, signal)
}

// Одна гра та список схожих: { game, similar }
export function getGame(id, signal) {
  return apiGet(`/api/games/${encodeURIComponent(id)}`, {}, signal)
}

// Додавання гри адміністратором. form це FormData: поле data з JSON
// і необов'язковий файл cover. Повертає { game: { id } }
export function createGame(form) {
  return apiPost('/api/games', form)
}

// Редагування гри адміністратором, формат form такий самий. Повертає { game: { id } }
export function updateGame(id, form) {
  return apiPut(`/api/games/${encodeURIComponent(id)}`, form)
}

// Видалення гри адміністратором. Відповідь без тіла
export function deleteGame(id) {
  return apiDelete(`/api/games/${encodeURIComponent(id)}`)
}