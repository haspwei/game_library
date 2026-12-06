import { prisma } from '../db.js';
import { countGames, fetchGamesPage, fetchTimesToBeat, mapIgdbGame } from './igdbClient.js';
import { recalcGameRating } from './ratingService.js';

const PAGE_SIZE = 500;
// Ліміт IGDB: 4 запити на секунду
const PAUSE_BETWEEN_PAGES_MS = 300;

// Найбільша довжина зовнішнього тексту в рядку журналу
const LOG_TEXT_MAX_LENGTH = 300;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Текст із зовнішнього джерела (назва гри, відповідь IGDB) перед записом у журнал:
// керівні символи й переноси рядків стають пробілами, щоб він не міг
// підробити сусідній рядок журналу, а довжина обмежується
function toLogText(value) {
  return (
    String(value ?? '')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001F\u007F\u2028\u2029]/g, ' ')
      .slice(0, LOG_TEXT_MAX_LENGTH)
  );
}

// Кількість ігор з відповіді IGDB має бути невід'ємним цілим числом.
// Інше значення означає некоректну відповідь, і імпорт зупиняється з помилкою
function toCount(value) {
  const count = Number(value);

  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error('IGDB returned an invalid games count');
  }

  return count;
}

// Зберігає одну гру в базі, повертає результат: created, updated, skipped або excluded
export async function saveGame(game) {
  // Гру видалив адміністратор, повторно не додаємо
  const excluded = await prisma.excludedExternalGame.findUnique({
    where: { externalId: game.externalId },
  });
  if (excluded) return 'excluded';

  // Гру змінив адміністратор, не перезаписуємо
  const existing = await prisma.game.findUnique({ where: { externalId: game.externalId } });
  if (existing?.isManuallyEdited) return 'skipped';

  const saved = await prisma.$transaction(
    async (tx) => {
      const g = await tx.game.upsert({
        where: { externalId: game.externalId },
        create: { externalId: game.externalId, ...game.fields },
        update: game.fields,
      });

      // Спочатку очищаємо жанри й платформи, потім підключаємо актуальні
      await tx.game.update({
        where: { id: g.id },
        data: { genres: { set: [] }, platforms: { set: [] } },
      });
      await tx.game.update({
        where: { id: g.id },
        data: {
          genres: {
            connectOrCreate: game.genres.map((name) => ({ where: { name }, create: { name } })),
          },
          platforms: {
            connectOrCreate: game.platforms.map((name) => ({ where: { name }, create: { name } })),
          },
        },
      });

      await tx.screenshot.deleteMany({ where: { gameId: g.id } });
      await tx.screenshot.createMany({
        data: game.screenshots.map((url) => ({ gameId: g.id, url })),
      });

      return g;
    },
    { timeout: 20000 }
  );

  // externalRating міг змінитися, перераховуємо підсумковий рейтинг
  await recalcGameRating(saved.id);

  return existing ? 'updated' : 'created';
}

// Жанри й платформи існують, поки їх має хоча б одна гра,
// інакше в панелі фільтрів лишались би порожні пункти
export async function removeUnusedLabels() {
  await prisma.genre.deleteMany({ where: { games: { none: {} } } });
  await prisma.platform.deleteMany({ where: { games: { none: {} } } });
}

// Час проходження не обов'язковий для імпорту. Якщо запит не вдався, повертає null:
// ігри тоді зберігаються без нього, а вже наявний час у базі не змінюється
async function loadTimes(rawGames) {
  try {
    return await fetchTimesToBeat(rawGames.map((raw) => raw.id));
  } catch (error) {
    console.error('Playtime request failed:', toLogText(error.message));
    return null;
  }
}

// Завантажує з IGDB ігри за умовою відбору і зберігає їх у базі.
// minRatings це мінімум оцінок в IGDB, limit необов'язкова найбільша кількість ігор,
// updatedAfter (секунди) обмежує відбір іграми, зміненими після цього моменту,
// log отримує рядки про хід роботи. Помилка однієї гри не зупиняє імпорт,
// а збій запиту до IGDB перериває його помилкою.
// Повертає лічильники { created, updated, skipped, excluded, failed, total, truncated },
// де truncated дорівнює true, якщо ліміт обрізав відбір і частину ігор не оброблено
export async function runImport({
  minRatings,
  limit = Infinity,
  updatedAfter = null,
  log = () => {},
}) {
  const options = {
    minRatings,
    updatedAfter,
    releasedBefore: Math.floor(Date.now() / 1000),
  };

  const available = toCount(await countGames(options));
  const total = Math.min(limit, available);
  log(`IGDB has ${available} matching games. Processing ${total}.`);

  const stats = {
    created: 0,
    updated: 0,
    skipped: 0,
    excluded: 0,
    failed: 0,
    total,
    truncated: available > total,
  };
  let processed = 0;

  for (let offset = 0; offset < total; offset += PAGE_SIZE) {
    const pageLimit = Math.min(PAGE_SIZE, total - offset);
    const rawGames = await fetchGamesPage(offset, pageLimit, options);
    const times = await loadTimes(rawGames);

    for (const raw of rawGames) {
      try {
        const game = mapIgdbGame(raw);
        // Гра без запису про час лишає поле без змін
        if (times?.has(raw.id)) game.fields.playtime = times.get(raw.id);

        const result = await saveGame(game);
        stats[result]++;
      } catch (error) {
        stats.failed++;
        console.error(`Failed: ${toLogText(raw.name)}`, toLogText(error.message));
      }
      processed++;
    }

    log(`${processed}/${total} done`);
    await sleep(PAUSE_BETWEEN_PAGES_MS);
  }

  return stats;
}