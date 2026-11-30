import { randomBytes } from 'node:crypto';
import { prisma } from '../db.js';
import config from '../config/index.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { createResetToken, createToken, hashResetToken } from '../utils/tokens.js';
import { toPublicUser } from '../utils/publicUser.js';
import { sendPasswordResetEmail } from '../services/emailService.js';

const WRONG_CREDENTIALS = 'Incorrect email or password';
const INVALID_RESET_LINK = 'This link is invalid or has expired';
const INVALID_RESET_LINK_CODE = 'INVALID_RESET_LINK';
const RESET_REQUESTED =
  'If an account with this email exists, we have sent a link to reset the password';

// Хеш випадкового пароля, який ніхто не знає. Потрібен, щоб вхід з неіснуючою поштою
// витрачав стільки ж часу, скільки вхід з існуючою, і за часом відповіді
// не можна було дізнатись, чи зареєстрована пошта
const dummyHashPromise = hashPassword(randomBytes(16).toString('hex'));
dummyHashPromise.catch(() => {});

async function spendVerifyTime(password) {
  try {
    await verifyPassword(password, await dummyHashPromise);
  } catch {
    // Результат не потрібен, важлива лише витрачена робота
  }
}

// Повертає поля, значення яких уже зайняті іншим користувачем
async function findTakenFields(email, username) {
  const fields = {};

  const emailOwner = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (emailOwner) fields.email = 'This email is already registered';

  const usernameOwner = await prisma.user.findUnique({ where: { username }, select: { id: true } });
  if (usernameOwner) fields.username = 'This username is already taken';

  return fields;
}

function sendTaken(res, fields) {
  res.status(409).json({ error: 'Please correct the highlighted fields', fields });
}

// Відповідь для недійсного, простроченого або вже використаного посилання скидання.
// Поле code дозволяє клієнту відрізнити цю ситуацію від інших помилок із кодом 400
function sendInvalidResetLink(res) {
  res.status(400).json({ error: INVALID_RESET_LINK, code: INVALID_RESET_LINK_CODE });
}

// POST /api/auth/register
// Дані вже перевірені в validateRegister. Створює акаунт
// і одразу повертає токен та дані користувача
export async function register(req, res) {
  const { username, email, password } = req.body;

  const taken = await findTakenFields(email, username);
  if (Object.keys(taken).length > 0) return sendTaken(res, taken);

  const passwordHash = await hashPassword(password);

  let user;
  try {
    user = await prisma.user.create({ data: { username, email, passwordHash } });
  } catch (error) {
    // Код P2002: два однакові запити прийшли одночасно, і база відхилила другий
    if (error.code === 'P2002') {
      return sendTaken(res, await findTakenFields(email, username));
    }
    throw error;
  }

  res.status(201).json({ token: createToken(user), user: toPublicUser(user) });
}

function sendLocked(res, lockedUntil) {
  const minutes = Math.max(1, Math.ceil((lockedUntil.getTime() - Date.now()) / 60000));
  const unit = minutes === 1 ? 'minute' : 'minutes';
  res.status(429).json({ error: `Too many failed attempts. Try again in ${minutes} ${unit}` });
}

// POST /api/auth/login
// Дані вже перевірені в validateLogin. Поки вхід заблоковано, навіть правильний
// пароль не приймається. Невдала спроба збільшує лічильник, а коли він доходить
// до межі, вхід блокується на заданий час і лічильник скидається
export async function login(req, res) {
  const { email, password } = req.body;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    await spendVerifyTime(password);
    return res.status(401).json({ error: WRONG_CREDENTIALS });
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return sendLocked(res, user.lockedUntil);
  }

  const passwordMatches = await verifyPassword(password, user.passwordHash);

  if (!passwordMatches) {
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: { increment: 1 } },
    });

    if (updated.failedLoginAttempts >= config.maxFailedLogins) {
      const lockedUntil = new Date(Date.now() + config.lockMinutes * 60 * 1000);
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil },
      });
      return sendLocked(res, lockedUntil);
    }

    return res.status(401).json({ error: WRONG_CREDENTIALS });
  }

  if (user.failedLoginAttempts > 0 || user.lockedUntil) {
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
  }

  res.json({ token: createToken(user), user: toPublicUser(user) });
}

// GET /api/auth/me
// Поточний користувач за токеном. Клієнт викликає його при відкритті сайту,
// щоб відновити вхід
export function getCurrentUser(req, res) {
  res.json({ user: req.user });
}

// Видаляє токени скидання, які прострочені або вже використані. Збій очищення
// лише пишеться в консоль і не впливає на відповідь клієнту
async function removeStaleResetTokens() {
  try {
    await prisma.passwordResetToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: new Date() } }, { usedAt: { not: null } }] },
    });
  } catch (error) {
    console.error('[auth] Could not clean up reset tokens:', error.message);
  }
}

// POST /api/auth/forgot-password
// Пошта вже перевірена в validateForgotPassword. Відповідь однакова для будь-якої
// пошти, щоб не розкривати, хто зареєстрований. Для існуючого акаунта створюється
// новий токен, а попередні посилання стають недійсними. Лист надсилається у фоні:
// його збій лише пишеться в консоль і не змінює відповідь
export async function forgotPassword(req, res) {
  const { email } = req.body;

  await removeStaleResetTokens();

  const user = await prisma.user.findUnique({ where: { email } });

  if (user) {
    const { token, tokenHash } = createResetToken();
    const expiresAt = new Date(Date.now() + config.resetTtlMinutes * 60 * 1000);

    await prisma.$transaction([
      prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
      prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash, expiresAt } }),
    ]);

    const link = `${config.clientOrigin}/reset-password?token=${token}`;

    sendPasswordResetEmail({ to: user.email, username: user.username, link }).catch((error) => {
      console.error('[mail] Could not send the reset email:', error.message);
    });
  }

  res.json({ message: RESET_REQUESTED });
}

// POST /api/auth/reset-password
// Дані вже перевірені в validateResetPassword. Посилання діє один раз і обмежений час.
// Токен позначається використаним умовним оновленням, тому два одночасні запити
// з одним посиланням не пройдуть обидва. Після зміни пароля старі входи втрачають
// чинність, а блокування входу та лічильник невдалих спроб скидаються
export async function resetPassword(req, res) {
  const { token, newPassword } = req.body;

  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashResetToken(token) },
  });

  if (!record || record.usedAt || record.expiresAt <= new Date()) {
    return sendInvalidResetLink(res);
  }

  const passwordHash = await hashPassword(newPassword);

  const done = await prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count === 0) return false;

    await tx.user.update({
      where: { id: record.userId },
      data: {
        passwordHash,
        passwordChangedAt: new Date(),
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    await tx.passwordResetToken.deleteMany({
      where: { userId: record.userId, id: { not: record.id } },
    });

    return true;
  });

  if (!done) return sendInvalidResetLink(res);

  res.json({ message: 'Password changed. You can log in with the new password' });
}