import { GameStatus } from '@prisma/client';
import { normalize } from '../utils/normalize.js';
import { parseId } from '../utils/parseId.js';
import { checkPasswordStrength } from '../utils/password.js';
import { MAX_POINTS, MIN_POINTS, isValidPoints } from '../utils/ratingScale.js';
import { RESET_TOKEN_LENGTH } from '../utils/tokens.js';

// Літери будь-якої мови, цифри, підкреслення, крапка і дефіс
const USERNAME_PATTERN = /^[\p{L}\p{N}_.-]+$/u;
const RESET_TOKEN_PATTERN = new RegExp(`^[a-f0-9]{${RESET_TOKEN_LENGTH}}$`);

const EMAIL_MAX_LENGTH = 254;
const USERNAME_MIN_LENGTH = 3;
const USERNAME_MAX_LENGTH = 30;

const TAG_MAX_LENGTH = 30;
const MAX_TAGS_PER_ENTRY = 10;

const COMMENT_MAX_LENGTH = 1000;

function readText(value) {
  return typeof value === 'string' ? value : '';
}

// Тег зберігається малими літерами, з одним пробілом між словами
function normalizeTag(value) {
  return normalize(value).replace(/\s+/g, ' ');
}

// Прибирає керівні символи (PostgreSQL не приймає нульовий символ у тексті),
// приводить переноси рядків до одного вигляду і не лишає більше однієї порожньої
// стрічки поспіль
function cleanCommentText(value) {
  if (typeof value !== 'string') return '';

  return (
    value
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/\r\n?/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}

// Чи має адреса вигляд "частина@домен.зона": без пробілів, рівно одна @,
// непорожня частина до неї, а в домені після першого символу є крапка,
// за якою йдуть щонайменше два символи
function hasEmailShape(email) {
  if (/\s/.test(email)) return false;

  const parts = email.split('@');
  if (parts.length !== 2) return false;

  const [local, domain] = parts;
  if (local === '') return false;

  return domain.slice(1, -2).includes('.');
}

// Функції перевірки повертають текст помилки або null
function checkEmail(email) {
  if (!email) return 'Enter your email';
  if (email.length > EMAIL_MAX_LENGTH) return 'Email is too long';
  if (!hasEmailShape(email)) return 'Enter a valid email address';
  return null;
}

function checkUsername(username) {
  if (!username) return 'Enter a username';
  if (username.length < USERNAME_MIN_LENGTH) {
    return `Username must be at least ${USERNAME_MIN_LENGTH} characters long`;
  }
  if (username.length > USERNAME_MAX_LENGTH) {
    return `Username must be at most ${USERNAME_MAX_LENGTH} characters long`;
  }
  if (!USERNAME_PATTERN.test(username)) {
    return 'Username can contain letters, digits, underscore, dot and hyphen';
  }
  return null;
}

function sendFieldErrors(res, fields) {
  return res.status(400).json({ error: 'Please correct the highlighted fields', fields });
}

// Перевіряє дані реєстрації. Якщо все гаразд, у req.body лишаються
// очищені username, email і password, а підтвердження пароля прибирається
export function validateRegister(req, res, next) {
  const body = req.body ?? {};
  const username = normalize(body.username);
  const email = normalize(body.email);
  const password = readText(body.password);
  const confirmPassword = readText(body.confirmPassword);

  const fields = {};

  const usernameError = checkUsername(username);
  if (usernameError) fields.username = usernameError;

  const emailError = checkEmail(email);
  if (emailError) fields.email = emailError;

  const passwordError = checkPasswordStrength(password);
  if (passwordError) fields.password = passwordError;
  else if (password !== confirmPassword) fields.confirmPassword = 'Passwords do not match';

  if (Object.keys(fields).length > 0) return sendFieldErrors(res, fields);

  req.body = { username, email, password };
  next();
}

// Перевіряє дані входу. Пошта й пароль мають бути заповнені
export function validateLogin(req, res, next) {
  const body = req.body ?? {};
  const email = normalize(body.email);
  const password = readText(body.password);

  if (!email || !password) {
    return res.status(400).json({ error: 'Enter your email and password' });
  }

  req.body = { email, password };
  next();
}

// Запит на скидання пароля: потрібна лише коректна пошта
export function validateForgotPassword(req, res, next) {
  const email = normalize((req.body ?? {}).email);

  const emailError = checkEmail(email);
  if (emailError) return sendFieldErrors(res, { email: emailError });

  req.body = { email };
  next();
}

// Встановлення нового пароля за посиланням з листа: токен, новий пароль і підтвердження.
// Токен неправильного вигляду відхиляється тією ж відповіддю, що й недійсний,
// щоб вона нічого не підказувала
export function validateResetPassword(req, res, next) {
  const body = req.body ?? {};
  const token = readText(body.token).trim();
  const newPassword = readText(body.newPassword);
  const confirmPassword = readText(body.confirmPassword);

  if (!RESET_TOKEN_PATTERN.test(token)) {
    return res
      .status(400)
      .json({ error: 'This link is invalid or has expired', code: 'INVALID_RESET_LINK' });
  }

  const fields = {};

  const passwordError = checkPasswordStrength(newPassword);
  if (passwordError) fields.newPassword = passwordError;
  else if (newPassword !== confirmPassword) fields.confirmPassword = 'Passwords do not match';

  if (Object.keys(fields).length > 0) return sendFieldErrors(res, fields);

  req.body = { token, newPassword };
  next();
}

// Зміна нікнейма й пошти в профілі. Поточний пароль тут лише читається,
// чи він потрібен, вирішує контролер залежно від того, що змінилось
export function validateProfileUpdate(req, res, next) {
  const body = req.body ?? {};
  const username = normalize(body.username);
  const email = normalize(body.email);
  const currentPassword = readText(body.currentPassword);

  const fields = {};

  const usernameError = checkUsername(username);
  if (usernameError) fields.username = usernameError;

  const emailError = checkEmail(email);
  if (emailError) fields.email = emailError;

  if (Object.keys(fields).length > 0) return sendFieldErrors(res, fields);

  req.body = { username, email, currentPassword };
  next();
}

// Зміна пароля: поточний пароль, новий пароль і його підтвердження
export function validatePasswordChange(req, res, next) {
  const body = req.body ?? {};
  const currentPassword = readText(body.currentPassword);
  const newPassword = readText(body.newPassword);
  const confirmPassword = readText(body.confirmPassword);

  const fields = {};

  if (!currentPassword) fields.currentPassword = 'Enter your current password';

  const passwordError = checkPasswordStrength(newPassword);
  if (passwordError) fields.newPassword = passwordError;
  else if (newPassword !== confirmPassword) fields.confirmPassword = 'Passwords do not match';

  if (Object.keys(fields).length > 0) return sendFieldErrors(res, fields);

  req.body = { currentPassword, newPassword };
  next();
}

// Видалення акаунта підтверджується паролем
export function validateAccountDelete(req, res, next) {
  const password = readText((req.body ?? {}).password);

  if (!password) {
    return sendFieldErrors(res, { password: 'Enter your password to confirm' });
  }

  req.body = { password };
  next();
}

// Спільна частина перевірки запису бібліотеки: статус і список тегів.
// Повертає помилки полів та очищені значення. Дублікати й порожні теги відкидаються
function readEntryFields(body) {
  const fields = {};

  if (!Object.values(GameStatus).includes(body.status)) {
    fields.status = 'Choose a valid status';
  }

  let tags = [];
  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags)) {
      fields.tags = 'Tags must be a list';
    } else {
      tags = [...new Set(body.tags.map(normalizeTag).filter(Boolean))];

      if (tags.some((tag) => tag.length > TAG_MAX_LENGTH)) {
        fields.tags = `A tag can be at most ${TAG_MAX_LENGTH} characters long`;
      } else if (tags.length > MAX_TAGS_PER_ENTRY) {
        fields.tags = `A game can have at most ${MAX_TAGS_PER_ENTRY} tags`;
      }
    }
  }

  return { fields, status: body.status, tags };
}

