import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  createComment,
  deleteComment,
  getMyRating,
  listComments,
  removeRating,
  setRating,
} from '../controllers/reviewsController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateComment, validateRating } from '../middleware/validate.js';

const router = Router();

// Не більше 20 нових коментарів з однієї адреси за 10 хвилин: захист від спаму
const commentLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many comments. Try again later' },
});

// Префікс /api задається в app.js. Перегляд коментарів відкритий для всіх.
// Оцінки й нові коментарі доступні будь-якому авторизованому користувачеві.
// Видалити коментар може його автор або адміністратор, роль перевіряє контролер.
// requireAuth стоїть у кожному маршруті, а не на всьому роутері,
// щоб не закривати публічні адреси
router.get('/games/:gameId/rating', requireAuth, getMyRating); // моя оцінка
router.put('/games/:gameId/rating', requireAuth, validateRating, setRating); // поставити або змінити
router.delete('/games/:gameId/rating', requireAuth, removeRating); // прибрати оцінку

router.get('/games/:gameId/comments', listComments); // коментарі гри
router.post(
  '/games/:gameId/comments',
  requireAuth,
  commentLimiter,
  validateComment,
  createComment
);
router.delete('/comments/:id', requireAuth, deleteComment); // видалити коментар

export default router;