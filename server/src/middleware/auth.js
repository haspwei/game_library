import { prisma } from '../db.js';
import { readToken } from '../utils/tokens.js';
import { toPublicUser } from '../utils/publicUser.js';

const SESSION_EXPIRED = 'Session expired. Please log in again';

// Пропускає лише авторизованих. Токен береться із заголовка
// Authorization: Bearer <токен>. Користувач завантажується з бази, тому видалений
// акаунт або змінена роль враховуються одразу. Токен, виданий до останньої
// зміни пароля, не приймається. Результат лежить у req.user
export async function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  let payload;
  try {
    payload = readToken(token);
  } catch {
    return res.status(401).json({ error: SESSION_EXPIRED });
  }

  const user = await prisma.user.findUnique({ where: { id: payload.id } });
  if (!user) {
    return res.status(401).json({ error: SESSION_EXPIRED });
  }

  if (user.passwordChangedAt) {
    const changedAt = Math.floor(user.passwordChangedAt.getTime() / 1000);
    if (payload.issuedAt < changedAt) {
      return res.status(401).json({ error: SESSION_EXPIRED });
    }
  }

  req.user = toPublicUser(user);
  next();
}