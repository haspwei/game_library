import { prisma } from '../db.js';
import { parseId } from '../utils/parseId.js';
import { removeCoverFile, saveCover } from '../utils/uploads.js';

// Розмір сторінки каталогу за замовчуванням і максимальний
const DEFAULT_LIMIT = 24;
const MAX_LIMIT = 60;

// Обмеження вхідних даних, щоб надто великий запит не навантажував базу
const MAX_SEARCH_LENGTH = 100;
const MAX_SEARCH_WORDS = 8;
const MAX_LIST_ITEMS = 20;

// Мінімум оцінок в IGDB, щоб гра потрапила в сортування за рейтингом
const MIN_VOTES_FOR_RATING_SORT = 50;

// Скільки схожих ігор повертає сторінка гри і з скількох найпопулярніших
// кандидатів вони вибираються
const SIMILAR_COUNT = 12;
const SIMILAR_POOL = 150;

// Найбільше значення id, яке вміщує колонка Int у PostgreSQL
const MAX_ID = 2147483647;

const GAME_NOT_FOUND = 'Game not found';

// Параметри транзакцій запису: видалення гри з великою кількістю оцінок і коментарів
// може тривати довше за стандартні п'ять секунд
const WRITE_TRANSACTION = { timeout: 20000, maxWait: 10000 };

// Варіант сортування за замовчуванням
const DEFAULT_SORT = 'popularity_desc';

// Варіанти параметра sort. Ігри без значення (наприклад, без рейтингу)
// йдуть у кінець списку. popularity - за кількістю оцінок у IGDB
const SORT_OPTIONS = {
  popularity_desc: { externalRatingCount: 'desc' },
  rating_desc: { rating: { sort: 'desc', nulls: 'last' } },
  rating_asc: { rating: { sort: 'asc', nulls: 'last' } },
  title_asc: { title: 'asc' },
  title_desc: { title: 'desc' },
  release_desc: { releaseDate: { sort: 'desc', nulls: 'last' } },
  release_asc: { releaseDate: { sort: 'asc', nulls: 'last' } },
};

// Повертає ключ із SORT_OPTIONS. Значення, якого там немає (не рядок, невідомий варіант
// або назва з прототипу об'єкта на кшталт constructor), замінюється на DEFAULT_SORT
function parseSort(value) {
  return typeof value === 'string' && Object.hasOwn(SORT_OPTIONS, value) ? value : DEFAULT_SORT;
}

// Розбиває рядок через кому на масив: "RPG,Action" дає ["RPG", "Action"].
// Так клієнт передає кілька жанрів чи платформ в одному параметрі.
// Елементи понад MAX_LIST_ITEMS відкидаються
function parseList(value) {
  if (typeof value !== 'string' || !value.trim()) return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_LIST_ITEMS);
}

// Ціле число в межах від min до max. Для некоректного значення повертає fallback,
// тому неправильний запит не ламає сервер
function parseInteger(value, fallback, min, max) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

// Слова пошукового запиту без розділових знаків і пробілів. Запити
// "Detroit Become Human" і "detroit: become human" дають однаковий набір слів.
// Слів понад MAX_SEARCH_WORDS відкидаються
function splitSearchWords(search) {
  return search
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, MAX_SEARCH_WORDS);
}

// Умови для назви гри: кожне слово запиту має зустрічатися в назві,
// порядок слів і розділові знаки не враховуються, регістр теж.
// Запит без жодної літери чи цифри (наприклад, ":") шукається як є
function titleConditions(search) {
  const words = splitSearchWords(search);
  const parts = words.length > 0 ? words : [search];
  return parts.map((part) => ({ title: { contains: part, mode: 'insensitive' } }));
}

