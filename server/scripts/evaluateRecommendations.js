import { prisma } from '../src/db.js';
import config from '../src/config/index.js';
import {
  buildRecommendations,
  RECOMMENDATIONS_COUNT,
} from '../src/services/recommendationService.js';
import { toHalfPoints } from '../src/utils/ratingScale.js';

// Запуск: npm run evaluate:recs -- <користувачів у кожному експерименті> <seed> [--force]
// Без аргументів береться 1000 користувачів і seed 5.
// Скрипт створює тимчасових користувачів з префіксом evalbot_, рахує метрики
// і видаляє їх. Запускати лише на локальній базі, не на сервері з реальними даними.
const USERS = Number(process.argv[2]) || 1000;
const SEED = Number(process.argv[3]) || 5;
const FORCE = process.argv.includes('--force');

const PREFIX = 'evalbot_';
const LIST_SIZE = RECOMMENDATIONS_COUNT;
const CUTOFFS = [10, LIST_SIZE];

// Експеримент 1: прихований смак за розробником.
// Бібліотека містить ігри одного розробника і кілька випадкових, решта його ігор ховається
const LIKED_COUNT = 8;
const HIDDEN_COUNT = 10;
const NOISE_COUNT = 4;
const MIN_GROUP_SIZE = LIKED_COUNT + HIDDEN_COUNT + 2;

// Експеримент 2: смак за жанрами, нелюбимий жанр і персоналізація
const MIN_GENRE_GAMES = 300;
const PROFILE_LIKED_COUNT = 10;
const PROFILE_DISLIKED_COUNT = 3;
const JACCARD_PAIRS = 1000;

// Гра вважається влучною рекомендацією, якщо вона з улюбленого жанру,
// не з нелюбимого і має рейтинг не нижче цього значення
const MIN_RELEVANT_RATING = 7;

const METHODS = ['algorithm', 'popular', 'random'];
const STATUSES = ['COMPLETED', 'COMPLETED', 'IN_PROGRESS'];

// Генератор випадкових чисел із фіксованим seed, щоб результат відтворювався
function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = createRandom(SEED);

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pick(items) {
  return items[Math.floor(random() * items.length)];
}

// Випадкові елементи без повторів. Якщо унікальних менше, повертає скільки знайшлось
function sample(pool, count, excluded = new Set()) {
  const result = [];
  const used = new Set();
  let attempts = 0;

  while (result.length < count && attempts < count * 50) {
    attempts += 1;
    const item = pool[Math.floor(random() * pool.length)];
    if (item === undefined || excluded.has(item) || used.has(item)) continue;
    used.add(item);
    result.push(item);
  }

  return result;
}

// Оцінка в балах від min до max з кроком 0.5
function randomPoints(min, max) {
  return min + Math.floor(random() * ((max - min) * 2 + 1)) / 2;
}

// Середнє за числовими значеннями, null та інші значення пропускаються
function average(values) {
  const numbers = values.filter((value) => typeof value === 'number');
  if (numbers.length === 0) return 0;
  return numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
}

const percent = (value) => `${(value * 100).toFixed(2)}%`;

function removeTestUsers() {
  return prisma.user.deleteMany({ where: { username: { startsWith: PREFIX } } });
}

// Каталог читається в пам'ять один раз, далі всі вибірки йдуть без запитів до бази
async function loadCatalog() {
  const rows = await prisma.game.findMany({
    select: {
      id: true,
      developer: true,
      rating: true,
      externalRatingCount: true,
      genres: { select: { name: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    developer: row.developer,
    rating: row.rating,
    popularity: row.externalRatingCount,
    genres: row.genres.map((genre) => genre.name),
  }));
}

// Групи ігор одного розробника. Ігри з кількома розробниками не беруться,
// щоб група була чистою
function buildDeveloperGroups(catalog) {
  const groups = new Map();

  for (const game of catalog) {
    const developer = game.developer?.trim();
    if (!developer || developer.includes(',')) continue;
    if (!groups.has(developer)) groups.set(developer, []);
    groups.get(developer).push(game.id);
  }

  return [...groups.entries()]
    .filter(([, ids]) => ids.length >= MIN_GROUP_SIZE)
    .map(([developer, ids]) => ({ developer, ids }));
}

function buildGenreList(catalog) {
  const counts = new Map();
  for (const game of catalog) {
    for (const name of game.genres) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, count]) => count >= MIN_GENRE_GAMES)
    .map(([name]) => name);
}

