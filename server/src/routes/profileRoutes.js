import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  changePassword,
  deleteAccount,
  removeAvatar,
  setAvatar,
  updateProfile,
} from '../controllers/profileController.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadAvatar } from '../middleware/upload.js';
import {
  validateAccountDelete,
  validatePasswordChange,
  validateProfileUpdate,
} from '../middleware/validate.js';

const router = Router();

// Захист від підбору поточного пароля: не більше 20 невдалих запитів з однієї адреси
// за 15 хвилин. Успішні запити в ліміт не входять
const sensitiveLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Try again later' },
});

// Префікс /api/profile задається в app.js. Усі маршрути лише для авторизованих
router.use(requireAuth);

router.patch('/', sensitiveLimiter, validateProfileUpdate, updateProfile); // нікнейм і пошта
router.put('/password', sensitiveLimiter, validatePasswordChange, changePassword); // новий пароль
router.put('/avatar', uploadAvatar, setAvatar); // завантажити фото
router.delete('/avatar', removeAvatar); // прибрати фото
router.delete('/', sensitiveLimiter, validateAccountDelete, deleteAccount); // видалити акаунт

export default router;