// Додавання гри до бібліотеки: gameId, status і необов'язковий список tags
export function validateNewEntry(req, res, next) {
  const body = req.body ?? {};
  const gameId = parseId(body.gameId);
  const { fields, status, tags } = readEntryFields(body);

  if (gameId === null) fields.gameId = 'Choose a game';
  if (Object.keys(fields).length > 0) return sendFieldErrors(res, fields);

  req.body = { gameId, status, tags };
  next();
}

// Зміна запису бібліотеки: status і список tags. Гра береться з адреси
export function validateEntryUpdate(req, res, next) {
  const { fields, status, tags } = readEntryFields(req.body ?? {});
  if (Object.keys(fields).length > 0) return sendFieldErrors(res, fields);

  req.body = { status, tags };
  next();
}

// Нова назва тегу при перейменуванні
export function validateTagName(req, res, next) {
  const name = normalizeTag((req.body ?? {}).name);

  if (!name) return res.status(400).json({ error: 'Enter a tag name' });
  if (name.length > TAG_MAX_LENGTH) {
    return res
      .status(400)
      .json({ error: `A tag can be at most ${TAG_MAX_LENGTH} characters long` });
  }

  req.body = { name };
  next();
}

// Оцінка гри в балах: від 0.5 до 10 з кроком 0.5
export function validateRating(req, res, next) {
  const value = (req.body ?? {}).value;

  if (!isValidPoints(value)) {
    return res.status(400).json({
      error: `Rating must be from ${MIN_POINTS} to ${MAX_POINTS} in steps of 0.5`,
    });
  }

  req.body = { value };
  next();
}

// Коментар: непорожній текст не довший за COMMENT_MAX_LENGTH
export function validateComment(req, res, next) {
  const text = cleanCommentText((req.body ?? {}).text);

  if (!text) return res.status(400).json({ error: 'Write a comment first' });
  if (text.length > COMMENT_MAX_LENGTH) {
    return res
      .status(400)
      .json({ error: `A comment can be at most ${COMMENT_MAX_LENGTH} characters long` });
  }

  req.body = { text };
  next();
}