import { prisma } from '../db.js';
import { parseId } from '../utils/parseId.js';
import { fromHalfPoints } from '../utils/ratingScale.js';
import { deleteUserRating, saveUserRating } from '../services/ratingService.js';

const GAME_NOT_FOUND = 'Game not found';
const COMMENT_NOT_FOUND = 'Comment not found';

// Розмір порції коментарів за замовчуванням і максимальний
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

// Поля коментаря, які потрібні клієнту. Пошта автора не віддається
const commentSelect = {
  id: true,
  text: true,
  createdAt: true,
  user: { select: { id: true, username: true, avatarUrl: true } },
};

// Розмір порції в межах від 1 до MAX_LIMIT. Для некоректного значення DEFAULT_LIMIT
function parseLimit(value) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return DEFAULT_LIMIT;
  return Math.min(Math.max(n, 1), MAX_LIMIT);
}

// GET /api/games/:gameId/rating
// Оцінка поточного користувача для гри в балах (null, якщо він її не ставив)
export async function getMyRating(req, res) {
  const gameId = parseId(req.params.gameId);
  if (gameId === null) return res.status(404).json({ error: GAME_NOT_FOUND });

  const rating = await prisma.rating.findUnique({
    where: { userId_gameId: { userId: req.user.id, gameId } },
    select: { value: true },
  });

  res.json({ value: rating ? fromHalfPoints(rating.value) : null });
}

// PUT /api/games/:gameId/rating
// Значення в балах вже перевірене в validateRating. Створює оцінку або замінює її
// і повертає новий підсумковий рейтинг гри
export async function setRating(req, res) {
  const gameId = parseId(req.params.gameId);
  if (gameId === null) return res.status(404).json({ error: GAME_NOT_FOUND });

  const { value } = req.body;

  try {
    const summary = await saveUserRating(req.user.id, gameId, value);
    if (!summary) return res.status(404).json({ error: GAME_NOT_FOUND });

    res.json({ value, game: summary });
  } catch (error) {
    // P2003: гру видалили між перевіркою та записом
    if (error.code === 'P2003') return res.status(404).json({ error: GAME_NOT_FOUND });
    throw error;
  }
}

// DELETE /api/games/:gameId/rating
// Прибирає оцінку користувача і повертає новий підсумковий рейтинг гри
export async function removeRating(req, res) {
  const gameId = parseId(req.params.gameId);
  if (gameId === null) return res.status(404).json({ error: GAME_NOT_FOUND });

  const summary = await deleteUserRating(req.user.id, gameId);
  if (!summary) return res.status(404).json({ error: GAME_NOT_FOUND });

  res.json({ value: null, game: summary });
}

// GET /api/games/:gameId/comments
// Коментарі гри, нові першими. Параметри: limit (розмір порції) і before
// (id останнього отриманого коментаря, повертаються лише старіші).
// Такий відлік не дублює коментарі, коли хтось додає нові під час перегляду
export async function listComments(req, res) {
  const gameId = parseId(req.params.gameId);
  if (gameId === null) return res.status(404).json({ error: GAME_NOT_FOUND });

  const limit = parseLimit(req.query.limit);
  const before = parseId(req.query.before);

  const where = { gameId };
  if (before !== null) where.id = { lt: before };

  // Береться на один запис більше, щоб дізнатись, чи є наступна порція
  const [total, rows] = await prisma.$transaction([
    prisma.comment.count({ where: { gameId } }),
    prisma.comment.findMany({
      where,
      orderBy: { id: 'desc' },
      take: limit + 1,
      select: commentSelect,
    }),
  ]);

  res.json({ items: rows.slice(0, limit), total, hasMore: rows.length > limit });
}

// POST /api/games/:gameId/comments
// Текст вже перевірений у validateComment
export async function createComment(req, res) {
  const gameId = parseId(req.params.gameId);
  if (gameId === null) return res.status(404).json({ error: GAME_NOT_FOUND });

  try {
    const comment = await prisma.comment.create({
      data: { userId: req.user.id, gameId, text: req.body.text },
      select: commentSelect,
    });
    const total = await prisma.comment.count({ where: { gameId } });

    res.status(201).json({ comment, total });
  } catch (error) {
    // P2003: гри не існує
    if (error.code === 'P2003') return res.status(404).json({ error: GAME_NOT_FOUND });
    throw error;
  }
}

// DELETE /api/comments/:id
// Коментар видаляє його автор або адміністратор. Роль береться з бази в requireAuth
export async function deleteComment(req, res) {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: COMMENT_NOT_FOUND });

  const comment = await prisma.comment.findUnique({
    where: { id },
    select: { userId: true, gameId: true },
  });
  if (!comment) return res.status(404).json({ error: COMMENT_NOT_FOUND });

  const isOwner = comment.userId === req.user.id;
  if (!isOwner && req.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'You cannot delete this comment' });
  }

  await prisma.comment.deleteMany({ where: { id } });
  const total = await prisma.comment.count({ where: { gameId: comment.gameId } });

  res.json({ total });
}