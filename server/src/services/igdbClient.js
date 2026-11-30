import 'dotenv/config';

const clientId = process.env.GAMES_API_CLIENT_ID;
const clientSecret = process.env.GAMES_API_CLIENT_SECRET;

const IMAGE_BASE = 'https://images.igdb.com/igdb/image/upload';

// Версія 2x вдвічі більша за звичайну, тому обкладинки лишаються чіткими
// на великих екранах і дисплеях з високою щільністю пікселів
const COVER_SIZE = 't_cover_big_2x';
const SCREENSHOT_SIZE = 't_screenshot_big';

// Скільки ігор вміщує один запит часу проходження
const TIME_BATCH_SIZE = 500;

// Таймаут одного запиту, кількість спроб і пауза між ними (множиться на номер спроби).
// Повторюються лише збої мережі, перевантаження сервісу й прострочений токен
const REQUEST_TIMEOUT_MS = 30000;
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 1500;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let cachedToken = null;
let tokenExpiresAt = 0;

// Повертає токен доступу Twitch, зберігає його до закінчення терміну дії
async function getToken() {
  if (!clientId || !clientSecret) {
    const error = new Error('Missing GAMES_API_CLIENT_ID or GAMES_API_CLIENT_SECRET in .env');
    error.retryable = false;
    throw error;
  }
  if (cachedToken && Date.now() < tokenExpiresAt) return cachedToken;

  const res = await fetch(
    `https://id.twitch.tv/oauth2/token?client_id=${clientId}&client_secret=${clientSecret}&grant_type=client_credentials`,
    { method: 'POST', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }
  );
  if (!res.ok) throw new Error(`Token request failed: ${res.status}`);

  const { access_token, expires_in } = await res.json();
  cachedToken = access_token;
  tokenExpiresAt = Date.now() + (expires_in - 60) * 1000;
  return cachedToken;
}

