import { describe, it, expect } from 'vitest';
import { run } from '../helpers/http.js';
import { validateGame } from '../../src/middleware/validateGame.js';

// Дані гри приходять рядком JSON у полі data форми multipart
function gameRequest(data) {
  return { body: { data: JSON.stringify(data) } };
}

const validGame = {
  title: 'Hades',
  genres: ['Action'],
  platforms: ['PC'],
};

async function validate(changes) {
  return run(validateGame, gameRequest({ ...validGame, ...changes }));
}

function expectField(result, field, message) {
  expect(result.res.statusCode).toBe(400);
  expect(result.next).not.toHaveBeenCalled();
  expect(result.res.body.fields[field]).toMatch(message);
}

describe('validateGame: запит у цілому', () => {
  it('приймає мінімальні дані й заповнює відсутні поля', async () => {
    const { req, next } = await run(validateGame, gameRequest(validGame));

    expect(next).toHaveBeenCalledOnce();
    expect(req.body).toEqual({
      title: 'Hades',
      description: null,
      releaseDate: null,
      developer: null,
      publisher: null,
      playtime: null,
      genres: ['Action'],
      platforms: ['PC'],
      coverUrl: undefined,
    });
  });

  it('приймає повні дані та перетворює типи', async () => {
    const { req, next } = await run(
      validateGame,
      gameRequest({
        title: '  Hades  ',
        description: 'Line one\r\n\r\n\r\nLine two',
        releaseDate: '2020-09-17',
        developer: ' Supergiant Games ',
        publisher: 'Supergiant Games',
        playtime: '1200',
        genres: ['Action', 'Roguelike'],
        platforms: ['PC', 'Switch'],
        coverUrl: ' https://images.example.com/hades.jpg ',
      }),
    );

    expect(next).toHaveBeenCalledOnce();
    expect(req.body.title).toBe('Hades');
    expect(req.body.description).toBe('Line one\n\nLine two');
    expect(req.body.releaseDate).toEqual(new Date(Date.UTC(2020, 8, 17)));
    expect(req.body.developer).toBe('Supergiant Games');
    expect(req.body.playtime).toBe(1200);
    expect(req.body.coverUrl).toBe('https://images.example.com/hades.jpg');
  });

  it.each([
    ['тіла немає', {}],
    ['поля data немає', { body: {} }],
    ['data не є рядком', { body: { data: { title: 'x' } } }],
    ['JSON некоректний', { body: { data: '{broken' } }],
    ['JSON є масивом', { body: { data: '[]' } }],
    ['JSON є null', { body: { data: 'null' } }],
  ])('відхиляє запит, коли %s', async (_name, request) => {
    const result = await run(validateGame, request);

    expect(result.res.statusCode).toBe(400);
    expect(result.res.body.error).toBe('Game data is missing or invalid');
    expect(result.next).not.toHaveBeenCalled();
  });

  it('повертає помилки кількох полів одночасно', async () => {
    const result = await run(validateGame, gameRequest({ title: '' }));

    expect(result.res.statusCode).toBe(400);
    expect(Object.keys(result.res.body.fields).sort()).toEqual(['genres', 'platforms', 'title']);
  });
});

describe('validateGame: текстові поля', () => {
  it('вимагає назву', async () => {
    expectField(await validate({ title: '   ' }), 'title', /Enter a title/);
  });

  it('прибирає керівні символи й зайві пробіли з назви', async () => {
    const { req } = await validate({ title: 'Ha\u0000des   Game\n' });

    expect(req.body.title).toBe('Hades Game');
  });

  it('приймає назву із 200 символів і відхиляє із 201', async () => {
    const ok = await validate({ title: 'a'.repeat(200) });
    const bad = await validate({ title: 'a'.repeat(201) });

    expect(ok.next).toHaveBeenCalledOnce();
    expectField(bad, 'title', /at most 200/);
  });

  it('приймає опис із 5000 символів і відхиляє із 5001', async () => {
    const ok = await validate({ description: 'a'.repeat(5000) });
    const bad = await validate({ description: 'a'.repeat(5001) });

    expect(ok.next).toHaveBeenCalledOnce();
    expectField(bad, 'description', /at most 5000/);
  });

  it('порожній опис зберігається як null', async () => {
    const { req } = await validate({ description: '   ' });

    expect(req.body.description).toBeNull();
  });

  it('відхиляє розробника й видавця довших за 200 символів', async () => {
    expectField(await validate({ developer: 'a'.repeat(201) }), 'developer', /at most 200/);
    expectField(await validate({ publisher: 'a'.repeat(201) }), 'publisher', /at most 200/);
  });
});

