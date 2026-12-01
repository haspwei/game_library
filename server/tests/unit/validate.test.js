import { describe, it, expect, vi } from 'vitest';
import { run } from '../helpers/http.js';

// Значення enum GameStatus збігаються зі схемою бази. Клієнт Prisma для
// модульних тестів не потрібен, тому його підміняємо
vi.mock('@prisma/client', () => ({
  GameStatus: { PLANNED: 'PLANNED', IN_PROGRESS: 'IN_PROGRESS', COMPLETED: 'COMPLETED' },
}));

const {
  validateRegister,
  validateLogin,
  validateForgotPassword,
  validateResetPassword,
  validateProfileUpdate,
  validatePasswordChange,
  validateAccountDelete,
  validateNewEntry,
  validateEntryUpdate,
  validateTagName,
  validateRating,
  validateComment,
} = await import('../../src/middleware/validate.js');

const VALID_TOKEN = 'a1b2c3d4'.repeat(8);

// Перевіряє, що запит відхилено з кодом 400 і без виклику next
function expectRejected(result) {
  expect(result.res.statusCode).toBe(400);
  expect(result.next).not.toHaveBeenCalled();
}

describe('validateRegister', () => {
  const valid = {
    username: '  Nadiya_1 ',
    email: ' User@Mail.COM ',
    password: 'Password123',
    confirmPassword: 'Password123',
  };

  it('очищає дані й передає запит далі', async () => {
    const { req, next } = await run(validateRegister, { body: { ...valid } });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body).toEqual({
      username: 'nadiya_1',
      email: 'user@mail.com',
      password: 'Password123',
    });
  });

  it('приймає нікнейм з кириличними літерами, крапкою і дефісом', async () => {
    const { next } = await run(validateRegister, { body: { ...valid, username: 'Надія.Користувач-1' } });
    expect(next).toHaveBeenCalledOnce();
  });

  it('для порожнього запиту повертає помилки всіх полів', async () => {
    const result = await run(validateRegister, {});

    expectRejected(result);
    expect(result.res.body.error).toBe('Please correct the highlighted fields');
    expect(Object.keys(result.res.body.fields).sort()).toEqual(['email', 'password', 'username']);
  });

  it.each([
    ['ab', /at least 3/],
    ['a'.repeat(31), /at most 30/],
    ['bad name', /letters, digits/],
    ['user@name', /letters, digits/],
  ])('відхиляє нікнейм %s', async (username, message) => {
    const result = await run(validateRegister, { body: { ...valid, username } });

    expectRejected(result);
    expect(result.res.body.fields.username).toMatch(message);
  });

  it.each(['plainaddress', 'a@b', 'a b@c.com', 'a@b.c', '@mail.com'])('відхиляє пошту %s', async (email) => {
    const result = await run(validateRegister, { body: { ...valid, email } });

    expectRejected(result);
    expect(result.res.body.fields.email).toBe('Enter a valid email address');
  });

  it('відхиляє надто довгу пошту', async () => {
    const email = `${'a'.repeat(250)}@b.com`;
    const result = await run(validateRegister, { body: { ...valid, email } });

    expect(result.res.body.fields.email).toBe('Email is too long');
  });

  it('відхиляє слабкий пароль', async () => {
    const result = await run(validateRegister, {
      body: { ...valid, password: 'short1', confirmPassword: 'short1' },
    });

    expectRejected(result);
    expect(result.res.body.fields.password).toMatch(/at least 10/);
  });

  it('відхиляє різні паролі', async () => {
    const result = await run(validateRegister, { body: { ...valid, confirmPassword: 'Password124' } });

    expectRejected(result);
    expect(result.res.body.fields.confirmPassword).toBe('Passwords do not match');
    expect(result.res.body.fields.password).toBeUndefined();
  });

  it('не показує помилку підтвердження, якщо сам пароль слабкий', async () => {
    const result = await run(validateRegister, { body: { ...valid, password: 'weak', confirmPassword: 'other' } });

    expect(result.res.body.fields.password).toBeDefined();
    expect(result.res.body.fields.confirmPassword).toBeUndefined();
  });

  it('не приймає пароль, який не є рядком', async () => {
    const result = await run(validateRegister, { body: { ...valid, password: 1234567890123 } });

    expectRejected(result);
    expect(result.res.body.fields.password).toBeDefined();
  });
});

