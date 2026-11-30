import { Router } from 'express';
import {
  createEntry,
  deleteTag,
  getEntry,
  getRecommendations,
  listLibrary,
  listLibraryIds,
  removeEntry,
  renameTag,
  updateEntry,
} from '../controllers/libraryController.js';
import { requireAuth } from '../middleware/auth.js';
import {
  validateEntryUpdate,
  validateNewEntry,
  validateTagName,
} from '../middleware/validate.js';

const router = Router();

// Префікс /api/library задається в app.js. Усі маршрути лише для авторизованих
// користувачів, включно з адміністратором.
// Маршрути /ids і /recommendations мають стояти раніше за маршрут з параметром gameId,
// інакше ці слова сприймались би як номер гри
router.use(requireAuth);

router.get('/', listLibrary); // уся бібліотека
router.get('/ids', listLibraryIds); // номери ігор бібліотеки
router.get('/recommendations', getRecommendations); // персональні рекомендації
router.post('/', validateNewEntry, createEntry); // додати гру
router.patch('/tags/:id', validateTagName, renameTag); // перейменувати тег
router.delete('/tags/:id', deleteTag); // видалити тег
router.get('/:gameId', getEntry); // запис для гри
router.put('/:gameId', validateEntryUpdate, updateEntry); // змінити статус і теги
router.delete('/:gameId', removeEntry); // видалити гру з бібліотеки

export default router;