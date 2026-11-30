import { prisma } from '../db.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { createToken } from '../utils/tokens.js';
import { toPublicUser } from '../utils/publicUser.js';
import { removeAvatarFile, saveAvatar } from '../utils/uploads.js';
import { lockGame, recalcGameRating } from '../services/ratingService.js';

const SESSION_EXPIRED = 'Session expired. Please log in again';
const WRONG_PASSWORD = 'Incorrect password';

function loadUser(id) {
  return prisma.user.findUnique({ where: { id } });
}

// Акаунт зник між перевіркою токена й запитом (видалений в іншій вкладці)
function sendSessionExpired(res) {
  return res.status(401).json({ error: SESSION_EXPIRED });
}

// Помилки полів не можуть мати код 401: клієнт вважає його втратою входу
// і розлогінює користувача
function sendFields(res, status, fields) {
  return res.status(status).json({ error: 'Please correct the highlighted fields', fields });
}

// Повертає поля, зайняті іншим користувачем. Значення null означає, що поле не змінювалось
async function findTakenFields(userId, { username, email }) {
  const fields = {};

  if (email !== null) {
    const owner = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (owner && owner.id !== userId) fields.email = 'This email is already registered';
  }

  if (username !== null) {
    const owner = await prisma.user.findUnique({ where: { username }, select: { id: true } });
    if (owner && owner.id !== userId) fields.username = 'This username is already taken';
  }

  return fields;
}

// PATCH /api/profile
// Дані вже перевірені в validateProfileUpdate. Змінює нікнейм і пошту.
// Для зміни пошти потрібен поточний пароль
export async function updateProfile(req, res) {
  const { username, email, currentPassword } = req.body;

  const user = await loadUser(req.user.id);
  if (!user) return sendSessionExpired(res);

  const usernameChanged = username !== user.username;
  const emailChanged = email !== user.email;

  if (!usernameChanged && !emailChanged) return res.json({ user: toPublicUser(user) });

  if (emailChanged) {
    if (!currentPassword) {
      return sendFields(res, 400, { currentPassword: 'Enter your current password' });
    }
    if (!(await verifyPassword(currentPassword, user.passwordHash))) {
      return sendFields(res, 400, { currentPassword: WRONG_PASSWORD });
    }
  }

  const changes = {
    username: usernameChanged ? username : null,
    email: emailChanged ? email : null,
  };

  const taken = await findTakenFields(user.id, changes);
  if (Object.keys(taken).length > 0) return sendFields(res, 409, taken);

  let updated;
  try {
    updated = await prisma.user.update({ where: { id: user.id }, data: { username, email } });
  } catch (error) {
    // P2002: два запити одночасно зайняли однакове значення. P2025: акаунт видалили
    if (error.code === 'P2002') {
      return sendFields(res, 409, await findTakenFields(user.id, changes));
    }
    if (error.code === 'P2025') return sendSessionExpired(res);
    throw error;
  }

  res.json({ user: toPublicUser(updated) });
}

// PUT /api/profile/password
// Дані вже перевірені в validatePasswordChange. Токени, видані до зміни пароля,
// перестають діяти, тому відповідь містить новий токен для поточного пристрою
export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;

  const user = await loadUser(req.user.id);
  if (!user) return sendSessionExpired(res);

  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    return sendFields(res, 400, { currentPassword: WRONG_PASSWORD });
  }
  if (await verifyPassword(newPassword, user.passwordHash)) {
    return sendFields(res, 400, { newPassword: 'New password must differ from the current one' });
  }

  const passwordHash = await hashPassword(newPassword);

  let updated;
  try {
    updated = await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, passwordChangedAt: new Date() },
    });
  } catch (error) {
    if (error.code === 'P2025') return sendSessionExpired(res);
    throw error;
  }

  res.json({ token: createToken(updated), user: toPublicUser(updated) });
}

// PUT /api/profile/avatar
// Файл уже перевірений у uploadAvatar. Зберігає нову картинку й видаляє стару
export async function setAvatar(req, res) {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { avatarUrl: true },
  });
  if (!user) return sendSessionExpired(res);

  const avatarUrl = await saveAvatar(req.file.buffer, req.file.ext);

  let updated;
  try {
    updated = await prisma.user.update({ where: { id: req.user.id }, data: { avatarUrl } });
  } catch (error) {
    // Без запису в базі файл нікому не потрібен
    await removeAvatarFile(avatarUrl);
    if (error.code === 'P2025') return sendSessionExpired(res);
    throw error;
  }

  await removeAvatarFile(user.avatarUrl);
  res.json({ user: toPublicUser(updated) });
}

// DELETE /api/profile/avatar
// Прибирає фото. Якщо його не було, результат той самий
export async function removeAvatar(req, res) {
  const user = await loadUser(req.user.id);
  if (!user) return sendSessionExpired(res);

  if (!user.avatarUrl) return res.json({ user: toPublicUser(user) });

  let updated;
  try {
    updated = await prisma.user.update({ where: { id: user.id }, data: { avatarUrl: null } });
  } catch (error) {
    if (error.code === 'P2025') return sendSessionExpired(res);
    throw error;
  }

  await removeAvatarFile(user.avatarUrl);
  res.json({ user: toPublicUser(updated) });
}

// DELETE /api/profile
// Дані вже перевірені в validateAccountDelete. Видаляє акаунт разом з бібліотекою,
// тегами, оцінками й коментарями (каскадом). Підсумкові рейтинги ігор, які він оцінював,
// перераховуються в тій самій транзакції, щоб оцінки, яких більше немає, не лишились у рейтингу
export async function deleteAccount(req, res) {
  const user = await loadUser(req.user.id);
  if (!user) return sendSessionExpired(res);

  if (!(await verifyPassword(req.body.password, user.passwordHash))) {
    return sendFields(res, 400, { password: WRONG_PASSWORD });
  }

  // Без жодного адміністратора каталогом ніхто не зможе керувати
  if (user.role === 'ADMIN') {
    const admins = await prisma.user.count({ where: { role: 'ADMIN' } });
    if (admins <= 1) {
      return res
        .status(409)
        .json({ error: 'You are the only administrator, so the account cannot be deleted' });
    }
  }

  await prisma.$transaction(
    async (tx) => {
      const rated = await tx.rating.findMany({
        where: { userId: user.id },
        select: { gameId: true },
      });

      // Однаковий порядок блокування не дає двом транзакціям заблокувати одна одну
      const gameIds = rated.map((row) => row.gameId).sort((a, b) => a - b);
      for (const gameId of gameIds) await lockGame(tx, gameId);

      await tx.user.deleteMany({ where: { id: user.id } });

      for (const gameId of gameIds) await recalcGameRating(gameId, tx);
    },
    { timeout: 60000, maxWait: 10000 }
  );

  await removeAvatarFile(user.avatarUrl);
  res.status(204).end();
}