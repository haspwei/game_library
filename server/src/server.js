import app from './app.js';
import config from './config/index.js';
import { prisma } from './db.js';
import { startSyncJob, stopSyncJob } from './jobs/syncJob.js';

// Скільки мілісекунд сервер чекає завершення поточних запитів при зупинці
const SHUTDOWN_TIMEOUT_MS = 10000;

// Точка входу: запускає сервер і планувальник синхронізації.
// Збірка сервера знаходиться в app.js
const server = app.listen(config.port, () => {
  console.log(`Server is running on port ${config.port}`);
  startSyncJob();
});

server.on('error', (error) => {
  console.error('Server could not start:', error.message);
  process.exit(1);
});

let shuttingDown = false;

// Зупиняє планувальник, перестає приймати запити, закриває з'єднання з базою
// і завершує процес. Якщо щось зависло, процес завершується примусово
async function shutdown(reason, exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Shutting down (${reason})`);

  const forceTimer = setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS);
  forceTimer.unref();

  let code = exitCode;

  try {
    await stopSyncJob();
    server.closeIdleConnections();
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  } catch (error) {
    console.error('Error during shutdown:', error);
    code = 1;
  }

  process.exit(code);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Необроблена відмова проміса лише записується в журнал: один збійний запит
// не має зупиняти весь сервер
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
});

// Після неперехопленої помилки стан процесу невідомий, тому сервер завершується
// і його має перезапустити менеджер процесів
process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
  void shutdown('uncaughtException', 1);
});