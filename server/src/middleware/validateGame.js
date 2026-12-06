const TITLE_MAX_LENGTH = 200;
const DESCRIPTION_MAX_LENGTH = 5000;
const COMPANY_MAX_LENGTH = 200;
const PLAYTIME_MAX = 600000;
const NAME_MAX_LENGTH = 60;
const MAX_GENRES = 20;
const MAX_PLATFORMS = 30;
const COVER_URL_MAX_LENGTH = 500;

// Межі років збігаються з фільтром каталогу
const YEAR_MIN = 1950;
const YEAR_MAX = 2100;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

// Керівні символи без табуляції та переносів рядків.
// PostgreSQL не приймає нульовий символ у тексті
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

// Однорядковий текст: керівні символи прибираються, послідовність пробілів і переносів
// стає одним пробілом. Для не рядка повертає порожній рядок
function cleanLine(value) {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_CHARS, '').replace(/\s+/g, ' ').trim();
}

// Багаторядковий текст: переноси рядків приводяться до одного вигляду,
// порожніх рядків поспіль не більше одного
function cleanMultiline(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(CONTROL_CHARS, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Дані гри приходять рядком JSON у полі data форми multipart.
// Повертає об'єкт або null, якщо поля немає чи JSON некоректний
function readPayload(body) {
  const raw = body?.data;
  if (typeof raw !== 'string') return null;

  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

// Дата у форматі РРРР-ММ-ДД. Порожнє значення означає, що дати немає.
// Повертає { value, error }, де value це Date північ за UTC або null
function readReleaseDate(value) {
  if (value === undefined || value === null || value === '') return { value: null };
  if (typeof value !== 'string') return { error: 'Enter a date as YYYY-MM-DD' };

  const match = DATE_PATTERN.exec(value.trim());
  if (!match) return { error: 'Enter a date as YYYY-MM-DD' };

  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < YEAR_MIN || year > YEAR_MAX) {
    return { error: `Year must be from ${YEAR_MIN} to ${YEAR_MAX}` };
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  const isReal =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  if (!isReal) return { error: 'Enter a real date' };

  return { value: date };
}

// Середній час проходження в хвилинах: ціле число від 1 до PLAYTIME_MAX або порожнє
function readPlaytime(value) {
  if (value === undefined || value === null || value === '') return { value: null };

  let number = Number.NaN;
  if (typeof value === 'number') number = value;
  else if (typeof value === 'string' && /^\d+$/.test(value.trim())) number = Number(value.trim());

  if (!Number.isInteger(number) || number < 1 || number > PLAYTIME_MAX) {
    return { error: `Playtime must be a whole number of minutes from 1 to ${PLAYTIME_MAX}` };
  }
  return { value: number };
}

// Список назв жанрів або платформ: хоча б одна назва, дублікати
// без урахування регістру відкидаються. Повертає { names, error }
function readNames(value, label, maxCount) {
  if (!Array.isArray(value)) return { error: `Choose at least one ${label}` };

  const unique = new Map();

  for (const item of value) {
    const name = cleanLine(item);
    if (!name) continue;

    if (name.length > NAME_MAX_LENGTH) {
      return { error: `A ${label} name can be at most ${NAME_MAX_LENGTH} characters long` };
    }

    const key = name.toLowerCase();
    if (!unique.has(key)) unique.set(key, name);
  }

  const names = [...unique.values()];
  if (names.length === 0) return { error: `Choose at least one ${label}` };
  if (names.length > maxCount) return { error: `Choose at most ${maxCount} ${label} values` };

  return { names };
}

// Зовнішнє посилання на обкладинку. Відсутнє поле залишає обкладинку без змін
// (value дорівнює undefined), null або порожній рядок прибирають її.
// Дозволені лише адреси https: адреси вигляду /uploads/... створює сервер сам
function readCoverUrl(value) {
  if (value === undefined) return { value: undefined };
  if (value === null) return { value: null };
  if (typeof value !== 'string') return { error: 'Cover link must be a text' };

  const text = value.trim();
  if (!text) return { value: null };

  const invalid = { error: 'Cover link must be a valid https address' };
  if (text.length > COVER_URL_MAX_LENGTH) return invalid;

  try {
    if (new URL(text).protocol !== 'https:') return invalid;
  } catch {
    return invalid;
  }

  return { value: text };
}

// Перевіряє дані гри. Якщо все гаразд, у req.body лежать очищені значення:
// title, description, releaseDate, developer, publisher, playtime, genres, platforms і coverUrl
export function validateGame(req, res, next) {
  const payload = readPayload(req.body);
  if (!payload) {
    return res.status(400).json({ error: 'Game data is missing or invalid' });
  }

  const fields = {};

  const title = cleanLine(payload.title);
  if (!title) fields.title = 'Enter a title';
  else if (title.length > TITLE_MAX_LENGTH) {
    fields.title = `Title must be at most ${TITLE_MAX_LENGTH} characters long`;
  }

  const description = cleanMultiline(payload.description);
  if (description.length > DESCRIPTION_MAX_LENGTH) {
    fields.description = `Description must be at most ${DESCRIPTION_MAX_LENGTH} characters long`;
  }

  const developer = cleanLine(payload.developer);
  if (developer.length > COMPANY_MAX_LENGTH) {
    fields.developer = `Developer must be at most ${COMPANY_MAX_LENGTH} characters long`;
  }

  const publisher = cleanLine(payload.publisher);
  if (publisher.length > COMPANY_MAX_LENGTH) {
    fields.publisher = `Publisher must be at most ${COMPANY_MAX_LENGTH} characters long`;
  }

  const releaseDate = readReleaseDate(payload.releaseDate);
  if (releaseDate.error) fields.releaseDate = releaseDate.error;

  const playtime = readPlaytime(payload.playtime);
  if (playtime.error) fields.playtime = playtime.error;

  const genres = readNames(payload.genres, 'genre', MAX_GENRES);
  if (genres.error) fields.genres = genres.error;

  const platforms = readNames(payload.platforms, 'platform', MAX_PLATFORMS);
  if (platforms.error) fields.platforms = platforms.error;

  const cover = readCoverUrl(payload.coverUrl);
  if (cover.error) fields.coverUrl = cover.error;

  if (Object.keys(fields).length > 0) {
    return res.status(400).json({ error: 'Please correct the highlighted fields', fields });
  }

  req.body = {
    title,
    description: description || null,
    releaseDate: releaseDate.value,
    developer: developer || null,
    publisher: publisher || null,
    playtime: playtime.value,
    genres: genres.names,
    platforms: platforms.names,
    coverUrl: cover.value,
  };
  next();
}