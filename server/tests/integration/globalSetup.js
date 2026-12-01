import { execSync } from 'node:child_process';
import { loadTestEnv } from './testEnv.js';

// Назва бази з адреси підключення. Для некоректної адреси повертає порожній рядок
function getDatabaseName(url) {
  try {
    return new URL(url).pathname.replace('/', '');
  } catch {
    return '';
  }
}

// Виконується один раз перед усіма інтеграційними тестами: перевіряє, що вказана
// саме тестова база, і створює в ній порожні таблиці за схемою Prisma
export default function setup() {
  const { DATABASE_URL: url } = loadTestEnv();

  if (!url) {
    throw new Error('Create the file server/.env.test with the line DATABASE_URL="postgresql://..."');
  }

  const name = getDatabaseName(url);
  if (!name.endsWith('_test')) {
    throw new Error(`The test database name must end with _test, got "${name}". Tests clear all tables`);
  }

  console.log(`Preparing the test database "${name}"`);

  execSync('npx prisma db push --force-reset --accept-data-loss --skip-generate', {
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'inherit',
  });
}