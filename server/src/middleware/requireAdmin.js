// Пропускає лише адміністратора. Стоїть після requireAuth, який кладе
// користувача з актуальною роллю з бази в req.user
export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Administrator access required' });
  }
  next();
}