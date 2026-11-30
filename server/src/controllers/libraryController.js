import { prisma } from '../db.js';
import { parseId } from '../utils/parseId.js';
import { fromHalfPoints } from '../utils/ratingScale.js';
import { buildRecommendations } from '../services/recommendationService.js';

// Скільки записів бібліотеки віддається за один запит
const MAX_ENTRIES = 2000;

const GAME_NOT_FOUND = 'Game not found';
const NOT_IN_LIBRARY = 'Game is not in your library';
const ALREADY_IN_LIBRARY = 'Game is already in your library';

// Поля запису бібліотеки, які потрібні клієнту: статус, теги та дані гри для рядка таблиці.
// Оцінка гри поточним користувачем береться разом із грою
const entrySelect = (userId) => ({
  id: true,
  status: true,
  addedAt: true,
  tags: { select: { id: true, name: true }, orderBy: { name: 'asc' } },
  game: {
    select: {
      id: true,
      title: true,
      coverUrl: true,
      releaseDate: true,
      rating: true,
      genres: { select: { name: true } },
      ratings: { where: { userId }, select: { value: true }, take: 1 },
    },
  },
});

// Переносить оцінку користувача з гри на сам запис як myRating в балах.
// Для гри без оцінки myRating дорівнює null
function toEntry(entry) {
  if (!entry) return null;

  const { ratings, ...game } = entry.game;
  const myRating = ratings.length > 0 ? fromHalfPoints(ratings[0].value) : null;

  return { ...entry, game, myRating };
}

const entryKey = (userId, gameId) => ({ userId_gameId: { userId, gameId } });

// Створює відсутні теги користувача й повертає їх у вигляді [{ id }] для підключення до запису
async function ensureTags(tx, userId, names) {
  const connections = [];

  for (const name of names) {
    const tag = await tx.tag.upsert({
      where: { userId_name: { userId, name } },
      create: { userId, name },
      update: {},
      select: { id: true },
    });
    connections.push({ id: tag.id });
  }

  return connections;
}

// Теги існують лише поки їх використовує хоча б один запис,
// тому після змін невикористані видаляються
function removeUnusedTags(tx, userId) {
  return tx.tag.deleteMany({ where: { userId, entries: { none: {} } } });
}

// GET /api/library
// Уся бібліотека користувача, нові записи першими. Фільтрація виконується на клієнті
export async function listLibrary(req, res) {
  const userId = req.user.id;

  const rows = await prisma.libraryEntry.findMany({
    where: { userId },
    orderBy: [{ addedAt: 'desc' }, { id: 'desc' }],
    take: MAX_ENTRIES,
    select: entrySelect(userId),
  });

  res.json({ items: rows.map(toEntry) });
}

// GET /api/library/ids
// Номери ігор бібліотеки. Потрібні каталогу, щоб показати, які ігри вже додані
export async function listLibraryIds(req, res) {
  const rows = await prisma.libraryEntry.findMany({
    where: { userId: req.user.id },
    select: { gameId: true },
  });

  res.json({ gameIds: rows.map((row) => row.gameId) });
}

// GET /api/library/recommendations
// Персональні рекомендації за вмістом бібліотеки: { items, libraryEmpty }
export async function getRecommendations(req, res) {
  res.json(await buildRecommendations(req.user.id));
}

// GET /api/library/:gameId
// Запис користувача для гри (null, якщо гри немає в бібліотеці)
// і назви всіх його тегів для підказок
export async function getEntry(req, res) {
  const gameId = parseId(req.params.gameId);
  if (gameId === null) return res.status(404).json({ error: GAME_NOT_FOUND });

  const userId = req.user.id;

  const [entry, tags] = await Promise.all([
    prisma.libraryEntry.findUnique({
      where: entryKey(userId, gameId),
      select: entrySelect(userId),
    }),
    prisma.tag.findMany({ where: { userId }, orderBy: { name: 'asc' }, select: { name: true } }),
  ]);

  res.json({ entry: toEntry(entry), tags: tags.map((tag) => tag.name) });
}

