import { prisma } from '../src/db.js';
import { runImport } from '../src/services/gameImport.js';
import { markSyncedAt } from '../src/services/syncLock.js';

// Запуск: npm run import:games -- <кількість ігор> <мінімум оцінок в IGDB>
// Без аргументів імпортується не більше 15000 ігор з мінімумом 5 оцінок.
// Значення мінімуму оцінок має збігатися з SYNC_MIN_RATINGS у .env
const LIMIT = Number(process.argv[2]) || 15000;
const MIN_RATINGS = Number(process.argv[3]) || 5;

const startedAt = new Date();

async function main() {
  const stats = await runImport({ limit: LIMIT, minRatings: MIN_RATINGS, log: console.log });
  console.log('Done', stats);

  // Повний імпорт без помилок стає початком відліку для синхронізації:
  // далі вона бере лише ігри, змінені після цього моменту
  if (!stats.truncated && stats.failed === 0) {
    await markSyncedAt(startedAt);
    console.log('Synchronization baseline is set');
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());