// GET /api/games
// Одна сторінка каталогу. Усі параметри необов'язкові:
// q - пошук за назвою, genre і platform - списки через кому,
// yearFrom і yearTo - роки випуску, minRating - мінімальний рейтинг,
// sort - варіант із SORT_OPTIONS (за замовчуванням popularity_desc),
// page і limit - сторінка та її розмір
export async function listGames(req, res) {
  const { q, genre, platform, yearFrom, yearTo, minRating } = req.query;
  const sort = parseSort(req.query.sort);

  // Умови відбору додаємо лише ті, що передав клієнт
  const where = {};
  // Умови, які мають виконуватися одночасно
  const conditions = [];

  // Пошук за словами назви без урахування регістру й розділових знаків
  const search = typeof q === 'string' ? q.trim().slice(0, MAX_SEARCH_LENGTH) : '';
  if (search) conditions.push(...titleConditions(search));

  // Гра підходить, якщо має хоча б один із вибраних жанрів чи платформ
  const genres = parseList(genre);
  if (genres.length) where.genres = { some: { name: { in: genres } } };

  const platforms = parseList(platform);
  if (platforms.length) where.platforms = { some: { name: { in: platforms } } };

  // Фільтр за роками, межі включно: від 1 січня yearFrom до 31 грудня yearTo.
  // Кінець задано як 1 січня наступного року (lt), щоб не залежати від кількості днів у місяці
  const from = parseInteger(yearFrom, null, 1950, 2100);
  const to = parseInteger(yearTo, null, 1950, 2100);
  if (from !== null || to !== null) {
    where.releaseDate = {};
    if (from !== null) where.releaseDate.gte = new Date(Date.UTC(from, 0, 1));
    if (to !== null) where.releaseDate.lt = new Date(Date.UTC(to + 1, 0, 1));
  }

  // Мінімальний рейтинг за шкалою 0-10
  const minRatingValue = Number.parseFloat(minRating);
  if (!Number.isNaN(minRatingValue) && minRatingValue > 0) {
    where.rating = { gte: minRatingValue };
  }

  // При сортуванні за рейтингом ігри з малою кількістю оцінок в IGDB не показуємо,
  // бо їхній рейтинг ненадійний. Ігри, додані вручну, не мають зовнішніх оцінок і лишаються
  if (sort.startsWith('rating_')) {
    conditions.push({
      OR: [{ externalId: null }, { externalRatingCount: { gte: MIN_VOTES_FOR_RATING_SORT } }],
    });
  }

  if (conditions.length) where.AND = conditions;

  // Другий критерій id робить порядок стабільним: ігри з однаковим
  // значенням не переходитимуть між сторінками
  const orderBy = [SORT_OPTIONS[sort], { id: 'asc' }];
  const limit = parseInteger(req.query.limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
  const page = parseInteger(req.query.page, 1, 1, 100000);

  // Загальна кількість потрібна для пагінації, друга частина - сама сторінка
  const [total, items] = await prisma.$transaction([
    prisma.game.count({ where }),
    prisma.game.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      // Для картки каталогу потрібні не всі поля гри
      select: {
        id: true,
        title: true,
        coverUrl: true,
        releaseDate: true,
        rating: true,
        genres: { select: { name: true } },
        platforms: { select: { name: true } },
      },
    }),
  ]);

  res.json({ items, total, page, limit, pages: Math.ceil(total / limit) });
}

// GET /api/games/filters
// Дані для бічної панелі фільтрів:
// жанри й платформи з кількістю ігор (спочатку найпоширеніші)
// та найраніший і найпізніший рік випуску серед усіх ігор
export async function getFilters(req, res) {
  const [genres, platforms, dates] = await Promise.all([
    prisma.genre.findMany({
      orderBy: { games: { _count: 'desc' } },
      select: { name: true, _count: { select: { games: true } } },
    }),
    prisma.platform.findMany({
      orderBy: { games: { _count: 'desc' } },
      select: { name: true, _count: { select: { games: true } } },
    }),
    prisma.game.aggregate({ _min: { releaseDate: true }, _max: { releaseDate: true } }),
  ]);

  res.json({
    genres: genres.map((g) => ({ name: g.name, count: g._count.games })),
    platforms: platforms.map((p) => ({ name: p.name, count: p._count.games })),
    yearMin: dates._min.releaseDate?.getUTCFullYear() ?? null,
    yearMax: dates._max.releaseDate?.getUTCFullYear() ?? null,
  });
}

