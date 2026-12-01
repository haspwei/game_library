import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { api, bearer, closeDatabase, createGame, createUser, prisma, resetDatabase } from './helpers.js';

let user;
let admin;

beforeEach(async () => {
  await resetDatabase();
  user = await createUser({ username: 'user' });
  admin = await createUser({ username: 'admin', role: 'ADMIN' });
});

afterAll(closeDatabase);

const gameData = { title: 'Manual game', genres: ['Action'], platforms: ['PC'] };

// Дані гри надсилаються формою multipart: JSON лежить у полі data
const createByApi = (token, data = gameData) => {
  const request = api().post('/api/games');
  if (token) request.set(bearer(token));
  return request.field('data', JSON.stringify(data));
};

const lockSync = () => prisma.syncState.upsert({
  where: { id: 1 },
  create: { id: 1, isRunning: true, startedAt: new Date() },
  update: { isRunning: true, startedAt: new Date() },
});

describe('каталог', () => {
  it('показує ігри всім і шукає за частиною назви', async () => {
    await createGame({ title: 'Hades' });
    await createGame({ title: 'Celeste' });

    const all = await api().get('/api/games');
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(2);
    expect(all.body.items).toHaveLength(2);

    const found = await api().get('/api/games').query({ q: 'had' });
    expect(found.body.total).toBe(1);
    expect(found.body.items[0].title).toBe('Hades');
  });

  it('віддає сторінку гри та 404 для неіснуючої', async () => {
    const game = await createGame({ title: 'Hades', developer: 'Supergiant Games' });

    const res = await api().get(`/api/games/${game.id}`);
    expect(res.status).toBe(200);
    expect(res.body.game.title).toBe('Hades');
    expect(res.body.game.genres).toEqual([{ name: 'Action' }]);

    expect((await api().get('/api/games/999999')).status).toBe(404);
    expect((await api().get('/api/games/abc')).status).toBe(404);
  });
});

describe('керування каталогом', () => {
  it('дозволене лише адміністратору', async () => {
    expect((await createByApi(null)).status).toBe(401);
    expect((await createByApi(user.token)).status).toBe(403);

    const created = await createByApi(admin.token);
    expect(created.status).toBe(201);

    const stored = await prisma.game.findUnique({
      where: { id: created.body.game.id },
      include: { genres: true, platforms: true },
    });
    expect(stored.title).toBe('Manual game');
    expect(stored.isManuallyEdited).toBe(true);
    expect(stored.genres.map((genre) => genre.name)).toEqual(['Action']);
    expect(stored.platforms.map((platform) => platform.name)).toEqual(['PC']);
  });

  it('змінює й видаляє гру разом з її записами в бібліотеках', async () => {
    const game = await createGame({ title: 'Old title' });
    await prisma.libraryEntry.create({ data: { userId: user.user.id, gameId: game.id } });

    const updated = await api()
      .put(`/api/games/${game.id}`)
      .set(bearer(admin.token))
      .field('data', JSON.stringify({ ...gameData, title: 'New title' }));
    expect(updated.status).toBe(200);
    expect((await prisma.game.findUnique({ where: { id: game.id } })).title).toBe('New title');

    const removed = await api().delete(`/api/games/${game.id}`).set(bearer(admin.token));
    expect(removed.status).toBe(204);
    expect(await prisma.game.count()).toBe(0);
    expect(await prisma.libraryEntry.count()).toBe(0);
  });

  it('заблоковане, поки йде синхронізація, а каталог при цьому читається', async () => {
    const game = await createGame({ title: 'Hades' });
    await lockSync();

    const create = await createByApi(admin.token);
    const update = await api().put(`/api/games/${game.id}`).set(bearer(admin.token)).field('data', JSON.stringify(gameData));
    const remove = await api().delete(`/api/games/${game.id}`).set(bearer(admin.token));
    const read = await api().get('/api/games');

    expect(create.status).toBe(423);
    expect(update.status).toBe(423);
    expect(remove.status).toBe(423);
    expect(read.status).toBe(200);
    expect(await prisma.game.count()).toBe(1);

    await prisma.syncState.update({ where: { id: 1 }, data: { isRunning: false } });
    expect((await createByApi(admin.token)).status).toBe(201);
  });
});