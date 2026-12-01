import { describe, it, expect, vi, afterEach } from 'vitest';
import { run, createRes } from '../helpers/http.js';
import { requireAdmin } from '../../src/middleware/requireAdmin.js';
import { notFound, errorHandler } from '../../src/middleware/errorHandler.js';

vi.mock('../../src/services/syncLock.js', () => ({ isSyncRunning: vi.fn() }));

const { isSyncRunning } = await import('../../src/services/syncLock.js');
const { requireNoSync } = await import('../../src/middleware/requireNoSync.js');

afterEach(() => {
  vi.restoreAllMocks();
});

describe('requireAdmin', () => {
  it('пропускає адміністратора', async () => {
    const { next, res } = await run(requireAdmin, { user: { role: 'ADMIN' } });

    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it.each([
    ['звичайного користувача', { user: { role: 'USER' } }],
    ['користувача без ролі', { user: {} }],
    ['запит без користувача', {}],
  ])('забороняє доступ для %s', async (_name, req) => {
    const { res, next } = await run(requireAdmin, req);

    expect(res.statusCode).toBe(403);
    expect(res.body.error).toBe('Administrator access required');
    expect(next).not.toHaveBeenCalled();
  });
});

describe('requireNoSync', () => {
  it('пропускає запит, коли синхронізації немає', async () => {
    isSyncRunning.mockResolvedValue(false);

    const { next, res } = await run(requireNoSync, {});

    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('повертає 423, поки йде синхронізація', async () => {
    isSyncRunning.mockResolvedValue(true);

    const { next, res } = await run(requireNoSync, {});

    expect(res.statusCode).toBe(423);
    expect(res.body.error).toMatch(/synchronized/);
    expect(next).not.toHaveBeenCalled();
  });
});

describe('notFound', () => {
  it('повертає 404', () => {
    const res = createRes();

    notFound({}, res);

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: 'Not found' });
  });
});

describe('errorHandler', () => {
  it('повертає 400 для некоректного JSON', () => {
    const res = createRes();

    errorHandler({ type: 'entity.parse.failed' }, {}, res, vi.fn());

    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: 'Request body is not valid JSON' });
  });

  it('повертає 413 для надто великого тіла запиту', () => {
    const res = createRes();

    errorHandler({ type: 'entity.too.large' }, {}, res, vi.fn());

    expect(res.statusCode).toBe(413);
    expect(res.body).toEqual({ error: 'Request body is too large' });
  });

  it('для інших помилок повертає 500 без деталей', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = createRes();

    errorHandler(new Error('connection to database failed'), {}, res, vi.fn());

    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ error: 'Internal server error' });
    expect(JSON.stringify(res.body)).not.toMatch(/database/);
    expect(log).toHaveBeenCalledOnce();
  });
});