// Схожі ігри: серед найпопулярніших ігор, що мають хоча б один спільний жанр,
// перевага тим, у кого більше спільних жанрів, а далі спільних платформ.
// Порядок за популярністю зберігається для ігор з однаковою оцінкою схожості
async function findSimilarGames(game) {
  const genreIds = game.genres.map((g) => g.id);
  if (genreIds.length === 0) return [];

  const genreSet = new Set(genreIds);
  const platformSet = new Set(game.platforms.map((p) => p.id));

  const candidates = await prisma.game.findMany({
    where: { id: { not: game.id }, genres: { some: { id: { in: genreIds } } } },
    orderBy: [{ externalRatingCount: 'desc' }, { id: 'asc' }],
    take: SIMILAR_POOL,
    select: {
      id: true,
      title: true,
      coverUrl: true,
      releaseDate: true,
      rating: true,
      genres: { select: { id: true, name: true } },
      platforms: { select: { id: true } },
    },
  });

  return candidates
    .map((candidate) => {
      const sharedGenres = candidate.genres.filter((g) => genreSet.has(g.id)).length;
      const sharedPlatforms = candidate.platforms.filter((p) => platformSet.has(p.id)).length;
      return { candidate, score: sharedGenres * 3 + sharedPlatforms };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, SIMILAR_COUNT)
    .map(({ candidate }) => ({
      id: candidate.id,
      title: candidate.title,
      coverUrl: candidate.coverUrl,
      releaseDate: candidate.releaseDate,
      rating: candidate.rating,
      genres: candidate.genres.map((g) => ({ name: g.name })),
    }));
}

// GET /api/games/:id
// Повна інформація про гру та список схожих ігор. Відповідь однакова
// для всіх користувачів, права на дії перевіряються окремо
export async function getGame(req, res) {
  const rawId = req.params.id;
  const id = /^\d+$/.test(rawId) ? Number(rawId) : Number.NaN;

  if (Number.isNaN(id) || id < 1 || id > MAX_ID) {
    return res.status(404).json({ error: GAME_NOT_FOUND });
  }

  const game = await prisma.game.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      description: true,
      coverUrl: true,
      releaseDate: true,
      developer: true,
      publisher: true,
      playtime: true,
      rating: true,
      genres: { select: { id: true, name: true } },
      platforms: { select: { id: true, name: true } },
      screenshots: { select: { url: true }, orderBy: { id: 'asc' } },
      _count: { select: { ratings: true } },
    },
  });

  if (!game) {
    return res.status(404).json({ error: GAME_NOT_FOUND });
  }

  const similar = await findSimilarGames(game);

  res.json({
    game: {
      id: game.id,
      title: game.title,
      description: game.description,
      coverUrl: game.coverUrl,
      releaseDate: game.releaseDate,
      developer: game.developer,
      publisher: game.publisher,
      playtime: game.playtime,
      rating: game.rating,
      ratingsCount: game._count.ratings,
      genres: game.genres.map((g) => ({ name: g.name })),
      platforms: game.platforms.map((p) => ({ name: p.name })),
      screenshots: game.screenshots.map((s) => s.url),
    },
    similar,
  });
}

// Приводить назви до вигляду, який уже є в базі, без урахування регістру,
// щоб не з'являлись дублікати на кшталт rpg і RPG. delegate це tx.genre або tx.platform
async function canonicalNames(delegate, names) {
  const result = [];

  for (const name of names) {
    const found = await delegate.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
      select: { name: true },
    });
    result.push(found?.name ?? name);
  }

  return [...new Set(result)];
}

function toConnectOrCreate(names) {
  return names.map((name) => ({ where: { name }, create: { name } }));
}

// Жанри й платформи існують, поки їх має хоча б одна гра,
// інакше в панелі фільтрів лишались би порожні пункти
async function removeUnusedLabels(tx) {
  await tx.genre.deleteMany({ where: { games: { none: {} } } });
  await tx.platform.deleteMany({ where: { games: { none: {} } } });
}