async function createTestUser(name) {
  return prisma.user.create({
    data: {
      username: `${PREFIX}${name}`,
      email: `${PREFIX}${name}@eval.invalid`,
      passwordHash: 'disabled',
    },
    select: { id: true },
  });
}

// entries: [{ gameId, status, points }], points дорівнює null для гри без оцінки.
// taggedIds: ігри, яким ставиться тег
async function fillLibrary(userId, entries, taggedIds) {
  await prisma.libraryEntry.createMany({
    data: entries.map((entry) => ({ userId, gameId: entry.gameId, status: entry.status })),
  });

  const rated = entries.filter((entry) => entry.points !== null);
  if (rated.length > 0) {
    await prisma.rating.createMany({
      data: rated.map((entry) => ({
        userId,
        gameId: entry.gameId,
        value: toHalfPoints(entry.points),
      })),
    });
  }

  if (taggedIds.length > 0) {
    await prisma.tag.create({
      data: {
        userId,
        name: 'favourite',
        entries: {
          connect: taggedIds.map((gameId) => ({ userId_gameId: { userId, gameId } })),
        },
      },
    });
  }
}

async function algorithmList(userId) {
  const result = await buildRecommendations(userId);
  return result.items.map((item) => item.id);
}

// Еталон без персоналізації: найпопулярніші ігри, яких немає в бібліотеці
function popularList(popularOrder, libraryIds) {
  const list = [];
  for (const id of popularOrder) {
    if (libraryIds.has(id)) continue;
    list.push(id);
    if (list.length === LIST_SIZE) break;
  }
  return list;
}

function randomList(allIds, libraryIds) {
  return sample(allIds, LIST_SIZE, libraryIds);
}

// Метрики пошуку прихованих ігор для одного списку
function rankMetrics(list, hidden) {
  const hiddenSet = new Set(hidden);
  const result = {};

  for (const cutoff of CUTOFFS) {
    const hits = list.slice(0, cutoff).filter((id) => hiddenSet.has(id)).length;
    result[`hit${cutoff}`] = hits > 0 ? 1 : 0;
    result[`recall${cutoff}`] = hits / hidden.length;
  }

  let dcg = 0;
  list.slice(0, LIST_SIZE).forEach((id, index) => {
    if (hiddenSet.has(id)) dcg += 1 / Math.log2(index + 2);
  });

  let ideal = 0;
  for (let i = 0; i < Math.min(hidden.length, LIST_SIZE); i++) ideal += 1 / Math.log2(i + 2);

  result.ndcg = ideal === 0 ? 0 : dcg / ideal;
  return result;
}

async function runHiddenTaste(groups, allIds, popularOrder) {
  const metrics = { algorithm: [], popular: [], random: [] };
  const order = shuffle(groups);

  for (let i = 0; i < USERS; i++) {
    const group = order[i % order.length];
    const ids = shuffle(group.ids);
    const hidden = ids.slice(0, HIDDEN_COUNT);
    const liked = ids.slice(HIDDEN_COUNT, HIDDEN_COUNT + LIKED_COUNT);
    const noise = sample(allIds, NOISE_COUNT, new Set(group.ids));

    const entries = [
      ...liked.map((gameId) => ({
        gameId,
        status: pick(STATUSES),
        points: randomPoints(8, 10),
      })),
      ...noise.map((gameId) => ({ gameId, status: 'PLANNED', points: null })),
    ];
    const tagged = liked.filter(() => random() < 0.5);

    const user = await createTestUser(`a_${i}`);
    await fillLibrary(user.id, entries, tagged);

    const libraryIds = new Set(entries.map((entry) => entry.gameId));
    const lists = {
      algorithm: await algorithmList(user.id),
      popular: popularList(popularOrder, libraryIds),
      random: randomList(allIds, libraryIds),
    };

    for (const method of METHODS) metrics[method].push(rankMetrics(lists[method], hidden));

    if ((i + 1) % 50 === 0) console.log(`Experiment 1: ${i + 1}/${USERS}`);
  }

  return metrics;
}

