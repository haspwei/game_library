import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { api, bearer, closeDatabase, createGame, createUser, prisma, resetDatabase } from './helpers.js';

let alice;
let bob;
let admin;
let game;

beforeEach(async () => {
  await resetDatabase();
  alice = await createUser({ username: 'alice' });
  bob = await createUser({ username: 'bob' });
  admin = await createUser({ username: 'admin', role: 'ADMIN' });
  // Зовнішній рейтинг 8 і вага 50: підсумок рахується за формулою (50 * 8 + сума оцінок) / (50 + кількість)
  game = await createGame({ title: 'Hades', externalRating: 8 });
});

afterAll(closeDatabase);

const rate = (token, gameId, value) =>
  api().put(`/api/games/${gameId}/rating`).set(bearer(token)).send({ value });

const comment = (token, gameId, text) =>
  api().post(`/api/games/${gameId}/comments`).set(bearer(token)).send({ text });

describe('оцінки', () => {
  it('потребують авторизації', async () => {
    const res = await api().put(`/api/games/${game.id}/rating`).send({ value: 5 });
    expect(res.status).toBe(401);
  });

  it('перераховують рейтинг гри при додаванні, зміні й видаленні оцінки', async () => {
    const first = await rate(alice.token, game.id, 10);
    expect(first.status).toBe(200);
    expect(first.body.game).toEqual({ rating: 8.04, ratingsCount: 1 });

    const second = await rate(bob.token, game.id, 6);
    expect(second.body.game).toEqual({ rating: 8, ratingsCount: 2 });

    const removed = await api().delete(`/api/games/${game.id}/rating`).set(bearer(alice.token));
    expect(removed.status).toBe(200);
    expect(removed.body.game).toEqual({ rating: 7.96, ratingsCount: 1 });

    const stored = await prisma.game.findUnique({ where: { id: game.id } });
    expect(stored.rating).toBe(7.96);

    const mine = await api().get(`/api/games/${game.id}/rating`).set(bearer(alice.token));
    expect(mine.body.value).toBeNull();
  });

  it('відхиляють значення поза шкалою та оцінку неіснуючої гри', async () => {
    expect((await rate(alice.token, game.id, 11)).status).toBe(400);
    expect((await rate(alice.token, game.id, 0.3)).status).toBe(400);
    expect((await rate(alice.token, 999999, 5)).status).toBe(404);
  });
});

describe('коментарі', () => {
  it('додаються авторизованим користувачем і видні всім', async () => {
    const created = await comment(alice.token, game.id, 'Great game');
    expect(created.status).toBe(201);
    expect(created.body.total).toBe(1);
    expect(created.body.comment.user.username).toBe('alice');

    const list = await api().get(`/api/games/${game.id}/comments`);
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(1);
    expect(list.body.items[0].text).toBe('Great game');
    expect(list.body.hasMore).toBe(false);

    const anonymous = await api().post(`/api/games/${game.id}/comments`).send({ text: 'Hello' });
    expect(anonymous.status).toBe(401);
  });

  it('видаляє автор або адміністратор, але не інший користувач', async () => {
    const created = await comment(alice.token, game.id, 'Great game');
    const id = created.body.comment.id;

    const foreign = await api().delete(`/api/comments/${id}`).set(bearer(bob.token));
    expect(foreign.status).toBe(403);

    const byAdmin = await api().delete(`/api/comments/${id}`).set(bearer(admin.token));
    expect(byAdmin.status).toBe(200);
    expect(byAdmin.body.total).toBe(0);

    const second = await comment(bob.token, game.id, 'My comment');
    const byOwner = await api().delete(`/api/comments/${second.body.comment.id}`).set(bearer(bob.token));
    expect(byOwner.status).toBe(200);
  });
});