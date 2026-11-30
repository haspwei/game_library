import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  forgotPassword,
  getCurrentUser,
  login,
  register,
  resetPassword,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import {
  validateForgotPassword,
  validateLogin,
  validateRegister,
  validateResetPassword,
} from '../middleware/validate.js';

const router = Router();

// Не більше 30 запитів входу чи реєстрації з однієї адреси за 15 хвилин.
// Це доповнює блокування конкретного акаунта після п'яти невдалих спроб
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Try again later' },
});

// Не більше 10 запитів листа для скидання пароля з однієї адреси за 15 хвилин:
// захист від розсилання листів на чужі адреси
const forgotLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Try again later' },
});

// Окремий ліміт на встановлення нового пароля, щоб запити листів і спроби
// скидання не витрачали одну квоту. Токен має 256 біт, тому підбір неможливий,
// ліміт лише стримує зайве навантаження
const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Try again later' },
});

// Префікс /api/auth задається в app.js.
// Вихід з акаунта виконує клієнт: токен не зберігається на сервері,
// тому достатньо видалити його на стороні клієнта
router.post('/register', limiter, validateRegister, register);
router.post('/login', limiter, validateLogin, login);
router.post('/forgot-password', forgotLimiter, validateForgotPassword, forgotPassword);
router.post('/reset-password', resetLimiter, validateResetPassword, resetPassword);
router.get('/me', requireAuth, getCurrentUser);

export default router;