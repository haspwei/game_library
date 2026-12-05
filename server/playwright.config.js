import { defineConfig, devices } from '@playwright/test';
import { loadTestEnv } from './tests/integration/testEnv.js';

// Тестовий сервер і тестова збірка клієнта працюють на власних портах,
// щоб не заважати звичайному запуску проєкту
const API_PORT = 3100;
const WEB_PORT = 4180;
const API_URL = `http://localhost:${API_PORT}`;
const WEB_URL = `http://localhost:${WEB_PORT}`;

const testEnv = loadTestEnv();

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.js',
  // Усі тести працюють з однією тестовою базою, тому виконуються по черзі
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  // Весь запуск не може тривати довше десяти хвилин
  globalTimeout: 10 * 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  outputDir: 'test-results',
  use: {
    baseURL: WEB_URL,
    actionTimeout: 15_000,
    navigationTimeout: 20_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Перед запуском сервера база очищається й наповнюється тестовими даними
      command: 'node tests/e2e/prepare.js && node src/server.js',
      url: `${API_URL}/api/health`,
      timeout: 120_000,
      reuseExistingServer: false,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: String(API_PORT),
        DATABASE_URL: testEnv.DATABASE_URL ?? '',
        JWT_SECRET: 'e2e-tests-secret-with-at-least-32-characters',
        BCRYPT_ROUNDS: '4',
        CLIENT_ORIGIN: WEB_URL,
        API_RATE_LIMIT: '100000',
        SYNC_ENABLED: 'false',
      },
    },
    {
      // Клієнт збирається так само, як для розгортання, і дивиться на тестовий сервер
      command: `npm run build && npm run preview -- --port ${WEB_PORT} --strictPort`,
      cwd: '../client',
      url: WEB_URL,
      timeout: 300_000,
      reuseExistingServer: false,
      env: {
        ...process.env,
        VITE_API_URL: API_URL,
      },
    },
  ],
});