describe('validateGame: дата виходу', () => {
  it.each([undefined, null, ''])('значення %s означає, що дати немає', async (releaseDate) => {
    const { req, next } = await validate({ releaseDate });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body.releaseDate).toBeNull();
  });

  it('приймає 29 лютого у високосному році', async () => {
    const { req } = await validate({ releaseDate: '2024-02-29' });

    expect(req.body.releaseDate).toEqual(new Date(Date.UTC(2024, 1, 29)));
  });

  it.each(['2023-02-29', '2020-02-30', '2020-13-01', '2020-04-31', '2020-00-10'])('відхиляє неіснуючу дату %s', async (releaseDate) => {
    expectField(await validate({ releaseDate }), 'releaseDate', /real date/);
  });

  it.each(['17.09.2020', '2020-9-17', 'yesterday', '2020/09/17'])('відхиляє формат %s', async (releaseDate) => {
    expectField(await validate({ releaseDate }), 'releaseDate', /YYYY-MM-DD/);
  });

  it('відхиляє значення, яке не є рядком', async () => {
    expectField(await validate({ releaseDate: 20200917 }), 'releaseDate', /YYYY-MM-DD/);
  });

  it.each(['1949-12-31', '2101-01-01'])('відхиляє рік поза межами 1950 до 2100: %s', async (releaseDate) => {
    expectField(await validate({ releaseDate }), 'releaseDate', /Year must be from 1950 to 2100/);
  });

  it('приймає крайні роки', async () => {
    const first = await validate({ releaseDate: '1950-01-01' });
    const last = await validate({ releaseDate: '2100-12-31' });

    expect(first.next).toHaveBeenCalledOnce();
    expect(last.next).toHaveBeenCalledOnce();
  });
});

describe('validateGame: час проходження', () => {
  it.each([undefined, null, ''])('значення %s означає, що часу немає', async (playtime) => {
    const { req } = await validate({ playtime });

    expect(req.body.playtime).toBeNull();
  });

  it.each([
    [1, 1],
    ['90', 90],
    [' 90 ', 90],
    [600000, 600000],
  ])('приймає %s', async (input, expected) => {
    const { req, next } = await validate({ playtime: input });

    expect(next).toHaveBeenCalledOnce();
    expect(req.body.playtime).toBe(expected);
  });

  it.each([0, -5, 600001, 1.5, 'abc', '1.5', '-3', true, {}])('відхиляє %s', async (playtime) => {
    expectField(await validate({ playtime }), 'playtime', /whole number of minutes/);
  });
});

describe('validateGame: жанри та платформи', () => {
  it.each([undefined, [], ['', '   '], 'Action', null])('жанри %j відхиляються', async (genres) => {
    expectField(await validate({ genres }), 'genres', /Choose at least one genre/);
  });

  it.each([undefined, [], ['  ']])('платформи %j відхиляються', async (platforms) => {
    expectField(await validate({ platforms }), 'platforms', /Choose at least one platform/);
  });

  it('прибирає дублікати без урахування регістру і лишає першу написання', async () => {
    const { req } = await validate({ genres: ['Action', 'ACTION', 'action', 'RPG'] });

    expect(req.body.genres).toEqual(['Action', 'RPG']);
  });

  it('стискає зайві пробіли всередині назви', async () => {
    const { req } = await validate({ genres: ['Role   playing'] });

    expect(req.body.genres).toEqual(['Role playing']);
  });

  it('пропускає порожні й нетекстові елементи', async () => {
    const { req } = await validate({ genres: ['', 5, null, 'Action'] });

    expect(req.body.genres).toEqual(['Action']);
  });

  it('приймає назву із 60 символів і відхиляє із 61', async () => {
    const ok = await validate({ genres: ['a'.repeat(60)] });
    const bad = await validate({ genres: ['a'.repeat(61)] });

    expect(ok.next).toHaveBeenCalledOnce();
    expectField(bad, 'genres', /genre name can be at most 60/);
  });

  it('приймає 20 жанрів і відхиляє 21', async () => {
    const make = (count) => Array.from({ length: count }, (_, i) => `genre${i}`);

    const ok = await validate({ genres: make(20) });
    const bad = await validate({ genres: make(21) });

    expect(ok.next).toHaveBeenCalledOnce();
    expectField(bad, 'genres', /at most 20/);
  });

  it('приймає 30 платформ і відхиляє 31', async () => {
    const make = (count) => Array.from({ length: count }, (_, i) => `platform${i}`);

    const ok = await validate({ platforms: make(30) });
    const bad = await validate({ platforms: make(31) });

    expect(ok.next).toHaveBeenCalledOnce();
    expectField(bad, 'platforms', /at most 30/);
  });
});

describe('validateGame: обкладинка', () => {
  it('відсутнє поле залишає обкладинку без змін', async () => {
    const { req } = await validate({});

    expect(req.body.coverUrl).toBeUndefined();
  });

  it.each([null, '', '   '])('значення %j прибирає обкладинку', async (coverUrl) => {
    const { req } = await validate({ coverUrl });

    expect(req.body.coverUrl).toBeNull();
  });

  it('приймає адресу https', async () => {
    const { req } = await validate({ coverUrl: 'https://example.com/a.jpg' });

    expect(req.body.coverUrl).toBe('https://example.com/a.jpg');
  });

  it.each(['http://example.com/a.jpg', '/uploads/a.jpg', 'not a url', 'ftp://example.com/a.jpg', 'javascript:alert(1)'])(
    'відхиляє адресу %s',
    async (coverUrl) => {
      expectField(await validate({ coverUrl }), 'coverUrl', /valid https address/);
    },
  );

  it('відхиляє адресу довшу за 500 символів', async () => {
    const coverUrl = `https://example.com/${'a'.repeat(490)}`;

    expectField(await validate({ coverUrl }), 'coverUrl', /valid https address/);
  });

  it('відхиляє значення, яке не є текстом', async () => {
    expectField(await validate({ coverUrl: 123 }), 'coverUrl', /must be a text/);
  });
});