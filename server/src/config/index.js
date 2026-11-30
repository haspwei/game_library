import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL in .env is required');
}

// Секрет для підпису токенів обов'язковий, без нього сервер не запускається
const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error('JWT_SECRET in .env must contain at least 32 characters');
}

// У робочому режимі адреса клієнта потрібна для CORS і посилань у листах,
// значення за замовчуванням там не підходить
if (isProduction && !process.env.CLIENT_ORIGIN) {
  throw new Error('CLIENT_ORIGIN in .env is required when NODE_ENV is production');
}

// Кількість проксі перед сервером (наприклад, 1 для nginx), від неї залежить,
// чи береться адреса клієнта із заголовка X-Forwarded-For. Порожнє значення
// або false означає, що проксі немає. Значення true не підтримується:
// воно дозволяє підмінити адресу і обійти обмеження запитів
function readTrustProxy(value) {
  if (value === undefined || value === '' || value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

// Скільки запитів до API дозволено з однієї адреси за хвилину.
// Некоректне або недодатне значення замінюється на 600
const apiRateLimit = Number(process.env.API_RATE_LIMIT);

// Вага зовнішнього рейтингу у формулі підсумкового рейтингу гри.
// Некоректне або недодатне значення замінюється на 50
const ratingWeight = Number(process.env.RATING_WEIGHT);

// Через скільки хвилин блокування синхронізації вважається застарілим.
// Захищає від ситуації, коли сервер зупинився посеред синхронізації
// і блокування ніколи не знялося. Некоректне значення замінюється на 360
const syncStaleMinutes = Number(process.env.SYNC_STALE_MINUTES);

// Мінімум оцінок в IGDB для відбору ігор синхронізацією: беруться ігри, у яких
// оцінок більше за це число. Має збігатися зі значенням, з яким виконувався імпорт.
// Некоректне значення замінюється на 5
const syncMinRatings = Number.parseInt(process.env.SYNC_MIN_RATINGS, 10);

// Скільки хвилин діє посилання для скидання пароля. Некоректне значення замінюється на 30
const resetTtlMinutes = Number(process.env.RESET_TTL_MINUTES);

// Папка із завантаженими файлами (аватари, обкладинки). За замовчуванням це server/uploads,
// а UPLOADS_DIR дозволяє винести її за межі проєкту
const configDir = path.dirname(fileURLToPath(import.meta.url));
const defaultUploadsDir = path.resolve(configDir, '../../uploads');

// Налаштування сервера з .env
const config = {
  nodeEnv,
  isProduction,
  port: Number(process.env.PORT) || 3000,
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  trustProxy: readTrustProxy(process.env.TRUST_PROXY),
  apiRateLimit: apiRateLimit > 0 ? apiRateLimit : 600,
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || 12,
  // Після стількох невдалих спроб входу акаунт блокується
  maxFailedLogins: 5,
  // Тривалість блокування входу, хвилин
  lockMinutes: 15,
  // Скільки голосів користувачів відповідає рейтингу зовнішнього сервісу
  ratingWeight: ratingWeight > 0 ? ratingWeight : 50,
  syncStaleMinutes: syncStaleMinutes > 0 ? syncStaleMinutes : 360,
  // Синхронізація каталогу з IGDB: вимкнути можна значенням SYNC_ENABLED=false.
  // Розклад у форматі cron, за замовчуванням щодня о 03:00 за київським часом
  syncEnabled: process.env.SYNC_ENABLED !== 'false',
  syncCron: process.env.SYNC_CRON || '0 3 * * *',
  syncTimezone: process.env.SYNC_TIMEZONE || 'Europe/Kyiv',
  syncMinRatings: syncMinRatings >= 0 ? syncMinRatings : 5,
  uploadsDir: process.env.UPLOADS_DIR ? path.resolve(process.env.UPLOADS_DIR) : defaultUploadsDir,
  resetTtlMinutes: resetTtlMinutes > 0 ? resetTtlMinutes : 30,
  // Пошта для листів. Порожній host означає тестову пошту Ethereal
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASSWORD || '',
    from: process.env.SMTP_FROM || '',
  },
};

export default config;