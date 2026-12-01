import { describe, it, expect } from 'vitest';
import { toPublicUser } from '../../src/utils/publicUser.js';

describe('toPublicUser', () => {
  const user = {
    id: 7,
    username: 'nadiya',
    email: 'nadiya@example.com',
    avatarUrl: '/uploads/avatars/7.png',
    role: 'USER',
    createdAt: new Date('2026-01-15T10:00:00Z'),
    passwordHash: '$2b$04$secretsecretsecretsecretsecretsecretsecretsecretsecretse',
    failedLogins: 3,
    lockedUntil: new Date('2026-01-15T10:15:00Z'),
    passwordChangedAt: new Date('2026-01-10T10:00:00Z'),
  };

  it('повертає лише дозволені поля', () => {
    expect(Object.keys(toPublicUser(user)).sort()).toEqual([
      'avatarUrl',
      'createdAt',
      'email',
      'id',
      'role',
      'username',
    ]);
  });

  it('не віддає хеш пароля й лічильники входу', () => {
    const result = toPublicUser(user);

    expect(result).not.toHaveProperty('passwordHash');
    expect(result).not.toHaveProperty('failedLogins');
    expect(result).not.toHaveProperty('lockedUntil');
    expect(result).not.toHaveProperty('passwordChangedAt');
  });

  it('зберігає значення полів', () => {
    expect(toPublicUser(user)).toEqual({
      id: 7,
      username: 'nadiya',
      email: 'nadiya@example.com',
      avatarUrl: '/uploads/avatars/7.png',
      role: 'USER',
      createdAt: new Date('2026-01-15T10:00:00Z'),
    });
  });
});