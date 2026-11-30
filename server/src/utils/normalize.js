// Пошта і нікнейм зберігаються малими літерами без пробілів на краях.
// Для не рядка повертає порожній рядок
export function normalize(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}