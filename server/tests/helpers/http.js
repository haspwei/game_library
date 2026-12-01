import { vi } from 'vitest';

// Підставна відповідь Express: запам'ятовує код і тіло відповіді
export function createRes() {
  const res = { statusCode: 200, body: undefined };

  res.status = vi.fn((code) => {
    res.statusCode = code;
    return res;
  });
  res.json = vi.fn((body) => {
    res.body = body;
    return res;
  });

  return res;
}

// Запускає обробник із підставними res і next та повертає їх разом із req
export async function run(handler, req = {}) {
  const res = createRes();
  const next = vi.fn();

  await handler(req, res, next);

  return { req, res, next };
}