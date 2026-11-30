// Оцінка користувача ставиться за шкалою від 0.5 до 10 з кроком 0.5.
// У базі вона зберігається в половинках балу, тобто як ціле число від 1 до 20:
// оцінка 7.5 лежить як 15. Усі перетворення виконуються лише тут

export const MIN_POINTS = 0.5;
export const MAX_POINTS = 10;

// Чи є значення допустимою оцінкою: число від 0.5 до 10, кратне 0.5
export function isValidPoints(value) {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= MIN_POINTS &&
    value <= MAX_POINTS &&
    Number.isInteger(value * 2)
  );
}

// Оцінка в балах у значення для бази
export function toHalfPoints(points) {
  return Math.round(points * 2);
}

// Значення з бази в оцінку в балах
export function fromHalfPoints(halfPoints) {
  return halfPoints / 2;
}