describe('validateLogin', () => {
  it('нормалізує пошту і не змінює пароль', async () => {
    const { req, next } = await run(validateLogin, { body: { email: ' User@Mail.COM ', password: ' Pass 1 ' } });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body).toEqual({ email: 'user@mail.com', password: ' Pass 1 ' });
  });

  it.each([
    [{ email: '', password: 'x' }],
    [{ email: 'a@b.com', password: '' }],
    [{ email: 5, password: 'x' }],
    [{}],
  ])('відхиляє дані %j', async (body) => {
    const result = await run(validateLogin, { body });

    expectRejected(result);
    expect(result.res.body.error).toBe('Enter your email and password');
  });

  it('відхиляє запит без тіла', async () => {
    expectRejected(await run(validateLogin, {}));
  });
});

describe('validateForgotPassword', () => {
  it('приймає коректну пошту', async () => {
    const { req, next } = await run(validateForgotPassword, { body: { email: ' A@B.org ' } });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body).toEqual({ email: 'a@b.org' });
  });

  it.each(['', 'nope', 'a@b'])('відхиляє пошту "%s"', async (email) => {
    const result = await run(validateForgotPassword, { body: { email } });

    expectRejected(result);
    expect(result.res.body.fields.email).toBeDefined();
  });
});

describe('validateResetPassword', () => {
  const valid = { token: VALID_TOKEN, newPassword: 'Password123', confirmPassword: 'Password123' };

  it('передає далі токен і новий пароль', async () => {
    const { req, next } = await run(validateResetPassword, { body: { ...valid, token: ` ${VALID_TOKEN} ` } });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body).toEqual({ token: VALID_TOKEN, newPassword: 'Password123' });
  });

  it.each(['', 'short', 'A'.repeat(64), 'g'.repeat(64), 'a'.repeat(63)])('відхиляє токен "%s"', async (token) => {
    const result = await run(validateResetPassword, { body: { ...valid, token } });

    expectRejected(result);
    expect(result.res.body.code).toBe('INVALID_RESET_LINK');
  });

  it('помилка токена повертається раніше за помилки пароля', async () => {
    const result = await run(validateResetPassword, { body: { token: 'bad', newPassword: 'x', confirmPassword: 'y' } });

    expect(result.res.body.code).toBe('INVALID_RESET_LINK');
    expect(result.res.body.fields).toBeUndefined();
  });

  it('відхиляє слабкий новий пароль', async () => {
    const result = await run(validateResetPassword, { body: { ...valid, newPassword: 'weak', confirmPassword: 'weak' } });

    expectRejected(result);
    expect(result.res.body.fields.newPassword).toBeDefined();
  });

  it('відхиляє різні паролі', async () => {
    const result = await run(validateResetPassword, { body: { ...valid, confirmPassword: 'Password124' } });

    expectRejected(result);
    expect(result.res.body.fields.confirmPassword).toBe('Passwords do not match');
  });
});

describe('validateProfileUpdate', () => {
  it('нормалізує дані й зберігає поточний пароль', async () => {
    const { req, next } = await run(validateProfileUpdate, {
      body: { username: ' New_Name ', email: 'New@Mail.com', currentPassword: 'Secret12345' },
    });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body).toEqual({ username: 'new_name', email: 'new@mail.com', currentPassword: 'Secret12345' });
  });

  it('поточний пароль не обов\'язковий', async () => {
    const { req, next } = await run(validateProfileUpdate, { body: { username: 'abc', email: 'a@b.com' } });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body.currentPassword).toBe('');
  });

  it('відхиляє некоректні нікнейм і пошту', async () => {
    const result = await run(validateProfileUpdate, { body: { username: 'a', email: 'bad' } });

    expectRejected(result);
    expect(Object.keys(result.res.body.fields).sort()).toEqual(['email', 'username']);
  });
});

