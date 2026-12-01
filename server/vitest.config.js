import { defineConfig } from 'vitest/config';
import { loadTestEnv } from './tests/integration/testEnv.js';

const testEnv = loadTestEnv();

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'node',
          include: ['tests/unit/**/*.test.js'],
          // Змінні для модульних тестів. Справжній .env тести не читають
          env: {
            NODE_ENV: 'test',
            DATABASE_URL: 'postgresql://test:test@localhost:5432/unit_tests_not_used',
            JWT_SECRET: 'unit-tests-secret-with-at-least-32-characters',
            // Мінімальна вартість хешування, щоб тести виконувались швидко
            BCRYPT_ROUNDS: '4',
          },
        },
      },
      {
        test: {
          name: 'integration',
          environment: 'node',
          include: ['tests/integration/**/*.test.js'],
          globalSetup: ['tests/integration/globalSetup.js'],
          // Усі файли працюють з однією тестовою базою, тому виконуються по черзі
          fileParallelism: false,
          testTimeout: 20000,
          hookTimeout: 60000,
          // Усі налаштування задані явно, щоб значення зі справжнього .env
          // не змінили результат тестів
          env: {
            NODE_ENV: 'test',
            DATABASE_URL: testEnv.DATABASE_URL ?? '',
            JWT_SECRET: 'integration-tests-secret-with-at-least-32-chars',
            BCRYPT_ROUNDS: '4',
            CLIENT_ORIGIN: 'http://localhost:5173',
            API_RATE_LIMIT: '100000',
            RATING_WEIGHT: '50',
            SYNC_STALE_MINUTES: '360',
            SYNC_ENABLED: 'false',
          },
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.js'],
      exclude: ['src/server.js'],
      reporter: ['text', 'html'],
    },
  },
});