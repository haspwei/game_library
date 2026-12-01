import { describe, it, expect } from 'vitest';
import { checkPasswordStrength, hashPassword, verifyPassword } from '../../src/utils/password.js';

describe('checkPasswordStrength', () => {
  it('приймає пароль з літерами й цифрами довжиною 10 символів', () => {
    expect(checkPasswordStrength('abcdefghi1')).toBeNull();
  });

  it('відхиляє пароль коротший за 10 символів', () => {
    expect(checkPasswordStrength('abcdefgh1')).toMatch(/at least 10/);
  });

  it('відхиляє пароль без цифр', () => {
    expect(checkPasswordStrength('abcdefghijk')).toMatch(/letters and digits/);
  });

  it('відхиляє пароль без літер', () => {
    expect(checkPasswordStrength('1234567890')).toMatch(/letters and digits/);
  });

  it('приймає кириличні літери', () => {
    expect(checkPasswordStrength('пароль12345')).toBeNull();
  });

  it('приймає пароль рівно на межі 72 байти', () => {
    expect(checkPasswordStrength('a1'.repeat(36))).toBeNull();
  });

  it('відхиляє пароль довший за 72 байти', () => {
    expect(checkPasswordStrength('a1'.repeat(37))).toBe('Password is too long');
  });

  it('рахує довжину в байтах, а не в символах', () => {
    const password = 'ї'.repeat(37) + '1';
    expect(password.length).toBeLessThanOrEqual(72);
    expect(checkPasswordStrength(password)).toBe('Password is too long');
  });
});

describe('hashPassword і verifyPassword', () => {
  it('хеш не збігається з паролем', async () => {
    const hash = await hashPassword('Correct1234');
    expect(hash).not.toBe('Correct1234');
  });

  it('правильний пароль проходить перевірку', async () => {
    const hash = await hashPassword('Correct1234');
    expect(await verifyPassword('Correct1234', hash)).toBe(true);
  });

  it('неправильний пароль не проходить перевірку', async () => {
    const hash = await hashPassword('Correct1234');
    expect(await verifyPassword('Wrong12345', hash)).toBe(false);
  });

  it('однаковий пароль щоразу дає різний хеш', async () => {
    const first = await hashPassword('Correct1234');
    const second = await hashPassword('Correct1234');
    expect(first).not.toBe(second);
  });
});