function printHiddenTaste(metrics) {
  const table = {};
  for (const method of METHODS) {
    const rows = metrics[method];
    const row = {};
    for (const cutoff of CUTOFFS) {
      row[`Hit Rate@${cutoff}`] = percent(average(rows.map((r) => r[`hit${cutoff}`])));
    }
    for (const cutoff of CUTOFFS) {
      row[`Recall@${cutoff}`] = percent(average(rows.map((r) => r[`recall${cutoff}`])));
    }
    row[`NDCG@${LIST_SIZE}`] = average(rows.map((r) => r.ndcg)).toFixed(4);
    table[method] = row;
  }

  console.log(
    `\nExperiment 1: ${HIDDEN_COUNT} hidden games of a developer found in recommendations`
  );
  console.table(table);

  for (const cutoff of CUTOFFS) {
    const key = `hit${cutoff}`;
    const algorithmHit = average(metrics.algorithm.map((r) => r[key]));
    const popularHit = average(metrics.popular.map((r) => r[key]));
    if (popularHit > 0) {
      console.log(
        `Hit Rate@${cutoff}: algorithm is ${(algorithmHit / popularHit).toFixed(2)}x popular`
      );
    }
  }
}

// Метрики одного списку для користувача зі смаком за жанрами.
// Для порожнього списку частки не визначені (null)
function profileMetrics(list, favourite, disliked, byId) {
  const games = list.map((id) => byId.get(id)).filter(Boolean);
  if (games.length === 0) {
    return {
      likedShare: null,
      dislikedShare: null,
      meanRating: null,
      precision10: null,
      precision48: null,
    };
  }

  const share = (predicate) => games.filter(predicate).length / games.length;

  const isRelevant = (game) =>
    game.genres.some((name) => favourite.includes(name)) &&
    !game.genres.includes(disliked) &&
    typeof game.rating === 'number' &&
    game.rating >= MIN_RELEVANT_RATING;

  const precision = (cutoff) => {
    const top = games.slice(0, cutoff);
    return top.length === 0 ? null : top.filter(isRelevant).length / top.length;
  };

  return {
    likedShare: share((game) => game.genres.some((name) => favourite.includes(name))),
    dislikedShare: share((game) => game.genres.includes(disliked)),
    meanRating: average(games.map((game) => game.rating)),
    precision10: precision(10),
    precision48: precision(LIST_SIZE),
  };
}

// Середня подібність списків двох різних користувачів за Жаккаром
function averageJaccard(lists) {
  if (lists.length < 2) return 0;

  let total = 0;
  for (let i = 0; i < JACCARD_PAIRS; i++) {
    const a = Math.floor(random() * lists.length);
    let b = Math.floor(random() * lists.length);
    if (a === b) b = (b + 1) % lists.length;

    const setA = new Set(lists[a]);
    const setB = new Set(lists[b]);
    let common = 0;
    for (const id of setA) if (setB.has(id)) common += 1;

    const union = setA.size + setB.size - common;
    total += union === 0 ? 0 : common / union;
  }

  return total / JACCARD_PAIRS;
}

