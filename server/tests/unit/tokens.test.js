import { describe, it, expect } from 'vitest';
import jwt from 'jsonwebtoken';
import config from '../../src/config/index.js';
import {
  createToken,
  readToken,
  createResetToken,
  hashResetToken,
  RESET_TOKEN_LENGTH,
} from '../../src/utils/tokens.js';

const nowInSeconds = () => Math.floor(Date.now() / 1000);

describe('токен входу', () => {
  it('повертає номер користувача й час видачі', () => {
    const token = createToken({ id: 42 });
    const result = readToken(token);

    expect(result.id).toBe(42);
    expect(Number.isInteger(result.issuedAt)).toBe(true);
    expect(Math.abs(result.issuedAt - nowInSeconds())).toBeLessThanOrEqual(5);
  });

  it('відхиляє змінений токен', () => {
    const token = createToken({ id: 1 });
    const broken = token.slice(0, -2) + (token.endsWith('aa') ? 'bb' : 'aa');

    expect(() => readToken(broken)).toThrow();
  });

  it('відхиляє токен, підписаний іншим секретом', () => {
    const foreign = jwt.sign({}, 'another-secret-with-at-least-32-characters', {
      algorithm: 'HS256',
      subject: '1',
    });

    expect(() => readToken(foreign)).toThrow();
  });

  it('відхиляє токен, підписаний іншим алгоритмом', () => {
    const other = jwt.sign({}, config.jwtSecret, { algorithm: 'HS512', subject: '1' });

    expect(() => readToken(other)).toThrow();
  });

  it('відхиляє токен без підпису', () => {
    const unsigned = jwt.sign({}, '', { algorithm: 'none', subject: '1' });

    expect(() => readToken(unsigned)).toThrow();
  });

  it('відхиляє прострочений токен', () => {
    const expired = jwt.sign({ exp: nowInSeconds() - 10 }, config.jwtSecret, {
      algorithm: 'HS256',
      subject: '1',
    });

    expect(() => readToken(expired)).toThrow();
  });

  it('відхиляє токен без номера користувача', () => {
    const noSubject = jwt.sign({}, config.jwtSecret, { algorithm: 'HS256' });

    expect(() => readToken(noSubject)).toThrow('Invalid token');
  });

  it('відхиляє токен з нечисловим номером користувача', () => {
    const wrongSubject = jwt.sign({}, config.jwtSecret, { algorithm: 'HS256', subject: 'abc' });

    expect(() => readToken(wrongSubject)).toThrow('Invalid token');
  });

  it('відхиляє випадковий рядок', () => {
    expect(() => readToken('not-a-token')).toThrow();
  });
});

describe('токен скидання пароля', () => {
  it('має очікувану довжину і складається з шістнадцяткових символів', () => {
    const { token } = createResetToken();

    expect(token).toHaveLength(RESET_TOKEN_LENGTH);
    expect(token).toMatch(/^[0-9a-f]+$/);
  });

  it('хеш відповідає токену', () => {
    const { token, tokenHash } = createResetToken();

    expect(tokenHash).toBe(hashResetToken(token));
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenHash).not.toBe(token);
  });

  it('щоразу створює новий токен', () => {
    expect(createResetToken().token).not.toBe(createResetToken().token);
  });

  it('хеш однакового токена збігається', () => {
    expect(hashResetToken('abc')).toBe(hashResetToken('abc'));
    expect(hashResetToken('abc')).not.toBe(hashResetToken('abd'));
  });
});