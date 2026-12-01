import { describe, it, expect, vi, beforeEach } from 'vitest';
import { run } from '../helpers/http.js';

// База даних підміняється: тут перевіряється лише логіка обробника
vi.mock('../../src/db.js', () => ({
  prisma: { user: { findUnique: vi.fn() } },
}));

const { prisma } = await import('../../src/db.js');
const { requireAuth } = await import('../../src/middleware/auth.js');
const { createToken } = await import('../../src/utils/tokens.js');

const SESSION_EXPIRED = 'Session expired. Please log in again';

function requestWith(authorization) {
  return { headers: authorization === undefined ? {} : { authorization } };
}

function storedUser(changes = {}) {
  return {
    id: 7,
    username: 'nadiya',
    email: 'nadiya@example.com',
    avatarUrl: null,
    role: 'USER',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    passwordHash: 'hash',
    failedLogins: 0,
    passwordChangedAt: null,
    ...changes,
  };
}

beforeEach(() => {
  prisma.user.findUnique.mockReset();
});

describe('requireAuth: відсутній або неправильний заголовок', () => {
  it.each([
    ['заголовка немає', undefined],
    ['порожній заголовок', ''],
    ['схема не Bearer', 'Basic abc123'],
    ['токен відсутній', 'Bearer'],
    ['токен відсутній з пробілом', 'Bearer '],
  ])('повертає 401, коли %s', async (_name, header) => {
    const { res, next } = await run(requireAuth, requestWith(header));

    expect(res.statusCode).toBe(401);
    expect(res.body.error).toBe('Authentication required');
    expect(next).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });
});

describe('requireAuth: токен', () => {
  it('повертає 401 для недійсного токена', async () => {
    const { res, next } = await run(requireAuth, requestWith('Bearer not-a-token'));

    expect(res.statusCode).toBe(401);
    expect(res.body.error).toBe(SESSION_EXPIRED);
    expect(next).not.toHaveBeenCalled();
  });

  it('повертає 401, якщо користувача вже немає в базі', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    const { res, next } = await run(requireAuth, requestWith(`Bearer ${createToken({ id: 7 })}`));

    expect(res.statusCode).toBe(401);
    expect(res.body.error).toBe(SESSION_EXPIRED);
    expect(next).not.toHaveBeenCalled();
  });

  it('шукає користувача за номером із токена', async () => {
    prisma.user.findUnique.mockResolvedValue(storedUser());

    await run(requireAuth, requestWith(`Bearer ${createToken({ id: 7 })}`));

    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: 7 } });
  });

  it('кладе в req.user лише публічні поля і передає запит далі', async () => {
    prisma.user.findUnique.mockResolvedValue(storedUser());

    const { req, next } = await run(requireAuth, requestWith(`Bearer ${createToken({ id: 7 })}`));

    expect(next).toHaveBeenCalledOnce();
    expect(req.user.id).toBe(7);
    expect(req.user.role).toBe('USER');
    expect(req.user).not.toHaveProperty('passwordHash');
  });

  it('роль береться з бази, а не з токена', async () => {
    prisma.user.findUnique.mockResolvedValue(storedUser({ role: 'ADMIN' }));

    const { req } = await run(requireAuth, requestWith(`Bearer ${createToken({ id: 7 })}`));

    expect(req.user.role).toBe('ADMIN');
  });
});

describe('requireAuth: зміна пароля', () => {
  it('відхиляє токен, виданий до зміни пароля', async () => {
    const token = createToken({ id: 7 });
    prisma.user.findUnique.mockResolvedValue(storedUser({ passwordChangedAt: new Date(Date.now() + 60_000) }));

    const { res, next } = await run(requireAuth, requestWith(`Bearer ${token}`));

    expect(res.statusCode).toBe(401);
    expect(res.body.error).toBe(SESSION_EXPIRED);
    expect(next).not.toHaveBeenCalled();
  });

  it('приймає токен, виданий після зміни пароля', async () => {
    const token = createToken({ id: 7 });
    prisma.user.findUnique.mockResolvedValue(storedUser({ passwordChangedAt: new Date(Date.now() - 60_000) }));

    const { next } = await run(requireAuth, requestWith(`Bearer ${token}`));

    expect(next).toHaveBeenCalledOnce();
  });
});