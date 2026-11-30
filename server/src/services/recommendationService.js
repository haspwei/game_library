import { prisma } from '../db.js';
import { fromHalfPoints } from '../utils/ratingScale.js';

// Контентні рекомендації: гра описується вектором жанрів і платформ,
// профіль користувача складається з векторів ігор його бібліотеки,
// кандидати впорядковуються за косинусною подібністю з профілем

// Скільки ігор повертається і з скількох найпопулярніших кандидатів вони вибираються.
// 48 ділиться на 2, 3, 4 і 6, тому останній ряд сітки заповнений за будь-якої кількості колонок
export const RECOMMENDATIONS_COUNT = 48;
const CANDIDATE_POOL = 500;

// Скільки записів бібліотеки враховується при побудові профілю
const MAX_LIBRARY_ENTRIES = 2000;

// Вага ознаки у векторі гри. Жанр важливіший за платформу
const GENRE_WEIGHT = 1;
const PLATFORM_WEIGHT = 0.4;

const GENRE_PREFIX = 'g:';
const PLATFORM_PREFIX = 'p:';

// Вага запису бібліотеки за статусом: заплановані ігри говорять про смак слабше
const STATUS_WEIGHT = { COMPLETED: 1, IN_PROGRESS: 1, PLANNED: 0.6 };

// Оцінка, за якої гра не впливає на профіль: вища підсилює жанри гри, нижча зменшує їхню вагу.
// RATING_SCALE балів оцінки дорівнюють одиниці ваги, тому оцінка 7 дає той самий множник,
// що й гра без оцінки (UNRATED_FACTOR)
const NEUTRAL_RATING = 4;
const RATING_SCALE = 3;
const UNRATED_FACTOR = 1;

// Кожен тег гри збільшує вагу запису на цю частку, враховується не більше MAX_TAGS_COUNTED тегів
const TAG_BONUS = 0.1;
const MAX_TAGS_COUNTED = 3;

// Частка підсумкової оцінки, яку дає рейтинг самої гри. Решту дає подібність до профілю
const QUALITY_SHARE = 0.15;
const UNKNOWN_RATING = 5;

// Скільки жанрів і платформ згадується в поясненні
const REASON_GENRES = 3;
const REASON_PLATFORMS = 2;

// Вектор гри: ключ ознаки і її вага
function buildVector(game) {
  const vector = new Map();
  for (const { name } of game.genres) vector.set(`${GENRE_PREFIX}${name}`, GENRE_WEIGHT);
  for (const { name } of game.platforms) vector.set(`${PLATFORM_PREFIX}${name}`, PLATFORM_WEIGHT);
  return vector;
}

function norm(vector) {
  let sum = 0;
  for (const value of vector.values()) sum += value * value;
  return Math.sqrt(sum);
}

function dot(a, b) {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let sum = 0;
  for (const [key, value] of small) {
    const other = large.get(key);
    if (other !== undefined) sum += value * other;
  }
  return sum;
}

// Косинусна подібність двох векторів з уже відомими довжинами.
// Для нульового вектора повертає 0
function cosine(a, normA, b, normB) {
  if (normA === 0 || normB === 0) return 0;
  return dot(a, b) / (normA * normB);
}

// Вага запису бібліотеки у профілі. Нуль означає, що запис профіль не змінює,
// від'ємне значення означає, що гра не сподобалась
function entryWeight(entry) {
  const rating = entry.game.ratings[0];
  const ratingFactor = rating
    ? (fromHalfPoints(rating.value) - NEUTRAL_RATING) / RATING_SCALE
    : UNRATED_FACTOR;

  const statusWeight = STATUS_WEIGHT[entry.status] ?? 0;
  const tagsCounted = Math.min(entry._count.tags, MAX_TAGS_COUNTED);

  return statusWeight * ratingFactor * (1 + TAG_BONUS * tagsCounted);
}

// Профіль смаків: сума векторів ігор бібліотеки з вагами записів
function buildProfile(items) {
  const profile = new Map();

  for (const item of items) {
    if (item.weight === 0) continue;
    for (const [key, value] of item.vector) {
      profile.set(key, (profile.get(key) ?? 0) + item.weight * value);
    }
  }

  return profile;
}

// Назви ознак із додатною вагою в профілі
function positiveNames(profile, prefix) {
  const names = [];
  for (const [key, value] of profile) {
    if (value > 0 && key.startsWith(prefix)) names.push(key.slice(prefix.length));
  }
  return names;
}

