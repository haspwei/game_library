import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import config from './config/index.js';
import { prisma } from './db.js';
import authRoutes from './routes/authRoutes.js';
import gamesRoutes from './routes/gamesRoutes.js';
import libraryRoutes from './routes/libraryRoutes.js';
import profileRoutes from './routes/profileRoutes.js';
import reviewsRoutes from './routes/reviewsRoutes.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

const app = express();

app.disable('x-powered-by');

// Кількість проксі перед сервером. Від неї залежить, яку адресу клієнта бачать
// обмеження запитів: без правильного значення за проксі всі користувачі
// виглядали б як одна адреса
app.set('trust proxy', config.trustProxy);

// Захисні заголовки. Файли з /uploads показуються на сторінці клієнта, який лежить
// на іншому домені, тому дозволяємо їх завантаження з інших джерел.
// Заголовок Referer не передається, щоб токен із посилання скидання пароля
// не потрапляв на сторонні сайти
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    referrerPolicy: { policy: 'no-referrer' },
  })
);

// Без cors браузер блокує запити клієнта до сервера на іншому порту.
// Дозволяємо лише адресу клієнта. Запити з токеном потребують попередньої
// перевірки, maxAge дозволяє браузеру запам'ятати її на 10 хвилин
app.use(cors({ origin: config.clientOrigin, maxAge: 600 }));

// Перевірка стану для моніторингу й розгортання. Стоїть перед обмеженням запитів,
// щоб частий опит не вичерпував ліміт
app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok' });
  } catch (error) {
    console.error('[health] Database is unavailable', error.message);
    res.status(503).json({ status: 'unavailable' });
  }
});

// Загальне обмеження запитів до API з однієї адреси. Окремі маршрути мають
// суворіші власні ліміти
app.use(
  '/api',
  rateLimit({
    windowMs: 60 * 1000,
    limit: config.apiRateLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Try again later' },
  })
);

// Дозволяє читати JSON з тіла запиту. Ліміт відсікає надто великі тіла
app.use(express.json({ limit: '10kb' }));

// Завантажені файли (аватари, обкладинки). Імена файлів унікальні й не змінюються,
// тому браузер може кешувати їх надовго. nosniff забороняє браузеру вгадувати тип файлу
app.use(
  '/uploads',
  express.static(config.uploadsDir, {
    index: false,
    maxAge: '30d',
    immutable: true,
    setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
  })
);

// Групи маршрутів. Нові підключаємо тут.
// reviewsRoutes містить адреси /games/:gameId/rating, /games/:gameId/comments
// та /comments/:id, тому підключається до загального префікса /api
app.use('/api/auth', authRoutes);
app.use('/api/games', gamesRoutes);
app.use('/api/library', libraryRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api', reviewsRoutes);

// Ці два обробники завжди останні: перший відповідає на неіснуючі
// адреси, другий на помилки
app.use(notFound);
app.use(errorHandler);

export default app;