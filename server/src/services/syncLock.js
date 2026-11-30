import { prisma } from '../db.js';
import config from '../config/index.js';

// Рядок SyncState завжди один, його створює prisma/seed.js
const STATE_ID = 1;

// Момент, раніше за який розпочате блокування вважається застарілим
function staleBefore() {
  return new Date(Date.now() - config.syncStaleMinutes * 60 * 1000);
}

// Намагається зайняти блокування. Перевірка і запис виконуються одним запитом,
// тому дві синхронізації одночасно не стартують. Повертає true, якщо блокування
// отримано, і false, якщо синхронізація вже йде або рядок стану відсутній
export async function acquireSyncLock() {
  const result = await prisma.syncState.updateMany({
    where: {
      id: STATE_ID,
      OR: [{ isRunning: false }, { startedAt: null }, { startedAt: { lt: staleBefore() } }],
    },
    data: { isRunning: true, startedAt: new Date() },
  });

  return result.count === 1;
}

// Знімає блокування. Викликається після завершення або пропуску синхронізації.
// Якщо передано succeededAt, цей момент запам'ятовується як час останнього успішного запуску
export async function releaseSyncLock(succeededAt = null) {
  const data = { isRunning: false, finishedAt: new Date() };
  if (succeededAt) data.lastSuccessAt = succeededAt;

  await prisma.syncState.updateMany({ where: { id: STATE_ID }, data });
}

// Час початку останнього успішного запуску або null, якщо його ще не було
export async function getLastSuccess() {
  const state = await prisma.syncState.findUnique({
    where: { id: STATE_ID },
    select: { lastSuccessAt: true },
  });

  return state?.lastSuccessAt ?? null;
}

// Запам'ятовує, що каталог актуальний станом на moment. Час лише збільшується:
// якщо в базі вже новіше значення, воно не змінюється
export async function markSyncedAt(moment) {
  await prisma.syncState.updateMany({
    where: {
      id: STATE_ID,
      OR: [{ lastSuccessAt: null }, { lastSuccessAt: { lt: moment } }],
    },
    data: { lastSuccessAt: moment },
  });
}

// Чи йде синхронізація зараз. Застаріле блокування не враховується
export async function isSyncRunning() {
  const state = await prisma.syncState.findUnique({ where: { id: STATE_ID } });

  if (!state || !state.isRunning || !state.startedAt) return false;
  return state.startedAt >= staleBefore();
}