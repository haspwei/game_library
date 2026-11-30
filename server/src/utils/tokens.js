import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import config from '../config/index.js';

// Єдиний дозволений алгоритм підпису. Явна вказівка при перевірці не дає
// підсунути токен, підписаний іншим алгоритмом
const JWT_ALGORITHM = 'HS256';

// Токен містить лише номер користувача й час видачі. Роль і наявність акаунта
// перевіряються за базою на кожному запиті
export function createToken(user) {
  return jwt.sign({}, config.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    subject: String(user.id),
    expiresIn: config.jwtExpiresIn,
  });
}

// Повертає номер користувача та час видачі токена в секундах.
// Для недійсного або прострочєного токена викидає помилку
export function readToken(token) {
  const payload = jwt.verify(token, config.jwtSecret, { algorithms: [JWT_ALGORITHM] });
  const id = Number(payload.sub);

  if (!Number.isInteger(id) || !Number.isInteger(payload.iat)) {
    throw new Error('Invalid token');
  }

  return { id, issuedAt: payload.iat };
}

// Довжина токена скидання пароля у шістнадцяткових символах (32 байти)
export const RESET_TOKEN_LENGTH = 64;

// Хеш токена скидання. У базі лежить лише він, тому витік бази не дає посилань
export function hashResetToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

// Новий одноразовий токен скидання пароля. token йде в лист, tokenHash у базу
export function createResetToken() {
  const token = randomBytes(RESET_TOKEN_LENGTH / 2).toString('hex');
  return { token, tokenHash: hashResetToken(token) };
}