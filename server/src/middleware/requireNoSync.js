import { isSyncRunning } from '../services/syncLock.js';

// Забороняє змінювати каталог, поки йде синхронізація із зовнішнім сервісом.
// Код 423 клієнт відрізняє від інших помилок і показує окреме повідомлення
export async function requireNoSync(req, res, next) {
  if (await isSyncRunning()) {
    return res.status(423).json({
      error: 'The catalog is being synchronized right now. Try again in a few minutes',
    });
  }
  next();
}