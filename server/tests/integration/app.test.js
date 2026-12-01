import { describe, it, expect, afterAll } from 'vitest';
import { api, closeDatabase } from './helpers.js';

afterAll(closeDatabase);

describe('службові адреси', () => {
  it('перевірка стану повертає ok, коли база доступна', async () => {
    const res = await api().get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('неіснуюча адреса повертає 404 у форматі JSON', async () => {
    const res = await api().get('/api/unknown');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Not found' });
  });

  it('відповіді мають захисні заголовки і не розкривають Express', async () => {
    const res = await api().get('/api/health');

    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
  });

  it('CORS дозволяє лише адресу клієнта', async () => {
    const own = await api().get('/api/health').set('Origin', 'http://localhost:5173');
    const foreign = await api().get('/api/health').set('Origin', 'https://evil.example');

    expect(own.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(foreign.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });
});