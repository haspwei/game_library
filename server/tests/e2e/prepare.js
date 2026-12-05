import { execSync } from 'node:child_process';

// Назва бази з адреси підключення. Для некоректної адреси повертає порожній рядок
function getDatabaseName(url) {
  try {
    return new URL(url).pathname.replace('/', '');
  } catch {
    return '';
  }
}

const name = getDatabaseName(process.env.DATABASE_URL ?? '');
if (!name.endsWith('_test')) {
  console.error(`The test database name must end with _test, got "${name}". Check server/.env.test`);
  process.exit(1);
}

console.log(`Preparing the test database "${name}"`);
execSync('npx prisma db push --force-reset --accept-data-loss --skip-generate', { stdio: 'inherit' });

const { prisma } = await import('../../src/db.js');
const { hashPassword } = await import('../../src/utils/password.js');

// Адміністратор для тестів керування каталогом
await prisma.user.create({
  data: {
    username: 'admin',
    email: 'admin@example.com',
    passwordHash: await hashPassword('Password12345'),
    role: 'ADMIN',
  },
});

// Невеликий каталог: дві рольові ігри, щоб працювали рекомендації
const games = [
  { title: 'Hades', genres: ['RPG', 'Roguelike'], rating: 9.2 },
  { title: 'Disco Elysium', genres: ['RPG'], rating: 9.0 },
  { title: 'Celeste', genres: ['Platformer'], rating: 8.8 },
  { title: 'Hollow Knight', genres: ['Platformer', 'Metroidvania'], rating: 9.1 },
  { title: 'Stardew Valley', genres: ['Simulation'], rating: 8.9 },
  { title: 'Portal 2', genres: ['Puzzle'], rating: 9.3 },
];

for (const { title, genres, rating } of games) {
  await prisma.game.create({
    data: {
      title,
      rating,
      genres: { connectOrCreate: genres.map((genre) => ({ where: { name: genre }, create: { name: genre } })) },
      platforms: { connectOrCreate: [{ where: { name: 'PC' }, create: { name: 'PC' } }] },
    },
  });
}

await prisma.$disconnect();
console.log('The test database is ready');