describe('validatePasswordChange', () => {
  const valid = { currentPassword: 'Old12345678', newPassword: 'Password123', confirmPassword: 'Password123' };

  it('передає далі поточний і новий пароль', async () => {
    const { req, next } = await run(validatePasswordChange, { body: { ...valid } });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body).toEqual({ currentPassword: 'Old12345678', newPassword: 'Password123' });
  });

  it('вимагає поточний пароль', async () => {
    const result = await run(validatePasswordChange, { body: { ...valid, currentPassword: '' } });

    expectRejected(result);
    expect(result.res.body.fields.currentPassword).toBe('Enter your current password');
  });

  it('відхиляє слабкий новий пароль', async () => {
    const result = await run(validatePasswordChange, { body: { ...valid, newPassword: 'weak', confirmPassword: 'weak' } });

    expect(result.res.body.fields.newPassword).toBeDefined();
  });

  it('відхиляє різні паролі', async () => {
    const result = await run(validatePasswordChange, { body: { ...valid, confirmPassword: 'Password124' } });

    expect(result.res.body.fields.confirmPassword).toBe('Passwords do not match');
  });
});

describe('validateAccountDelete', () => {
  it('приймає непорожній пароль', async () => {
    const { req, next } = await run(validateAccountDelete, { body: { password: 'Secret12345', extra: 1 } });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body).toEqual({ password: 'Secret12345' });
  });

  it.each([{}, { password: '' }, { password: 123 }])('відхиляє дані %j', async (body) => {
    const result = await run(validateAccountDelete, { body });

    expectRejected(result);
    expect(result.res.body.fields.password).toBe('Enter your password to confirm');
  });
});

describe('validateNewEntry', () => {
  it('очищає теги: малі літери, один пробіл, без дублікатів і порожніх', async () => {
    const { req, next } = await run(validateNewEntry, {
      body: { gameId: '5', status: 'PLANNED', tags: [' RPG ', 'rpg', 'Co   Op', '', '   ', 7, null] },
    });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body).toEqual({ gameId: 5, status: 'PLANNED', tags: ['rpg', 'co op'] });
  });

  it('без тегів повертає порожній список', async () => {
    const { req } = await run(validateNewEntry, { body: { gameId: 1, status: 'COMPLETED' } });

    expect(req.body.tags).toEqual([]);
  });

  it.each(['PLANNED', 'IN_PROGRESS', 'COMPLETED'])('приймає статус %s', async (status) => {
    const { next } = await run(validateNewEntry, { body: { gameId: 1, status } });
    expect(next).toHaveBeenCalledOnce();
  });

  it.each(['planned', 'DONE', '', undefined, 1])('відхиляє статус %s', async (status) => {
    const result = await run(validateNewEntry, { body: { gameId: 1, status } });

    expectRejected(result);
    expect(result.res.body.fields.status).toBe('Choose a valid status');
  });

  it.each([undefined, 0, '0', -1, 'abc', 1.5])('відхиляє gameId %s', async (gameId) => {
    const result = await run(validateNewEntry, { body: { gameId, status: 'PLANNED' } });

    expectRejected(result);
    expect(result.res.body.fields.gameId).toBe('Choose a game');
  });

  it('відхиляє теги, які не є списком', async () => {
    const result = await run(validateNewEntry, { body: { gameId: 1, status: 'PLANNED', tags: 'rpg' } });

    expect(result.res.body.fields.tags).toBe('Tags must be a list');
  });

  it('приймає тег довжиною 30 символів і відхиляє довжиною 31', async () => {
    const ok = await run(validateNewEntry, { body: { gameId: 1, status: 'PLANNED', tags: ['a'.repeat(30)] } });
    const bad = await run(validateNewEntry, { body: { gameId: 1, status: 'PLANNED', tags: ['a'.repeat(31)] } });

    expect(ok.next).toHaveBeenCalledOnce();
    expect(bad.res.body.fields.tags).toMatch(/at most 30/);
  });

  it('приймає 10 тегів і відхиляє 11', async () => {
    const makeTags = (count) => Array.from({ length: count }, (_, i) => `tag${i}`);

    const ok = await run(validateNewEntry, { body: { gameId: 1, status: 'PLANNED', tags: makeTags(10) } });
    const bad = await run(validateNewEntry, { body: { gameId: 1, status: 'PLANNED', tags: makeTags(11) } });

    expect(ok.next).toHaveBeenCalledOnce();
    expect(bad.res.body.fields.tags).toMatch(/at most 10/);
  });

  it('дублікати не враховуються в ліміті тегів', async () => {
    const tags = Array.from({ length: 15 }, () => 'same');
    const { req, next } = await run(validateNewEntry, { body: { gameId: 1, status: 'PLANNED', tags } });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body.tags).toEqual(['same']);
  });
});

