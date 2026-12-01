import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'dotenv';

// Файл server/.env.test з адресою тестової бази. У репозиторій він не потрапляє
const ENV_FILE = fileURLToPath(new URL('../../.env.test', import.meta.url));

// Повертає змінні з файлу .env.test або порожній об'єкт, якщо файлу немає
export function loadTestEnv() {
  if (!existsSync(ENV_FILE)) return {};
  return parse(readFileSync(ENV_FILE));
}