// Найбільше значення id, яке вміщує колонка Int у PostgreSQL
const MAX_ID = 2147483647;

// Перетворює число або рядок із цифрами на додатний id.
// Для будь-якого іншого значення повертає null
export function parseId(value) {
  let id = Number.NaN;

  if (typeof value === 'number') {
    id = value;
  } else if (typeof value === 'string' && /^\d+$/.test(value)) {
    id = Number(value);
  }

  return Number.isInteger(id) && id >= 1 && id <= MAX_ID ? id : null;
}