// Одна спроба запиту до IGDB, endpoint: 'games', 'games/count' або 'game_time_to_beats'
async function sendRequest(endpoint, body) {
  const token = await getToken();
  const res = await fetch(`https://api.igdb.com/v4/${endpoint}`, {
    method: 'POST',
    headers: {
      'Client-ID': clientId,
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    body,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (res.ok) return res.json();

  const error = new Error(`IGDB request failed: ${res.status} ${await res.text()}`);
  error.retryable = res.status === 401 || res.status === 429 || res.status >= 500;
  // Недійсний токен забувається, наступна спроба отримає новий
  if (res.status === 401) cachedToken = null;
  throw error;
}

// Запит до IGDB із повторними спробами. Помилка без ознаки retryable
// (збій мережі, таймаут) теж вважається такою, що можна повторити
async function igdbRequest(endpoint, body) {
  let lastError;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await sendRequest(endpoint, body);
    } catch (error) {
      lastError = error;
      if (error.retryable === false || attempt === MAX_ATTEMPTS) break;
      await sleep(RETRY_DELAY_MS * attempt);
    }
  }

  throw lastError;
}

// Умова відбору: є обкладинка й опис, оцінок більше за minRatings,
// дата релізу вже настала (releasedBefore, секунди; анонси та ігри з умовною датою не беремо).
// game_type = (0, 8) залишає лише основні ігри й ремейки,
// version_parent = null прибирає окремі видання (Gold, Deluxe тощо).
// Так порти, ремастери, збірки та DLC не потрапляють у каталог дублікатами.
// Якщо задано updatedAfter (секунди), відбираються лише ігри, змінені в IGDB після цього моменту.
// Межа releasedBefore фіксується викликачем один раз на запуск, щоб кількість
// ігор і порції сторінок не зсувалися, поки йде довгий імпорт
function buildFilter({ minRatings, releasedBefore, updatedAfter = null }) {
  let where =
    `where total_rating_count > ${Math.floor(Number(minRatings))} & cover != null & summary != null ` +
    `& first_release_date != null & first_release_date <= ${Math.floor(Number(releasedBefore))} ` +
    '& game_type = (0, 8) & version_parent = null';

  if (updatedAfter !== null) where += ` & updated_at > ${Math.floor(Number(updatedAfter))}`;

  return `${where};`;
}

// Кількість ігор IGDB, що відповідають умові відбору.
// options: { minRatings, releasedBefore, updatedAfter }
export async function countGames(options) {
  const { count } = await igdbRequest('games/count', buildFilter(options));
  return count;
}

// Одна порція ігор, максимум 500. Сортування за id потрібне, щоб порції не перетиналися
export async function fetchGamesPage(offset, limit, options) {
  const query =
    'fields name, summary, first_release_date, total_rating, total_rating_count, ' +
    'cover.image_id, genres.name, platforms.name, ' +
    'involved_companies.developer, involved_companies.publisher, involved_companies.company.name, ' +
    'screenshots.image_id; ' +
    buildFilter(options) +
    ` sort id asc; limit ${limit}; offset ${offset};`;

  return igdbRequest('games', query);
}

// Середній час проходження в хвилинах для ігор IGDB. Ключ результату це номер гри в IGDB.
// Час лежить в окремому розділі IGDB і є не для кожної гри, тому гри без запису
// у результат не потрапляють. IGDB віддає секунди, нуль означає, що даних немає.
// Береться значення normally: проходження з частиною додаткового вмісту.
// Помилка запиту викидається, рішення про неї приймає той, хто викликав
export async function fetchTimesToBeat(gameIds) {
  const ids = gameIds.map((id) => Math.floor(Number(id))).filter(Number.isInteger);
  const times = new Map();

  for (let start = 0; start < ids.length; start += TIME_BATCH_SIZE) {
    const batch = ids.slice(start, start + TIME_BATCH_SIZE);
    const rows = await igdbRequest(
      'game_time_to_beats',
      `fields game_id, normally; where game_id = (${batch.join(',')}); limit ${TIME_BATCH_SIZE};`
    );

    for (const row of rows) {
      if (typeof row.normally === 'number' && row.normally > 0) {
        times.set(row.game_id, Math.max(1, Math.round(row.normally / 60)));
      }
    }
  }

  return times;
}

// Прибирає невидимі символи (нульової ширини), нерозривні й зайві пробіли в назві.
// Невидимий символ на початку ставить гру не на своє місце в сортуванні
function cleanTitle(value) {
  return String(value)
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Назви компаній із заданою роллю через кому, без повторів
function companyNames(companies, role) {
  const names = (companies ?? [])
    .filter((c) => c[role])
    .map((c) => c.company?.name)
    .filter(Boolean);
  return [...new Set(names)].join(', ') || null;
}

// Перетворює гру з IGDB у формат нашої бази даних.
// Час проходження сюди не входить, він приходить окремим запитом
export function mapIgdbGame(raw) {
  // Рейтинг IGDB має шкалу 0-100, у базі зберігаємо шкалу 0-10
  const externalRating =
    raw.total_rating != null ? Math.round(raw.total_rating) / 10 : null;

  return {
    externalId: raw.id,
    fields: {
      title: cleanTitle(raw.name),
      description: raw.summary ?? null,
      coverUrl: raw.cover ? `${IMAGE_BASE}/${COVER_SIZE}/${raw.cover.image_id}.jpg` : null,
      releaseDate: raw.first_release_date ? new Date(raw.first_release_date * 1000) : null,
      developer: companyNames(raw.involved_companies, 'developer'),
      publisher: companyNames(raw.involved_companies, 'publisher'),
      externalRating,
      externalRatingCount: raw.total_rating_count ?? 0,
    },
    genres: [...new Set((raw.genres ?? []).map((g) => g.name))],
    platforms: [...new Set((raw.platforms ?? []).map((p) => p.name))],
    screenshots: (raw.screenshots ?? [])
      .slice(0, 6)
      .map((s) => `${IMAGE_BASE}/${SCREENSHOT_SIZE}/${s.image_id}.jpg`),
  };
}