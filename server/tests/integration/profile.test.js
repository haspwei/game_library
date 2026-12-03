import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { api, bearer, closeDatabase, createGame, createUser, prisma, resetDatabase } from './helpers.js';

let alice;

beforeEach(async () => {
  await resetDatabase();
  alice = await createUser({ username: 'alice' });
  // Другий користувач потрібен, щоб перевірити зайняті нікнейм і пошту
  await createUser({ username: 'bob' });
});

afterAll(closeDatabase);

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const updateProfile = (token, body) => api().patch('/api/profile').set(bearer(token)).send(body);

const changePassword = (token, body) => api().put('/api/profile/password').set(bearer(token)).send(body);

const deleteAccount = (token, password) => api().delete('/api/profile').set(bearer(token)).send({ password });

describe('профіль', () => {
  it('потребує авторизації', async () => {
    const res = await api().patch('/api/profile').send({ username: 'alice', email: 'alice@example.com' });
    expect(res.status).toBe(401);
  });

  it('змінює нікнейм без пароля і відхиляє нікнейм, який уже зайнятий', async () => {
    const changed = await updateProfile(alice.token, { username: 'Newname', email: 'alice@example.com' });
    expect(changed.status).toBe(200);
    expect(changed.body.user.username).toBe('newname');

    const taken = await updateProfile(alice.token, { username: 'bob', email: 'alice@example.com' });
    expect(taken.status).toBe(409);
    expect(taken.body.fields.username).toBeDefined();
  });

  it('змінює пошту лише з правильним поточним паролем', async () => {
    const withoutPassword = await updateProfile(alice.token, { username: 'alice', email: 'new@example.com' });
    expect(withoutPassword.status).toBe(400);
    expect(withoutPassword.body.fields.currentPassword).toBeDefined();

    const wrongPassword = await updateProfile(alice.token, {
      username: 'alice',
      email: 'new@example.com',
      currentPassword: 'Wrong12345',
    });
    expect(wrongPassword.status).toBe(400);
    expect(wrongPassword.body.fields.currentPassword).toBe('Incorrect password');

    const takenEmail = await updateProfile(alice.token, {
      username: 'alice',
      email: 'bob@example.com',
      currentPassword: alice.password,
    });
    expect(takenEmail.status).toBe(409);
    expect(takenEmail.body.fields.email).toBeDefined();

    const changed = await updateProfile(alice.token, {
      username: 'alice',
      email: 'new@example.com',
      currentPassword: alice.password,
    });
    expect(changed.status).toBe(200);
    expect(changed.body.user.email).toBe('new@example.com');
  });

  it('змінює пароль, після чого старий токен перестає діяти', async () => {
    const newPassword = 'NewPassword12345';

    // Токен перевіряється з точністю до секунди, тому пароль змінюється в наступну секунду
    await pause(1100);

    const changed = await changePassword(alice.token, {
      currentPassword: alice.password,
      newPassword,
      confirmPassword: newPassword,
    });
    expect(changed.status).toBe(200);

    expect((await api().get('/api/auth/me').set(bearer(alice.token))).status).toBe(401);
    expect((await api().get('/api/auth/me').set(bearer(changed.body.token))).status).toBe(200);

    const login = await api().post('/api/auth/login').send({ email: 'alice@example.com', password: newPassword });
    expect(login.status).toBe(200);
  });

  it('не змінює пароль при неправильному поточному або при такому самому новому', async () => {
    const wrongCurrent = await changePassword(alice.token, {
      currentPassword: 'Wrong12345',
      newPassword: 'NewPassword12345',
      confirmPassword: 'NewPassword12345',
    });
    expect(wrongCurrent.status).toBe(400);
    expect(wrongCurrent.body.fields.currentPassword).toBe('Incorrect password');

    const samePassword = await changePassword(alice.token, {
      currentPassword: alice.password,
      newPassword: alice.password,
      confirmPassword: alice.password,
    });
    expect(samePassword.status).toBe(400);
    expect(samePassword.body.fields.newPassword).toBeDefined();
  });

  it('видалення фото, якого немає, не дає помилки', async () => {
    const res = await api().delete('/api/profile/avatar').set(bearer(alice.token));

    expect(res.status).toBe(200);
    expect(res.body.user.avatarUrl).toBeNull();
  });
});

describe('видалення акаунта', () => {
  it('потребує пароль, видаляє дані користувача й перераховує рейтинг гри', async () => {
    const game = await createGame({ title: 'Hades', externalRating: 8 });
    await api().put(`/api/games/${game.id}/rating`).set(bearer(alice.token)).send({ value: 10 });
    await prisma.libraryEntry.create({ data: { userId: alice.user.id, gameId: game.id } });

    const wrong = await deleteAccount(alice.token, 'Wrong12345');
    expect(wrong.status).toBe(400);
    expect(wrong.body.fields.password).toBe('Incorrect password');
    expect(await prisma.user.count({ where: { id: alice.user.id } })).toBe(1);

    const removed = await deleteAccount(alice.token, alice.password);
    expect(removed.status).toBe(204);

    expect(await prisma.user.count({ where: { id: alice.user.id } })).toBe(0);
    expect(await prisma.libraryEntry.count()).toBe(0);
    expect(await prisma.rating.count()).toBe(0);

    // Оцінки, якої більше немає, у рейтингу гри лишитись не повинно
    const stored = await prisma.game.findUnique({ where: { id: game.id } });
    expect(stored.rating).toBe(8);

    const login = await api().post('/api/auth/login').send({ email: 'alice@example.com', password: alice.password });
    expect(login.status).toBe(401);
  });

  it('останнього адміністратора видалити не можна', async () => {
    const admin = await createUser({ username: 'admin', role: 'ADMIN' });

    const only = await deleteAccount(admin.token, admin.password);
    expect(only.status).toBe(409);
    expect(await prisma.user.count({ where: { id: admin.user.id } })).toBe(1);

    await createUser({ username: 'admin2', role: 'ADMIN' });

    const withReplacement = await deleteAccount(admin.token, admin.password);
    expect(withReplacement.status).toBe(204);
  });
});