// POST /api/library
// Дані вже перевірені в validateNewEntry. Лише створює запис:
// якщо гра вже є в бібліотеці, відповідає 409 і нічого не змінює
export async function createEntry(req, res) {
  const userId = req.user.id;
  const { gameId, status, tags } = req.body;

  const game = await prisma.game.findUnique({ where: { id: gameId }, select: { id: true } });
  if (!game) return res.status(404).json({ error: GAME_NOT_FOUND });

  try {
    const entry = await prisma.$transaction(async (tx) => {
      const existing = await tx.libraryEntry.findUnique({
        where: entryKey(userId, gameId),
        select: { id: true },
      });
      if (existing) return null;

      const connections = await ensureTags(tx, userId, tags);
      return tx.libraryEntry.create({
        data: { userId, gameId, status, tags: { connect: connections } },
        select: entrySelect(userId),
      });
    });

    if (!entry) return res.status(409).json({ error: ALREADY_IN_LIBRARY });
    res.status(201).json({ entry: toEntry(entry) });
  } catch (error) {
    // P2002: два однакові запити прийшли одночасно. P2003: гру видалили під час запиту
    if (error.code === 'P2002') return res.status(409).json({ error: ALREADY_IN_LIBRARY });
    if (error.code === 'P2003') return res.status(404).json({ error: GAME_NOT_FOUND });
    throw error;
  }
}

// PUT /api/library/:gameId
// Дані вже перевірені в validateEntryUpdate. Замінює статус і весь список тегів запису
export async function updateEntry(req, res) {
  const gameId = parseId(req.params.gameId);
  if (gameId === null) return res.status(404).json({ error: NOT_IN_LIBRARY });

  const userId = req.user.id;
  const { status, tags } = req.body;

  const entry = await prisma.$transaction(async (tx) => {
    const existing = await tx.libraryEntry.findUnique({
      where: entryKey(userId, gameId),
      select: { id: true },
    });
    if (!existing) return null;

    const connections = await ensureTags(tx, userId, tags);
    const updated = await tx.libraryEntry.update({
      where: { id: existing.id },
      data: { status, tags: { set: connections } },
      select: entrySelect(userId),
    });

    await removeUnusedTags(tx, userId);
    return updated;
  });

  if (!entry) return res.status(404).json({ error: NOT_IN_LIBRARY });
  res.json({ entry: toEntry(entry) });
}

// DELETE /api/library/:gameId
export async function removeEntry(req, res) {
  const gameId = parseId(req.params.gameId);
  if (gameId === null) return res.status(404).json({ error: NOT_IN_LIBRARY });

  const userId = req.user.id;

  const removed = await prisma.$transaction(async (tx) => {
    const result = await tx.libraryEntry.deleteMany({ where: { userId, gameId } });
    if (result.count === 0) return false;

    await removeUnusedTags(tx, userId);
    return true;
  });

  if (!removed) return res.status(404).json({ error: NOT_IN_LIBRARY });
  res.status(204).end();
}

// PATCH /api/library/tags/:id
// Перейменовує тег у всіх іграх користувача. Назва нового тегу вже очищена у validateTagName
export async function renameTag(req, res) {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Tag not found' });

  const { name } = req.body;

  try {
    const result = await prisma.tag.updateMany({
      where: { id, userId: req.user.id },
      data: { name },
    });

    if (result.count === 0) return res.status(404).json({ error: 'Tag not found' });
    res.json({ tag: { id, name } });
  } catch (error) {
    // P2002: у користувача вже є тег з такою назвою
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'You already have a tag with this name' });
    }
    throw error;
  }
}

// DELETE /api/library/tags/:id
// Видаляє тег з усіх ігор користувача. Зв'язки з записами видаляються разом з тегом
export async function deleteTag(req, res) {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Tag not found' });

  const result = await prisma.tag.deleteMany({ where: { id, userId: req.user.id } });
  if (result.count === 0) return res.status(404).json({ error: 'Tag not found' });

  res.status(204).end();
}