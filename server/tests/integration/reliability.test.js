import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import { api, closeDatabase, createGame, createUser, prisma, resetDatabase } from './helpers.js';
import { createResetToken } from '../../src/utils/tokens.js';
import { sendPasswordResetEmail } from '../../src/services/emailService.js';

// Справжні листи не надсилаються: збій пошти задається в тесті
vi.mock('../../src/services/emailService.js', async (importOriginal) => ({
  ...(await importOriginal()),
  sendPasswordResetEmail: vi.fn(),
}));

beforeEach(async () => {
  await resetDatabase();
});

afterAll(closeDatabase);

const NEW_PASSWORD = 'NewPassword12345';

describe('цілісність даних при одночасних запитах', () => {
  it('рейтинг гри правильний, коли двадцять користувачів оцінюють її одночасно', async () => {
    const externalRating = 8;
    const weight = 50;
    const game = await createGame({ title: 'Hades', externalRating });

    const voters = [];
    for (let i = 0; i < 20; i++) {
      voters.push(await createUser({ username: `voter${i}` }));
    }

    // Оцінки від 1 до 10, кожна двічі
    const values = voters.map((_, i) => 1 + (i % 10));

    const responses = await Promise.all(
      voters.map((voter, i) =>
        api()
          .put(`/api/games/${game.id}/rating`)
          .set({ Authorization: `Bearer ${voter.token}` })
          .send({ value: values[i] })
      )
    );

    expect(responses.every((res) => res.status === 200)).toBe(true);

    const sum = values.reduce((total, value) => total + value, 0);
    const expected = Math.round(((weight * externalRating + sum) / (weight + values.length)) * 100) / 100;

    const stored = await prisma.game.findUnique({ where: { id: game.id } });
    expect(stored.rating).toBe(expected);
    expect(await prisma.rating.count({ where: { gameId: game.id } })).toBe(values.length);
  });

  it('посилання для скидання пароля спрацьовує лише в одного з двох одночасних запитів', async () => {
    const alice = await createUser({ username: 'alice' });
    const { token, tokenHash } = createResetToken();

    await prisma.passwordResetToken.create({
      data: {
        userId: alice.user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });

    const body = { token, newPassword: NEW_PASSWORD, confirmPassword: NEW_PASSWORD };
    const [first, second] = await Promise.all([
      api().post('/api/auth/reset-password').send(body),
      api().post('/api/auth/reset-password').send(body),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 400]);

    const rejected = first.status === 400 ? first : second;
    expect(rejected.body.code).toBe('INVALID_RESET_LINK');

    const login = await api()
      .post('/api/auth/login')
      .send({ email: alice.user.email, password: NEW_PASSWORD });
    expect(login.status).toBe(200);
  });
});

describe('відмовостійкість до збою пошти', () => {
  it('при збої надсилання листа відповідь не змінюється, а токен збережено', async () => {
    const alice = await createUser({ username: 'alice' });
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    sendPasswordResetEmail.mockRejectedValue(new Error('SMTP is unavailable'));

    try {
      const existing = await api().post('/api/auth/forgot-password').send({ email: alice.user.email });
      const unknown = await api().post('/api/auth/forgot-password').send({ email: 'nobody@example.com' });

      expect(existing.status).toBe(200);
      expect(existing.body).toEqual(unknown.body);
      expect(await prisma.passwordResetToken.count({ where: { userId: alice.user.id } })).toBe(1);

      // Збій лише записується в журнал, лист надсилається у фоні
      await vi.waitFor(() => expect(errorLog).toHaveBeenCalled());

      const health = await api().get('/api/health');
      expect(health.status).toBe(200);
    } finally {
      errorLog.mockRestore();
    }
  });
});