describe('validateEntryUpdate', () => {
  it('повертає статус і очищені теги без gameId', async () => {
    const { req, next } = await run(validateEntryUpdate, {
      body: { gameId: 99, status: 'IN_PROGRESS', tags: ['Fav'] },
    });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body).toEqual({ status: 'IN_PROGRESS', tags: ['fav'] });
  });

  it('відхиляє некоректний статус', async () => {
    const result = await run(validateEntryUpdate, { body: { status: 'nope' } });

    expectRejected(result);
    expect(result.res.body.fields.status).toBeDefined();
  });

  it('відхиляє запит без тіла', async () => {
    expectRejected(await run(validateEntryUpdate, {}));
  });
});

describe('validateTagName', () => {
  it('нормалізує назву тегу', async () => {
    const { req, next } = await run(validateTagName, { body: { name: '  Co   Op ' } });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body).toEqual({ name: 'co op' });
  });

  it.each([{}, { name: '' }, { name: '   ' }, { name: 5 }])('відхиляє порожню назву %j', async (body) => {
    const result = await run(validateTagName, { body });

    expectRejected(result);
    expect(result.res.body.error).toBe('Enter a tag name');
  });

  it('відхиляє назву довшу за 30 символів', async () => {
    const result = await run(validateTagName, { body: { name: 'a'.repeat(31) } });

    expectRejected(result);
    expect(result.res.body.error).toMatch(/at most 30/);
  });
});

describe('validateRating', () => {
  it.each([0.5, 5, 7.5, 10])('приймає оцінку %s', async (value) => {
    const { req, next } = await run(validateRating, { body: { value, extra: true } });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body).toEqual({ value });
  });

  it.each([0, 0.25, 10.5, -1, '7.5', null, undefined, NaN])('відхиляє оцінку %s', async (value) => {
    const result = await run(validateRating, { body: { value } });

    expectRejected(result);
    expect(result.res.body.error).toBe('Rating must be from 0.5 to 10 in steps of 0.5');
  });
});

describe('validateComment', () => {
  it('прибирає пробіли на краях', async () => {
    const { req, next } = await run(validateComment, { body: { text: '  Hello  ' } });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body).toEqual({ text: 'Hello' });
  });

  it('приводить переноси рядків до одного вигляду і обмежує порожні рядки', async () => {
    const { req } = await run(validateComment, { body: { text: 'a\r\nb\r\n\r\n\r\nc' } });

    expect(req.body.text).toBe('a\nb\n\nc');
  });

  it('прибирає керівні символи, зокрема нульовий', async () => {
    const { req } = await run(validateComment, { body: { text: 'a\u0000b\u0007c' } });

    expect(req.body.text).toBe('abc');
  });

  it.each([{}, { text: '' }, { text: '   ' }, { text: '\u0000\u0001' }, { text: 42 }])(
    'відхиляє порожній коментар %j',
    async (body) => {
      const result = await run(validateComment, { body });

      expectRejected(result);
      expect(result.res.body.error).toBe('Write a comment first');
    },
  );

  it('приймає коментар із 1000 символів і відхиляє із 1001', async () => {
    const ok = await run(validateComment, { body: { text: 'a'.repeat(1000) } });
    const bad = await run(validateComment, { body: { text: 'a'.repeat(1001) } });

    expect(ok.next).toHaveBeenCalledOnce();
    expectRejected(bad);
    expect(bad.res.body.error).toMatch(/at most 1000/);
  });
});