async function runGenreProfiles(catalog, genreList, allIds, popularOrder, byId) {
  const metrics = { algorithm: [], popular: [], random: [] };
  const allLists = { algorithm: [], popular: [], random: [] };

  for (let i = 0; i < USERS; i++) {
    const favourite = sample(genreList, random() < 0.5 ? 1 : 2);
    const disliked = sample(genreList, 1, new Set(favourite))[0];

    const likedPool = catalog
      .filter(
        (game) =>
          game.genres.some((name) => favourite.includes(name)) && !game.genres.includes(disliked)
      )
      .map((game) => game.id);
    const dislikedPool = catalog
      .filter(
        (game) =>
          game.genres.includes(disliked) && !game.genres.some((name) => favourite.includes(name))
      )
      .map((game) => game.id);

    const liked = sample(likedPool, PROFILE_LIKED_COUNT);
    const unliked = sample(dislikedPool, PROFILE_DISLIKED_COUNT);

    const entries = [
      ...liked.map((gameId) => ({
        gameId,
        status: pick(STATUSES),
        points: randomPoints(8, 10),
      })),
      ...unliked.map((gameId) => ({ gameId, status: 'COMPLETED', points: randomPoints(1, 3) })),
    ];
    const tagged = liked.filter(() => random() < 0.5);

    const user = await createTestUser(`b_${i}`);
    await fillLibrary(user.id, entries, tagged);

    const libraryIds = new Set(entries.map((entry) => entry.gameId));
    const lists = {
      algorithm: await algorithmList(user.id),
      popular: popularList(popularOrder, libraryIds),
      random: randomList(allIds, libraryIds),
    };

    for (const method of METHODS) {
      metrics[method].push(profileMetrics(lists[method], favourite, disliked, byId));
      allLists[method].push(lists[method]);
    }

    if ((i + 1) % 50 === 0) console.log(`Experiment 2: ${i + 1}/${USERS}`);
  }

  return { metrics, allLists };
}

function printGenreProfiles({ metrics, allLists }, catalogSize) {
  const table = {};

  for (const method of METHODS) {
    const rows = metrics[method];
    const covered = new Set(allLists[method].flat());

    table[method] = {
      'Precision@10': percent(average(rows.map((r) => r.precision10))),
      'Precision@48': percent(average(rows.map((r) => r.precision48))),
      'Liked genres share': percent(average(rows.map((r) => r.likedShare))),
      'Disliked genre share': percent(average(rows.map((r) => r.dislikedShare))),
      'Mean game rating': average(rows.map((r) => r.meanRating)).toFixed(2),
      'Lists overlap (Jaccard)': percent(averageJaccard(allLists[method])),
      'Catalog coverage': `${covered.size} of ${catalogSize}`,
      'Empty lists': rows.filter((r) => r.likedShare === null).length,
    };
  }

  console.log(
    `\nExperiment 2: taste by genres, relevant means liked genre, not disliked, rating ${MIN_RELEVANT_RATING}+`
  );
  console.table(table);
}

async function main() {
  if (config.isProduction && !FORCE) {
    throw new Error('Refusing to run with NODE_ENV=production. Use --force if this is intended');
  }

  await removeTestUsers();

  const catalog = await loadCatalog();
  if (catalog.length === 0) throw new Error('The catalog is empty. Import games first');

  const allIds = catalog.map((game) => game.id);
  const byId = new Map(catalog.map((game) => [game.id, game]));
  const popularOrder = [...catalog]
    .sort((a, b) => b.popularity - a.popularity || a.id - b.id)
    .map((game) => game.id);

  const groups = buildDeveloperGroups(catalog);
  const genreList = buildGenreList(catalog);

  console.log(`Games in catalog: ${catalog.length}`);
  console.log(`Developer groups with at least ${MIN_GROUP_SIZE} games: ${groups.length}`);
  console.log(`Genres with at least ${MIN_GENRE_GAMES} games: ${genreList.length}`);
  console.log(`Users per experiment: ${USERS}, seed: ${SEED}, list size: ${LIST_SIZE}`);

  if (groups.length === 0 || genreList.length < 3) {
    throw new Error('Not enough data for the experiments. Lower MIN_GROUP_SIZE or MIN_GENRE_GAMES');
  }

  try {
    const hidden = await runHiddenTaste(groups, allIds, popularOrder);
    printHiddenTaste(hidden);

    const profiles = await runGenreProfiles(catalog, genreList, allIds, popularOrder, byId);
    printGenreProfiles(profiles, catalog.length);
  } finally {
    await removeTestUsers();
  }
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());