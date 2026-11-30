import 'dotenv/config';
import { prisma } from '../src/db.js';
import { normalize } from '../src/utils/normalize.js';
import { checkPasswordStrength, hashPassword } from '../src/utils/password.js';

const USERNAME_PATTERN = /^[\p{L}\p{N}_.-]+$/u;
const USERNAME_MIN_LENGTH = 3;
const USERNAME_MAX_LENGTH = 30;

// Рядок стану синхронізації завжди один, його id дорівнює 1
async function ensureSyncState() {
  await prisma.syncState.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });
  console.log('SyncState is ready');
}

// Повертає текст помилки або null, якщо дані адміністратора підходять
function checkAdminInput({ email, username, password }) {
  if (!email || !username || !password) {
    return 'Set ADMIN_EMAIL, ADMIN_USERNAME and ADMIN_PASSWORD in .env';
  }
  if (username.length < USERNAME_MIN_LENGTH || username.length > USERNAME_MAX_LENGTH) {
    return `ADMIN_USERNAME must be ${USERNAME_MIN_LENGTH} to ${USERNAME_MAX_LENGTH} characters long`;
  }
  if (!USERNAME_PATTERN.test(username)) {
    return 'ADMIN_USERNAME can contain letters, digits, underscore, dot and hyphen';
  }
  return checkPasswordStrength(password);
}

// Якщо користувач з вказаною поштою вже є, він отримує роль адміністратора.
// Інакше, коли в базі немає жодного адміністратора, створюється новий акаунт
async function ensureAdmin() {
  const email = normalize(process.env.ADMIN_EMAIL);
  const username = normalize(process.env.ADMIN_USERNAME);
  const password = process.env.ADMIN_PASSWORD ?? '';

  const existing = email ? await prisma.user.findUnique({ where: { email } }) : null;
  if (existing) {
    if (existing.role !== 'ADMIN') {
      await prisma.user.update({ where: { id: existing.id }, data: { role: 'ADMIN' } });
      console.log(`User ${existing.email} is now an administrator`);
    } else {
      console.log(`Administrator ${existing.email} already exists`);
    }
    return;
  }

  const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } });
  if (adminCount > 0) {
    console.log('An administrator already exists, nothing to create');
    return;
  }

  const problem = checkAdminInput({ email, username, password });
  if (problem) throw new Error(problem);

  const taken = await prisma.user.findUnique({ where: { username } });
  if (taken) throw new Error('ADMIN_USERNAME is already used by another account');

  const passwordHash = await hashPassword(password);
  await prisma.user.create({
    data: { email, username, passwordHash, role: 'ADMIN' },
  });
  console.log(`Administrator ${email} created`);
}

async function main() {
  await ensureSyncState();
  await ensureAdmin();
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());