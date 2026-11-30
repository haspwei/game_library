import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import config from '../config/index.js';

// Адреси файлів у базі відносні й починаються з цих префіксів,
// їх же роздає express.static у app.js
export const AVATAR_URL_PREFIX = '/uploads/avatars/';
export const COVER_URL_PREFIX = '/uploads/covers/';

const AVATARS_DIR = path.join(config.uploadsDir, 'avatars');
const COVERS_DIR = path.join(config.uploadsDir, 'covers');

// Зберігає зображення під випадковим іменем і повертає його адресу.
// Унікальне ім'я означає, що браузер ніколи не покаже стару картинку з кешу
async function saveImage(dir, urlPrefix, buffer, extension) {
  const name = `${Date.now()}-${randomBytes(8).toString('hex')}.${extension}`;

  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), buffer, { flag: 'wx' });

  return `${urlPrefix}${name}`;
}

// Видаляє файл за його адресою. Адреси не з наших завантажень
// і назви з шляхом ігноруються. Помилка видалення не зупиняє запит
async function removeImageFile(dir, urlPrefix, url) {
  if (typeof url !== 'string' || !url.startsWith(urlPrefix)) return;

  const name = url.slice(urlPrefix.length);
  if (!name || name !== path.basename(name)) return;

  try {
    await fs.unlink(path.join(dir, name));
  } catch (error) {
    if (error.code !== 'ENOENT') console.error(error);
  }
}

export function saveAvatar(buffer, extension) {
  return saveImage(AVATARS_DIR, AVATAR_URL_PREFIX, buffer, extension);
}

export function removeAvatarFile(url) {
  return removeImageFile(AVATARS_DIR, AVATAR_URL_PREFIX, url);
}

export function saveCover(buffer, extension) {
  return saveImage(COVERS_DIR, COVER_URL_PREFIX, buffer, extension);
}

// Для зовнішнього посилання на обкладинку (IGDB) нічого не робить
export function removeCoverFile(url) {
  return removeImageFile(COVERS_DIR, COVER_URL_PREFIX, url);
}