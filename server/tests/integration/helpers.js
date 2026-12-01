import request from 'supertest';
import app from '../../src/app.js';
import { prisma } from '../../src/db.js';
import { hashPassword } from '../../src/utils/password.js';
import { createToken } from '../../src/utils/tokens.js';

export { prisma };

export const DEFAULT_PASSWORD = 'Password12345';

// Запит до застосунку без запуску сервера на порту
export function api() {
  return request(app);
}

// Заголовок авторизації з токеном
export function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

// Повністю очищає всі таблиці й скидає лічильники id, щоб тести не залежали один від одного
export async function resetDatabase() {
  const rows = await prisma.$queryRaw`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;
  if (rows.length === 0) return;

  const tables = rows.map((row) => `"${row.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
}

export function closeDatabase() {
  return prisma.$disconnect();
}

// Створює користувача напряму в базі й повертає його разом з токеном входу.
// Так тести не витрачають ліміт запитів реєстрації та входу
export async function createUser({ username = 'user1', email, password = DEFAULT_PASSWORD, role = 'USER' } = {}) {
  const user = await prisma.user.create({
    data: {
      username,
      email: email ?? `${username}@example.com`,
      passwordHash: await hashPassword(password),
      role,
    },
  });

  return { user, token: createToken(user), password };
}

// Створює гру каталогу з жанрами та платформами
export function createGame({ genres = ['Action'], platforms = ['PC'], ...fields } = {}) {
  return prisma.game.create({
    data: {
      title: 'Test game',
      ...fields,
      genres: { connectOrCreate: genres.map((name) => ({ where: { name }, create: { name } })) },
      platforms: { connectOrCreate: platforms.map((name) => ({ where: { name }, create: { name } })) },
    },
  });
}