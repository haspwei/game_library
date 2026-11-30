import { Router } from 'express';
import {
  createGame,
  deleteGame,
  getFilters,
  getGame,
  listGames,
  updateGame,
} from '../controllers/gamesController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import { requireNoSync } from '../middleware/requireNoSync.js';
import { uploadCover } from '../middleware/upload.js';
import { validateGame } from '../middleware/validateGame.js';

const router = Router();

// Префікс /api/games задається в app.js.
// Маршрут /filters має стояти раніше за маршрут з параметром id,
// інакше слово filters сприймалось би як id гри
router.get('/filters', getFilters); // дані для фільтрів
router.get('/', listGames); // список ігор каталогу
router.get('/:id', getGame); // одна гра зі схожими

// Керування каталогом: лише адміністратор і лише поки не йде синхронізація.
// Дані гри приходять у multipart-запиті: поле data (JSON) і необов'язковий файл cover
router.post('/', requireAuth, requireAdmin, requireNoSync, uploadCover, validateGame, createGame);
router.put('/:id', requireAuth, requireAdmin, requireNoSync, uploadCover, validateGame, updateGame);
router.delete('/:id', requireAuth, requireAdmin, requireNoSync, deleteGame);

export default router;