// Однорядковий текст для порівняння: порожні пробіли на краях і повтори прибрано
function lineKey(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

// Багатоабзацний текст для порівняння: однакові переноси рядків,
// не більше однієї порожньої стрічки поспіль
function textKey(value) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Дата у вигляді РРРР-ММ-ДД за UTC, як її показує форма. Для порожньої дати порожній рядок
function dateKey(value) {
  return value ? value.toISOString().slice(0, 10) : '';
}

// Порівняння рядків за кодами символів. Результат не залежить від мови і налаштувань системи
function compareText(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

// Назви як множина без урахування регістру й порядку
function nameSetKey(names) {
  return [...new Set(names.map((name) => lineKey(name).toLowerCase()))].sort(compareText).join('\n');
}

// Чи змінює збереження хоча б одне з полів, які перезаписує синхронізація:
// назву, опис, дату, розробника, видавця, обкладинку, час проходження, жанри чи платформи.
// existing це поточна гра з назвами жанрів і платформ, next це перевірені дані запиту,
// hasNewCover показує, що разом із запитом прийшов файл обкладинки
function changesSyncedFields(existing, next, hasNewCover) {
  if (hasNewCover) return true;

  // coverUrl у запиті відсутній, якщо обкладинку не чіпали
  if (next.coverUrl !== undefined && (next.coverUrl ?? null) !== (existing.coverUrl ?? null)) {
    return true;
  }

  return (
    lineKey(next.title) !== lineKey(existing.title) ||
    textKey(next.description) !== textKey(existing.description) ||
    dateKey(next.releaseDate) !== dateKey(existing.releaseDate) ||
    lineKey(next.developer) !== lineKey(existing.developer) ||
    lineKey(next.publisher) !== lineKey(existing.publisher) ||
    (next.playtime ?? null) !== (existing.playtime ?? null) ||
    nameSetKey(next.genres) !== nameSetKey(existing.genres.map((g) => g.name)) ||
    nameSetKey(next.platforms) !== nameSetKey(existing.platforms.map((p) => p.name))
  );
}

// POST /api/games
// Дані вже перевірені в validateGame, файл обкладинки (якщо є) у uploadCover.
// Гру можуть створити лише адміністратор і лише коли не йде синхронізація.
// Повертає { game: { id } }
export async function createGame(req, res) {
  const { coverUrl, genres, platforms, ...fields } = req.body;

  const storedCover = req.file ? await saveCover(req.file.buffer, req.file.ext) : null;

  try {
    const game = await prisma.$transaction(async (tx) => {
      const genreNames = await canonicalNames(tx.genre, genres);
      const platformNames = await canonicalNames(tx.platform, platforms);

      return tx.game.create({
        data: {
          ...fields,
          coverUrl: storedCover ?? coverUrl ?? null,
          isManuallyEdited: true,
          genres: { connectOrCreate: toConnectOrCreate(genreNames) },
          platforms: { connectOrCreate: toConnectOrCreate(platformNames) },
        },
        select: { id: true },
      });
    }, WRITE_TRANSACTION);

    res.status(201).json({ game });
  } catch (error) {
    // Без запису в базі файл нікому не потрібен
    await removeCoverFile(storedCover);
    throw error;
  }
}

// PUT /api/games/:id
// Замінює текстові поля, жанри й платформи. Обкладинка: новий файл замінює поточну,
// coverUrl null прибирає, адреса https ставить зовнішнє посилання, відсутнє поле
// залишає без змін. Гра позначається як змінена вручну лише тоді, коли збереження
// справді змінює поля, які перезаписує синхронізація: збереження форми без змін
// не відключає оновлення гри із зовнішнього сервісу.
// Вже позначена гра лишається позначеною. Повертає { game: { id } }
export async function updateGame(req, res) {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: GAME_NOT_FOUND });

  const { coverUrl, genres, platforms, ...fields } = req.body;

  const existing = await prisma.game.findUnique({
    where: { id },
    select: {
      title: true,
      description: true,
      coverUrl: true,
      releaseDate: true,
      developer: true,
      publisher: true,
      playtime: true,
      genres: { select: { name: true } },
      platforms: { select: { name: true } },
    },
  });
  if (!existing) return res.status(404).json({ error: GAME_NOT_FOUND });

  const changed = changesSyncedFields(existing, req.body, Boolean(req.file));

  const storedCover = req.file ? await saveCover(req.file.buffer, req.file.ext) : null;

  let nextCover = existing.coverUrl;
  if (storedCover) nextCover = storedCover;
  else if (coverUrl !== undefined) nextCover = coverUrl;

  try {
    await prisma.$transaction(async (tx) => {
      const genreNames = await canonicalNames(tx.genre, genres);
      const platformNames = await canonicalNames(tx.platform, platforms);

      // Спочатку очищаємо жанри й платформи, потім підключаємо актуальні
      await tx.game.update({
        where: { id },
        data: {
          ...fields,
          coverUrl: nextCover,
          ...(changed ? { isManuallyEdited: true } : {}),
          genres: { set: [] },
          platforms: { set: [] },
        },
      });
      await tx.game.update({
        where: { id },
        data: {
          genres: { connectOrCreate: toConnectOrCreate(genreNames) },
          platforms: { connectOrCreate: toConnectOrCreate(platformNames) },
        },
      });

      await removeUnusedLabels(tx);
    }, WRITE_TRANSACTION);
  } catch (error) {
    await removeCoverFile(storedCover);
    // P2025: гру видалили між перевіркою та записом
    if (error.code === 'P2025') return res.status(404).json({ error: GAME_NOT_FOUND });
    throw error;
  }

  if (nextCover !== existing.coverUrl) await removeCoverFile(existing.coverUrl);

  res.json({ game: { id } });
}

// DELETE /api/games/:id
// Видаляє гру разом з оцінками, коментарями та записами бібліотек (каскадом).
// Гра із зовнішнього сервісу потрапляє до списку виключень, щоб синхронізація
// не додала її знову
export async function deleteGame(req, res) {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: GAME_NOT_FOUND });

  const existing = await prisma.game.findUnique({
    where: { id },
    select: { externalId: true, coverUrl: true },
  });
  if (!existing) return res.status(404).json({ error: GAME_NOT_FOUND });

  const removed = await prisma.$transaction(async (tx) => {
    const result = await tx.game.deleteMany({ where: { id } });
    if (result.count === 0) return false;

    if (existing.externalId !== null) {
      await tx.excludedExternalGame.upsert({
        where: { externalId: existing.externalId },
        create: { externalId: existing.externalId },
        update: {},
      });
    }

    // Теги користувачів існують, поки їх використовує хоча б один запис бібліотеки
    await tx.tag.deleteMany({ where: { entries: { none: {} } } });
    await removeUnusedLabels(tx);
    return true;
  }, WRITE_TRANSACTION);

  if (!removed) return res.status(404).json({ error: GAME_NOT_FOUND });

  await removeCoverFile(existing.coverUrl);
  res.status(204).end();
}