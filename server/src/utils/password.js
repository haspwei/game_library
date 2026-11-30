import bcrypt from 'bcrypt';
import config from '../config/index.js';

const MIN_LENGTH = 10;
// bcrypt враховує лише перші 72 байти пароля, довші паролі відхиляємо
const MAX_BYTES = 72;

// Повертає текст помилки або null, якщо пароль підходить
export function checkPasswordStrength(password) {
  if (password.length < MIN_LENGTH) {
    return `Password must be at least ${MIN_LENGTH} characters long`;
  }
  if (Buffer.byteLength(password) > MAX_BYTES) {
    return 'Password is too long';
  }
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) {
    return 'Password must contain letters and digits';
  }
  return null;
}

export function hashPassword(password) {
  return bcrypt.hash(password, config.bcryptRounds);
}

export function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}