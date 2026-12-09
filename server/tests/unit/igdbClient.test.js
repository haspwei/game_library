import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Файл .env у цих тестах не читається, ключі задаються явно
vi.mock('dotenv/config', () => ({}));

const CREDENTIAL_KEYS = ['GAMES_API_CLIENT_ID', 'GAMES_API_CLIENT_SECRET'];
const ORIGINAL_ENV = Object.fromEntries(CREDENTIAL_KEYS.map((key) => [key, process.env[key]]));

const OPTIONS = { minRatings: 5, releasedBefore: 1700000000 };

// Відповідь сервера у вигляді, який читає код клієнта
function reply(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

const tokenReply = () => reply(200, { access_token: 'token', expires_in: 3600 });

let fetchMock;

// Клієнт завантажується заново в кожному тесті, щоб збережений токен не переходив між тестами
async function loadClient({ withKeys = true } = {}) {
  vi.resetModules();
  if (withKeys) {
    process.env.GAMES_API_CLIENT_ID = 'test-id';
    process.env.GAMES_API_CLIENT_SECRET = 'test-secret';
  } else {
    for (const key of CREDENTIAL_KEYS) delete process.env[key];
  }
  return import('../../src/services/igdbClient.js');
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  // Підміняються лише паузи між спробами, щоб тести не чекали секунди
  vi.useFakeTimers({ toFake: ['setTimeout'] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  for (const key of CREDENTIAL_KEYS) {
    if (ORIGINAL_ENV[key] === undefined) delete process.env[key];
    else process.env[key] = ORIGINAL_ENV[key];
  }
});

describe('запити до IGDB', () => {
  it('повертає кількість ігор і передає умову відбору та токен', async () => {
    fetchMock.mockResolvedValueOnce(tokenReply()).mockResolvedValueOnce(reply(200, { count: 7 }));
    const { countGames } = await loadClient();

    expect(await countGames(OPTIONS)).toBe(7);

    const [url, options] = fetchMock.mock.calls[1];
    expect(url).toBe('https://api.igdb.com/v4/games/count');
    expect(options.headers.Authorization).toBe('Bearer token');
    expect(options.body).toContain('total_rating_count > 5');
  });

  it('отримує токен один раз для кількох запитів', async () => {
    fetchMock
      .mockResolvedValueOnce(tokenReply())
      .mockResolvedValueOnce(reply(200, { count: 1 }))
      .mockResolvedValueOnce(reply(200, { count: 2 }));
    const { countGames } = await loadClient();

    await countGames(OPTIONS);
    await countGames(OPTIONS);

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('повторює запит після відповіді 503 і повертає дані', async () => {
    fetchMock
      .mockResolvedValueOnce(tokenReply())
      .mockResolvedValueOnce(reply(503, { error: 'busy' }))
      .mockResolvedValueOnce(reply(200, [{ id: 1 }]));
    const { fetchGamesPage } = await loadClient();

    const result = fetchGamesPage(0, 10, OPTIONS);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(await result).toEqual([{ id: 1 }]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('повторює запит після збою мережі', async () => {
    fetchMock
      .mockResolvedValueOnce(tokenReply())
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(reply(200, []));
    const { fetchGamesPage } = await loadClient();

    const result = fetchGamesPage(0, 10, OPTIONS);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(await result).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('після трьох невдалих спроб повертає помилку', async () => {
    fetchMock
      .mockResolvedValueOnce(tokenReply())
      .mockResolvedValue(reply(500, { error: 'down' }));
    const { fetchGamesPage } = await loadClient();

    const outcome = expect(fetchGamesPage(0, 10, OPTIONS)).rejects.toThrow('IGDB request failed: 500');
    await vi.advanceTimersByTimeAsync(10_000);
    await outcome;

    // Один запит токена і три спроби
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('не повторює запит, який відхилено через помилку в самому запиті', async () => {
    fetchMock.mockResolvedValueOnce(tokenReply()).mockResolvedValueOnce(reply(400, { error: 'bad' }));
    const { fetchGamesPage } = await loadClient();

    await expect(fetchGamesPage(0, 10, OPTIONS)).rejects.toThrow('400');

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('після відповіді 401 отримує новий токен і повторює запит', async () => {
    fetchMock
      .mockResolvedValueOnce(tokenReply())
      .mockResolvedValueOnce(reply(401, { error: 'expired' }))
      .mockResolvedValueOnce(tokenReply())
      .mockResolvedValueOnce(reply(200, { count: 3 }));
    const { countGames } = await loadClient();

    const result = countGames(OPTIONS);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(await result).toBe(3);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('без ключів доступу одразу повертає помилку і нічого не надсилає', async () => {
    const { countGames } = await loadClient({ withKeys: false });

    await expect(countGames(OPTIONS)).rejects.toThrow('GAMES_API_CLIENT_ID');

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('час проходження', () => {
  it('переводить секунди в хвилини й пропускає ігри без даних', async () => {
    fetchMock.mockResolvedValueOnce(tokenReply()).mockResolvedValueOnce(
      reply(200, [
        { game_id: 1, normally: 7200 },
        { game_id: 2, normally: 0 },
        { game_id: 3 },
        { game_id: 4, normally: 10 },
      ])
    );
    const { fetchTimesToBeat } = await loadClient();

    const times = await fetchTimesToBeat([1, '2', 3, 4, 'abc']);

    expect([...times]).toEqual([
      [1, 120],
      [4, 1],
    ]);
    expect(fetchMock.mock.calls[1][1].body).toContain('game_id = (1,2,3,4)');
  });

  it('ділить великий список ігор на порції по 500', async () => {
    fetchMock
      .mockResolvedValueOnce(tokenReply())
      .mockResolvedValueOnce(reply(200, []))
      .mockResolvedValueOnce(reply(200, []));
    const { fetchTimesToBeat } = await loadClient();

    const ids = Array.from({ length: 501 }, (_, i) => i + 1);
    await fetchTimesToBeat(ids);

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][1].body).toContain('game_id = (501)');
  });
});

describe('перетворення гри з IGDB', () => {
  const raw = {
    id: 77,
    name: '\u200BHades  II ',
    summary: 'Description',
    first_release_date: 1700000000,
    total_rating: 85.4,
    total_rating_count: 120,
    cover: { image_id: 'co1' },
    genres: [{ name: 'RPG' }, { name: 'RPG' }, { name: 'Action' }],
    platforms: [{ name: 'PC' }],
    involved_companies: [
      { developer: true, publisher: false, company: { name: 'Supergiant' } },
      { developer: true, publisher: true, company: { name: 'Supergiant' } },
      { developer: false, publisher: true, company: { name: 'Publisher X' } },
    ],
    screenshots: Array.from({ length: 8 }, (_, i) => ({ image_id: `sc${i}` })),
  };

  it('переводить поля у формат бази даних', async () => {
    const { mapIgdbGame } = await loadClient();

    const game = mapIgdbGame(raw);

    expect(game.externalId).toBe(77);
    expect(game.fields.title).toBe('Hades II');
    expect(game.fields.externalRating).toBe(8.5);
    expect(game.fields.externalRatingCount).toBe(120);
    expect(game.fields.coverUrl).toBe('https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co1.jpg');
    expect(game.fields.releaseDate).toEqual(new Date(1700000000 * 1000));
    expect(game.fields.developer).toBe('Supergiant');
    expect(game.fields.publisher).toBe('Supergiant, Publisher X');
    expect(game.genres).toEqual(['RPG', 'Action']);
    expect(game.platforms).toEqual(['PC']);
    expect(game.screenshots).toHaveLength(6);
    expect(game.screenshots[0]).toBe('https://images.igdb.com/igdb/image/upload/t_screenshot_big/sc0.jpg');
  });

  it('підставляє порожні значення, коли даних немає', async () => {
    const { mapIgdbGame } = await loadClient();

    const game = mapIgdbGame({ id: 1, name: 'Game' });

    expect(game.fields).toEqual({
      title: 'Game',
      description: null,
      coverUrl: null,
      releaseDate: null,
      developer: null,
      publisher: null,
      externalRating: null,
      externalRatingCount: 0,
    });
    expect(game.genres).toEqual([]);
    expect(game.platforms).toEqual([]);
    expect(game.screenshots).toEqual([]);
  });
});