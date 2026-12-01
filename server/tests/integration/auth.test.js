import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import { api, bearer, closeDatabase, createUser, prisma, resetDatabase } from './helpers.js';
import { sendPasswordResetEmail } from '../../src/services/emailService.js';

// Листи не надсилаються: перевіряється лише те, що сервер їх замовив
vi.mock('../../src/services/emailService.js', () => ({
  sendPasswordResetEmail: vi.fn(),
}));

const PASSWORD = 'Password12345';

beforeEach(async () => {
  vi.clearAllMocks();
  sendPasswordResetEmail.mockResolvedValue(undefined);
  await resetDatabase();
});

afterAll(closeDatabase);

describe('реєстрація', () => {
  it('створює акаунт, повертає токен і зберігає лише хеш пароля', async () => {
    const res = await api().post('/api/auth/register').send({
      username: 'Nadiya',
      email: 'Nadiya@Example.com',
      password: PASSWORD,
      confirmPassword: PASSWORD,
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTypeOf('string');
    expect(res.body.user).toMatchObject({ username: 'nadiya', email: 'nadiya@example.com', role: 'USER' });
    expect(res.body.user).not.toHaveProperty('passwordHash');

    const stored = await prisma.user.findUnique({ where: { email: 'nadiya@example.com' } });
    expect(stored.passwordHash).not.toBe(PASSWORD);
  });

  it('не дозволяє зареєструвати пошту, яка вже зайнята', async () => {
    await createUser({ username: 'first', email: 'taken@example.com' });

    const res = await api().post('/api/auth/register').send({
      username: 'second',
      email: 'taken@example.com',
      password: PASSWORD,
      confirmPassword: PASSWORD,
    });

    expect(res.status).toBe(409);
    expect(res.body.fields.email).toBeDefined();
    expect(await prisma.user.count()).toBe(1);
  });

  it('відхиляє слабкий пароль і нічого не створює', async () => {
    const res = await api().post('/api/auth/register').send({
      username: 'weak',
      email: 'weak@example.com',
      password: 'short1',
      confirmPassword: 'short1',
    });

    expect(res.status).toBe(400);
    expect(res.body.fields.password).toBeDefined();
    expect(await prisma.user.count()).toBe(0);
  });
});

describe('вхід', () => {
  it('з правильним паролем повертає токен, який приймає /api/auth/me', async () => {
    const { user, password } = await createUser({ email: 'login@example.com' });

    const login = await api().post('/api/auth/login').send({ email: 'login@example.com', password });
    expect(login.status).toBe(200);

    const me = await api().get('/api/auth/me').set(bearer(login.body.token));
    expect(me.status).toBe(200);
    expect(me.body.user.id).toBe(user.id);
  });

  it('однаково відповідає на неправильний пароль і неіснуючу пошту', async () => {
    await createUser({ email: 'exists@example.com' });

    const wrongPassword = await api().post('/api/auth/login').send({ email: 'exists@example.com', password: 'Wrong12345' });
    const unknownEmail = await api().post('/api/auth/login').send({ email: 'nobody@example.com', password: PASSWORD });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });

  it('блокує вхід після п\'яти невдалих спроб і знімає блокування після закінчення', async () => {
    const { user, password } = await createUser({ email: 'lock@example.com' });
    const wrong = () => api().post('/api/auth/login').send({ email: 'lock@example.com', password: 'Wrong12345' });

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      expect((await wrong()).status).toBe(401);
    }
    expect((await wrong()).status).toBe(429);

    // Поки вхід заблоковано, навіть правильний пароль не приймається
    const blocked = await api().post('/api/auth/login').send({ email: 'lock@example.com', password });
    expect(blocked.status).toBe(429);

    // Закінчення блокування імітується зміною часу в базі
    await prisma.user.update({ where: { id: user.id }, data: { lockedUntil: new Date(Date.now() - 1000) } });

    const allowed = await api().post('/api/auth/login').send({ email: 'lock@example.com', password });
    expect(allowed.status).toBe(200);

    const stored = await prisma.user.findUnique({ where: { id: user.id } });
    expect(stored.failedLoginAttempts).toBe(0);
    expect(stored.lockedUntil).toBeNull();
  });

  it('/api/auth/me не пускає без токена і з неправильним токеном', async () => {
    expect((await api().get('/api/auth/me')).status).toBe(401);
    expect((await api().get('/api/auth/me').set(bearer('not-a-token'))).status).toBe(401);
  });
});

describe('скидання пароля', () => {
  it('посилання з листа змінює пароль один раз', async () => {
    const { password } = await createUser({ email: 'reset@example.com' });

    const forgot = await api().post('/api/auth/forgot-password').send({ email: 'reset@example.com' });
    expect(forgot.status).toBe(200);
    expect(sendPasswordResetEmail).toHaveBeenCalledOnce();

    const { link } = sendPasswordResetEmail.mock.calls[0][0];
    const token = new URL(link).searchParams.get('token');
    const newPassword = 'NewPassword12345';

    const reset = await api().post('/api/auth/reset-password').send({ token, newPassword, confirmPassword: newPassword });
    expect(reset.status).toBe(200);

    const oldLogin = await api().post('/api/auth/login').send({ email: 'reset@example.com', password });
    const newLogin = await api().post('/api/auth/login').send({ email: 'reset@example.com', password: newPassword });
    expect(oldLogin.status).toBe(401);
    expect(newLogin.status).toBe(200);

    const reused = await api().post('/api/auth/reset-password').send({ token, newPassword, confirmPassword: newPassword });
    expect(reused.status).toBe(400);
    expect(reused.body.code).toBe('INVALID_RESET_LINK');
  });

  it('для невідомої пошти відповідь така сама, але лист не надсилається', async () => {
    await createUser({ email: 'known@example.com' });

    const known = await api().post('/api/auth/forgot-password').send({ email: 'known@example.com' });
    const unknown = await api().post('/api/auth/forgot-password').send({ email: 'unknown@example.com' });

    expect(unknown.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    expect(sendPasswordResetEmail).toHaveBeenCalledTimes(1);
  });
});