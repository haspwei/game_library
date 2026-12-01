import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Справжній .env у цих тестах не читається, усі значення задаються явно
vi.mock('dotenv/config', () => ({}));

const ORIGINAL_ENV = { ...process.env };

// Обов'язкові змінні, які задаються перед кожним завантаженням конфігурації
const BASE_ENV = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://test:test@localhost:5432/unit_tests_not_used',
  JWT_SECRET: 'unit-tests-secret-with-at-least-32-characters',
  BCRYPT_ROUNDS: '4',
};

// Змінні, які впливають на значення за замовчуванням
const OPTIONAL_VARIABLES = [
  'PORT',
  'CLIENT_ORIGIN',
  'TRUST_PROXY',
  'API_RATE_LIMIT',
  'RATING_WEIGHT',
  'SYNC_STALE_MINUTES',
  'SYNC_MIN_RATINGS',
  'RESET_TTL_MINUTES',
  'SYNC_ENABLED',
  'SYNC_CRON',
  'SYNC_TIMEZONE',
  'UPLOADS_DIR',
  'JWT_EXPIRES_IN',
];

function restoreEnv() {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) delete process.env[key];
  }
  Object.assign(process.env, ORIGINAL_ENV);
}

// Завантажує конфігурацію наново з потрібним набором змінних.
// Значення undefined видаляє змінну
async function loadConfig(overrides = {}) {
  for (const key of OPTIONAL_VARIABLES) delete process.env[key];
  Object.assign(process.env, BASE_ENV);

  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = String(value);
  }

  const module = await import('../../src/config/index.js');
  return module.default;
}

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  restoreEnv();
});

describe('обов\'язкові змінні', () => {
  it('без DATABASE_URL конфігурація не завантажується', async () => {
    await expect(loadConfig({ DATABASE_URL: undefined })).rejects.toThrow('DATABASE_URL');
  });

  it('без JWT_SECRET конфігурація не завантажується', async () => {
    await expect(loadConfig({ JWT_SECRET: undefined })).rejects.toThrow('JWT_SECRET');
  });

  it('секрет коротший за 32 символи відхиляється', async () => {
    await expect(loadConfig({ JWT_SECRET: 'a'.repeat(31) })).rejects.toThrow('JWT_SECRET');
  });

  it('секрет довжиною 32 символи приймається', async () => {
    const config = await loadConfig({ JWT_SECRET: 'a'.repeat(32) });
    expect(config.jwtSecret).toHaveLength(32);
  });

  it('у робочому режимі без CLIENT_ORIGIN конфігурація не завантажується', async () => {
    await expect(loadConfig({ NODE_ENV: 'production' })).rejects.toThrow('CLIENT_ORIGIN');
  });

  it('у робочому режимі з CLIENT_ORIGIN конфігурація завантажується', async () => {
    const config = await loadConfig({
      NODE_ENV: 'production',
      CLIENT_ORIGIN: 'https://example.com',
    });

    expect(config.isProduction).toBe(true);
    expect(config.clientOrigin).toBe('https://example.com');
  });
});

describe('значення за замовчуванням', () => {
  it('використовує стандартні значення, коли змінні не задані', async () => {
    const config = await loadConfig();

    expect(config.isProduction).toBe(false);
    expect(config.port).toBe(3000);
    expect(config.clientOrigin).toBe('http://localhost:5173');
    expect(config.trustProxy).toBe(false);
    expect(config.apiRateLimit).toBe(600);
    expect(config.ratingWeight).toBe(50);
    expect(config.syncStaleMinutes).toBe(360);
    expect(config.syncMinRatings).toBe(5);
    expect(config.resetTtlMinutes).toBe(30);
    expect(config.syncEnabled).toBe(true);
    expect(config.syncCron).toBe('0 3 * * *');
    expect(config.syncTimezone).toBe('Europe/Kyiv');
    expect(config.maxFailedLogins).toBe(5);
    expect(config.lockMinutes).toBe(15);
  });
});

describe('TRUST_PROXY', () => {
  it.each([
    [undefined, false],
    ['', false],
    ['false', false],
    ['1', 1],
    ['2', 2],
    ['loopback', 'loopback'],
  ])('значення %s перетворюється на %s', async (input, expected) => {
    const config = await loadConfig({ TRUST_PROXY: input });
    expect(config.trustProxy).toBe(expected);
  });
});

describe('числові налаштування', () => {
  it.each([
    ['abc', 600],
    ['0', 600],
    ['-5', 600],
    ['100', 100],
  ])('API_RATE_LIMIT=%s дає %s', async (input, expected) => {
    const config = await loadConfig({ API_RATE_LIMIT: input });
    expect(config.apiRateLimit).toBe(expected);
  });

  it.each([
    ['abc', 50],
    ['0', 50],
    ['80', 80],
  ])('RATING_WEIGHT=%s дає %s', async (input, expected) => {
    const config = await loadConfig({ RATING_WEIGHT: input });
    expect(config.ratingWeight).toBe(expected);
  });

  it.each([
    ['abc', 5],
    ['-1', 5],
    ['0', 0],
    ['12', 12],
  ])('SYNC_MIN_RATINGS=%s дає %s', async (input, expected) => {
    const config = await loadConfig({ SYNC_MIN_RATINGS: input });
    expect(config.syncMinRatings).toBe(expected);
  });

  it.each([
    ['abc', 30],
    ['0', 30],
    ['60', 60],
  ])('RESET_TTL_MINUTES=%s дає %s', async (input, expected) => {
    const config = await loadConfig({ RESET_TTL_MINUTES: input });
    expect(config.resetTtlMinutes).toBe(expected);
  });
});

describe('синхронізація', () => {
  it('значення false вимикає синхронізацію', async () => {
    const config = await loadConfig({ SYNC_ENABLED: 'false' });
    expect(config.syncEnabled).toBe(false);
  });

  it('будь-яке інше значення залишає синхронізацію ввімкненою', async () => {
    const config = await loadConfig({ SYNC_ENABLED: 'true' });
    expect(config.syncEnabled).toBe(true);
  });
});