// Ознаки гри, які користувач любить найбільше, від найсильнішої
function topShared(vector, profile, prefix, limit) {
  return [...vector.keys()]
    .filter((key) => key.startsWith(prefix) && (profile.get(key) ?? 0) > 0)
    .sort((a, b) => profile.get(b) - profile.get(a))
    .slice(0, limit)
    .map((key) => key.slice(prefix.length));
}

// Гра з бібліотеки, на яку кандидат схожий найбільше з урахуванням того, наскільки
// користувачу ця гра подобається: подібність множиться на вагу запису.
// Ігри з нульовою або від'ємною вагою не розглядаються
function findBasis(vector, vectorNorm, items) {
  let best = null;
  let bestScore = 0;

  for (const item of items) {
    if (item.weight <= 0) continue;

    const score = cosine(vector, vectorNorm, item.vector, item.norm) * item.weight;
    if (score > bestScore) {
      bestScore = score;
      best = item.game;
    }
  }

  return best ? { id: best.id, title: best.title } : null;
}

// Множник якості: від 1 - QUALITY_SHARE для гри з нульовим рейтингом до 1 для гри з рейтингом 10
function qualityFactor(rating) {
  const value = typeof rating === 'number' ? rating : UNKNOWN_RATING;
  return 1 - QUALITY_SHARE + (QUALITY_SHARE * value) / 10;
}

// Рекомендації для користувача. Повертає { items, libraryEmpty }.
// libraryEmpty дорівнює true, якщо в бібліотеці немає жодної гри.
// Порожній items при непорожній бібліотеці означає, що даних про смаки
// поки замало (наприклад, усі ігри оцінені низько)
export async function buildRecommendations(userId) {
  const entries = await prisma.libraryEntry.findMany({
    where: { userId },
    orderBy: [{ addedAt: 'desc' }, { id: 'desc' }],
    take: MAX_LIBRARY_ENTRIES,
    select: {
      status: true,
      _count: { select: { tags: true } },
      game: {
        select: {
          id: true,
          title: true,
          genres: { select: { name: true } },
          platforms: { select: { name: true } },
          ratings: { where: { userId }, select: { value: true }, take: 1 },
        },
      },
    },
  });

  if (entries.length === 0) return { items: [], libraryEmpty: true };

  const libraryItems = entries.map((entry) => {
    const vector = buildVector(entry.game);
    return {
      game: entry.game,
      vector,
      norm: norm(vector),
      weight: entryWeight(entry),
    };
  });

  const profile = buildProfile(libraryItems);
  const genres = positiveNames(profile, GENRE_PREFIX);
  const platforms = positiveNames(profile, PLATFORM_PREFIX);

  // Кандидатів добираємо за жанрами. Платформи беруться лише якщо жанрів у профілі немає,
  // бо одна платформа підходить майже кожній грі
  const where = { libraryEntries: { none: { userId } } };
  if (genres.length > 0) where.genres = { some: { name: { in: genres } } };
  else if (platforms.length > 0) where.platforms = { some: { name: { in: platforms } } };
  else return { items: [], libraryEmpty: false };

  const candidates = await prisma.game.findMany({
    where,
    orderBy: [{ externalRatingCount: 'desc' }, { id: 'asc' }],
    take: CANDIDATE_POOL,
    select: {
      id: true,
      title: true,
      coverUrl: true,
      releaseDate: true,
      rating: true,
      genres: { select: { name: true } },
      platforms: { select: { name: true } },
    },
  });

  const profileNorm = norm(profile);

  // Сортування стабільне, тому для однакової оцінки зберігається порядок за популярністю
  const ranked = candidates
    .map((game) => {
      const vector = buildVector(game);
      const vectorNorm = norm(vector);
      const similarity = cosine(profile, profileNorm, vector, vectorNorm);
      return { game, vector, vectorNorm, score: similarity * qualityFactor(game.rating) };
    })
    .filter((candidate) => candidate.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, RECOMMENDATIONS_COUNT);

  const items = ranked.map(({ game, vector, vectorNorm }) => ({
    id: game.id,
    title: game.title,
    coverUrl: game.coverUrl,
    releaseDate: game.releaseDate,
    rating: game.rating,
    genres: game.genres,
    platforms: game.platforms,
    reason: {
      genres: topShared(vector, profile, GENRE_PREFIX, REASON_GENRES),
      platforms: topShared(vector, profile, PLATFORM_PREFIX, REASON_PLATFORMS),
      basedOn: findBasis(vector, vectorNorm, libraryItems),
    },
  }));

  return { items, libraryEmpty: false };
}