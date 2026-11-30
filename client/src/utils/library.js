// Значення збігаються з enum GameStatus у схемі бази даних
export const STATUS_OPTIONS = [
  { value: 'PLANNED', label: 'Want to play' },
  { value: 'IN_PROGRESS', label: 'Playing' },
  { value: 'COMPLETED', label: 'Completed' },
]

export const DEFAULT_STATUS = 'PLANNED'

// Обмеження збігаються з тими, що перевіряє сервер
export const TAG_MAX_LENGTH = 30
export const MAX_TAGS_PER_ENTRY = 10

// Тег зберігається малими літерами, з одним пробілом між словами
export function normalizeTag(value) {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}