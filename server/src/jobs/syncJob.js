import cron from 'node-cron';
import config from '../config/index.js';
import { runImport, removeUnusedLabels } from '../services/gameImport.js';
import { acquireSyncLock, getLastSuccess, releaseSyncLock } from '../services/syncLock.js';

const DEFAULT_CRON = '0 3 * * *';

// Запас у часі при відборі змінених ігор, на випадок розбіжності годинників
// сервера та IGDB. Повторна обробка гри нічого не ламає
const OVERLAP_MS = 60 * 60 * 1000;

const log = (message) => console.log(`[sync] ${message}`);

// Запланована задача і ознака того, що цей процес зараз виконує синхронізацію
let task = null;
let active = false;

// Один запуск синхронізації. Повертає 'done' (успіх), 'partial' (частину ігор
// не вдалося зберегти), 'failed' (IGDB недоступний або запит завершився помилкою)
// або 'busy' (синхронізація вже йде або в базі немає рядка SyncState).
// Помилки не викидаються: недоступність IGDB лише пишеться в консоль сервера,
// користувачі її не бачать, а каталог продовжує працювати з наявними даними
export async function runSync() {
  if (!(await acquireSyncLock())) {
    log('Skipped: another run is in progress or SyncState is missing (run npm run seed)');
    return 'busy';
  }

  active = true;
  const startedAt = new Date();
  let outcome = 'failed';

  try {
    const lastSuccess = await getLastSuccess();
    const updatedAfter = lastSuccess
      ? Math.floor((lastSuccess.getTime() - OVERLAP_MS) / 1000)
      : null;

    log(
      lastSuccess
        ? `Started, changes since ${lastSuccess.toISOString()}`
        : 'Started, no previous run, taking the full selection'
    );

    const stats = await runImport({
      minRatings: config.syncMinRatings,
      updatedAfter,
      log,
    });
    await removeUnusedLabels();

    outcome = stats.failed === 0 ? 'done' : 'partial';
    log(`Finished: ${JSON.stringify(stats)}`);
  } catch (error) {
    log(`Skipped, IGDB is unavailable or returned an error: ${error.message}`);
  } finally {
    try {
      // Час успіху запам'ятовується лише для повного успіху, інакше наступний
      // запуск візьме ті самі зміни ще раз
      await releaseSyncLock(outcome === 'done' ? startedAt : null);
    } catch (error) {
      console.error('[sync] Could not release the lock', error);
    }
    active = false;
  }

  return outcome;
}

// Запускає планувальник. Розклад і часовий пояс беруться з налаштувань,
// некоректний розклад замінюється стандартним
export function startSyncJob() {
  if (!config.syncEnabled) {
    log('Disabled by SYNC_ENABLED=false');
    return;
  }

  let expression = config.syncCron;
  if (!cron.validate(expression)) {
    console.error(`[sync] Invalid SYNC_CRON "${expression}", using "${DEFAULT_CRON}"`);
    expression = DEFAULT_CRON;
  }

  try {
    task = cron.schedule(
      expression,
      () => {
        runSync().catch((error) => console.error('[sync] Unexpected error', error));
      },
      { timezone: config.syncTimezone }
    );
    log(`Scheduled "${expression}" (${config.syncTimezone})`);
  } catch (error) {
    console.error(`[sync] Could not schedule the job: ${error.message}`);
  }
}

// Зупиняє планувальник при вимкненні сервера. Якщо синхронізація ще йде,
// блокування знімається одразу: інакше воно трималось би до закінчення терміну
// застарівання і адміністратор не міг би редагувати ігри
export async function stopSyncJob() {
  if (task) {
    task.stop();
    task = null;
  }

  if (active) {
    try {
      await releaseSyncLock();
    } catch (error) {
      console.error('[sync] Could not release the lock on shutdown', error);
    }
  }
}