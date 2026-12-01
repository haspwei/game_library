import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { api, bearer, closeDatabase, createGame, createUser, resetDatabase } from './helpers.js';

let alice;
let bob;
let game;

beforeEach(async () => {
  await resetDatabase();
  alice = await createUser({ username: 'alice' });
  bob = await createUser({ username: 'bob' });
  game = await createGame({ title: 'Hades' });
});

afterAll(closeDatabase);

const addToLibrary = (token, body) => api().post('/api/library').set(bearer(token)).send(body);

describe('бібліотека', () => {
  it('доступна лише авторизованим користувачам', async () => {
    expect((await api().get('/api/library')).status).toBe(401);
    expect((await api().post('/api/library').send({ gameId: game.id, status: 'PLANNED' })).status).toBe(401);
  });

  it('додає гру з тегами, не дозволяє дубль і не знає вигаданої гри', async () => {
    const created = await addToLibrary(alice.token, { gameId: game.id, status: 'PLANNED', tags: ['RPG', 'Co op'] });

    expect(created.status).toBe(201);
    expect(created.body.entry.status).toBe('PLANNED');
    expect(created.body.entry.game.id).toBe(game.id);
    expect(created.body.entry.tags.map((tag) => tag.name)).toEqual(['co op', 'rpg']);

    const duplicate = await addToLibrary(alice.token, { gameId: game.id, status: 'COMPLETED' });
    expect(duplicate.status).toBe(409);

    const missing = await addToLibrary(alice.token, { gameId: 999999, status: 'PLANNED' });
    expect(missing.status).toBe(404);
  });

  it('змінює статус і теги, а невикористаний тег зникає', async () => {
    await addToLibrary(alice.token, { gameId: game.id, status: 'PLANNED', tags: ['rpg', 'co op'] });

    const updated = await api()
      .put(`/api/library/${game.id}`)
      .set(bearer(alice.token))
      .send({ status: 'COMPLETED', tags: ['rpg'] });

    expect(updated.status).toBe(200);
    expect(updated.body.entry.status).toBe('COMPLETED');

    const entry = await api().get(`/api/library/${game.id}`).set(bearer(alice.token));
    expect(entry.body.entry.tags.map((tag) => tag.name)).toEqual(['rpg']);
    expect(entry.body.tags).toEqual(['rpg']);
  });

  it('кожен користувач бачить лише свою бібліотеку', async () => {
    await addToLibrary(alice.token, { gameId: game.id, status: 'PLANNED' });

    const own = await api().get('/api/library').set(bearer(alice.token));
    const foreign = await api().get('/api/library').set(bearer(bob.token));
    const foreignEntry = await api().get(`/api/library/${game.id}`).set(bearer(bob.token));

    expect(own.body.items).toHaveLength(1);
    expect(foreign.body.items).toHaveLength(0);
    expect(foreignEntry.body.entry).toBeNull();
  });

  it('видаляє гру з бібліотеки, а повторне видалення дає 404', async () => {
    await addToLibrary(alice.token, { gameId: game.id, status: 'PLANNED' });

    const removed = await api().delete(`/api/library/${game.id}`).set(bearer(alice.token));
    const again = await api().delete(`/api/library/${game.id}`).set(bearer(alice.token));
    const list = await api().get('/api/library').set(bearer(alice.token));

    expect(removed.status).toBe(204);
    expect(again.status).toBe(404);
    expect(list.body.items).toHaveLength(0);
  });

  it('для порожньої бібліотеки рекомендацій немає, і це позначено', async () => {
    const res = await api().get('/api/library/recommendations').set(bearer(alice.token));

    expect(res.status).toBe(200);
    expect(res.body.libraryEmpty).toBe(true);
    expect(res.body.items).toEqual([]);
  });
});