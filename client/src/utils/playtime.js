// Час проходження в хвилинах у короткий текст: "45 min", "12 h", "12 h 30 min".
// Для відсутнього або некоректного значення повертає порожній рядок
export function formatPlaytime(minutes) {
  if (!Number.isFinite(minutes) || minutes < 1) return ''

  const total = Math.round(minutes)
  if (total < 60) return `${total} min`

  const hours = Math.floor(total / 60)
  const rest = total % 60
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}