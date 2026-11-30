import { prisma } from '../db.js';
import config from '../config/index.js';
import { fromHalfPoints, toHalfPoints } from '../utils/ratingScale.js';

// Вага зовнішнього рейтингу (m з формули)
const WEIGHT = config.ratingWeight;

// Блокує рядок гри до кінця транзакції, щоб одночасні зміни оцінок
// не записали підсумковий рейтинг за застарілими даними.
// Повертає false, якщо гри не існує
export async function lockGame(tx, gameId) {
  const rows = await tx.$queryRaw`SELECT id FROM "Game" WHERE id = ${gameId} FOR UPDATE`;
  return rows.length > 0;
}

// Перераховує підсумковий рейтинг гри з нуля за поточними даними в базі.
// Формула: (m * C + S) / (m + n), де C це зовнішній рейтинг, S сума оцінок
// користувачів у балах, n їхня кількість. Повертає { rating, ratingsCount }
// або null, якщо гри не існує
export async function recalcGameRating(gameId, client = prisma) {
  const game = await client.game.findUnique({
    where: { id: gameId },
    select: { externalRating: true },
  });
  if (!game) return null;

  const agg = await client.rating.aggregate({
    where: { gameId },
    _sum: { value: true },
    _count: { value: true },
  });

  const n = agg._count.value;
  // У базі оцінки лежать у половинках балу, сума переводиться в бали
  const sum = fromHalfPoints(agg._sum.value ?? 0);
  const ext = game.externalRating;

  let rating = null;
  if (ext != null && n > 0) rating = (WEIGHT * ext + sum) / (WEIGHT + n);
  else if (ext != null) rating = ext;
  else if (n > 0) rating = sum / n;

  const rounded = rating == null ? null : Math.round(rating * 100) / 100;

  await client.game.update({
    where: { id: gameId },
    data: { rating: rounded },
  });

  return { rating: rounded, ratingsCount: n };
}

// Зберігає оцінку користувача в балах (створює або замінює) і перераховує
// рейтинг гри. Повертає { rating, ratingsCount } або null, якщо гри не існує
export function saveUserRating(userId, gameId, points) {
  const value = toHalfPoints(points);

  return prisma.$transaction(async (tx) => {
    if (!(await lockGame(tx, gameId))) return null;

    await tx.rating.upsert({
      where: { userId_gameId: { userId, gameId } },
      create: { userId, gameId, value },
      update: { value },
    });

    return recalcGameRating(gameId, tx);
  });
}

// Прибирає оцінку користувача і перераховує рейтинг гри.
// Якщо оцінки не було, результат той самий. Повертає null, якщо гри не існує
export function deleteUserRating(userId, gameId) {
  return prisma.$transaction(async (tx) => {
    if (!(await lockGame(tx, gameId))) return null;

    await tx.rating.deleteMany({ where: { userId, gameId } });

    return recalcGameRating(gameId, tx);
  });
}