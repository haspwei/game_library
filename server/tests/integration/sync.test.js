import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import { api, closeDatabase, createGame, prisma, resetDatabase } from './helpers.js';
import { runSync } from '../../src/jobs/syncJob.js';
import { runImport } from '../../src/services/gameImport.js';
import { isSyncRunning } from '../../src/services/syncLock.js';

// Справжній IGDB не викликається: його відповідь задається в кожному тесті
vi.mock('../../src/services/gameImport.js', () => ({
  runImport: vi.fn(),
  removeUnusedLabels: vi.fn(),
}));

beforeEach(async () => {
  vi.resetAllMocks();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  await resetDatabase();
  await prisma.syncState.create({ data: { id: 1 } });
});

afterAll(closeDatabase);

describe('синхронізація з IGDB', () => {
  it('при недоступному IGDB знімає блокування, а каталог працює з наявними даними', async () => {
    runImport.mockRejectedValue(new Error('IGDB is unavailable'));
    await createGame({ title: 'Hades' });

    const outcome = await runSync();

    expect(outcome).toBe('failed');
    expect(await isSyncRunning()).toBe(false);

    const state = await prisma.syncState.findUnique({ where: { id: 1 } });
    expect(state.lastSuccessAt).toBeNull();

    const catalog = await api().get('/api/games');
    expect(catalog.status).toBe(200);
    expect(catalog.body.total).toBe(1);
  });

  it('після успішного запуску запам\'ятовує час і знімає блокування', async () => {
    runImport.mockResolvedValue({ failed: 0 });

    const outcome = await runSync();

    expect(outcome).toBe('done');
    expect(await isSyncRunning()).toBe(false);

    const state = await prisma.syncState.findUnique({ where: { id: 1 } });
    expect(state.lastSuccessAt).not.toBeNull();
  });

  it('не запускається вдруге, поки перша синхронізація ще йде', async () => {
    await prisma.syncState.update({ where: { id: 1 }, data: { isRunning: true, startedAt: new Date() } });

    const outcome = await runSync();

    expect(outcome).toBe('busy');
    expect(runImport).not.toHaveBeenCalled();
  });
});