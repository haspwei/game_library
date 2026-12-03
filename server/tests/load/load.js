import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const SEARCH_TERMS = ['witcher', 'mario', 'zelda', 'dark', 'war', 'space'];

// 100 одночасних користувачів: розгін за 30 секунд, утримання хвилину, спад за 10 секунд.
// Вимоги до часу відповіді перевіряються окремо для кожного типу запиту
export const options = {
  stages: [
    { duration: '30s', target: 100 },
    { duration: '60s', target: 100 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<2000'],
    'http_req_duration{endpoint:catalog}': ['p(95)<2000'],
    'http_req_duration{endpoint:search}': ['p(95)<2000'],
    'http_req_duration{endpoint:game}': ['p(95)<2000'],
    'http_req_duration{endpoint:library}': ['p(95)<2000'],
    'http_req_duration{endpoint:recommendations}': ['p(95)<2000'],
  },
};

function authHeaders(token) {
  return { ...JSON_HEADERS, Authorization: `Bearer ${token}` };
}

function get(path, endpoint, token) {
  const params = { tags: { endpoint }, headers: token ? authHeaders(token) : {} };
  const res = http.get(`${BASE_URL}${path}`, params);
  check(res, { [`${endpoint} returns 200`]: (r) => r.status === 200 });
  return res;
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// Виконується один раз перед тестом: створює тимчасового користувача,
// збирає номери ігор з кількох сторінок каталогу і додає частину з них до бібліотеки,
// щоб рекомендації рахувалися по-справжньому
export function setup() {
  const suffix = Date.now().toString(36);
  const password = 'LoadTest12345';

  const registration = http.post(
    `${BASE_URL}/api/auth/register`,
    JSON.stringify({
      username: `load_${suffix}`,
      email: `load_${suffix}@example.com`,
      password,
      confirmPassword: password,
    }),
    { headers: JSON_HEADERS },
  );
  if (registration.status !== 201) {
    throw new Error(`Registration failed with status ${registration.status}`);
  }
  const token = registration.json('token');

  const gameIds = [];
  for (let page = 1; page <= 5; page += 1) {
    const items = http.get(`${BASE_URL}/api/games?page=${page}`).json('items') || [];
    for (const item of items) gameIds.push(item.id);
  }
  if (gameIds.length === 0) throw new Error('The catalog is empty, import games first');

  for (const gameId of gameIds.slice(0, 12)) {
    http.post(`${BASE_URL}/api/library`, JSON.stringify({ gameId, status: 'COMPLETED' }), {
      headers: authHeaders(token),
    });
  }

  return { token, password, gameIds };
}

// Один прохід віртуального користувача: каталог, пошук, сторінка гри, бібліотека, рекомендації
export default function (data) {
  get('/api/games', 'catalog');
  sleep(1);

  get(`/api/games?q=${pick(SEARCH_TERMS)}`, 'search');
  sleep(1);

  get(`/api/games/${pick(data.gameIds)}`, 'game');
  sleep(1);

  get('/api/library', 'library', data.token);
  sleep(1);

  get('/api/library/recommendations', 'recommendations', data.token);
  sleep(1);
}

// Виконується один раз після тесту: видаляє тимчасового користувача разом з його даними
export function teardown(data) {
  http.del(`${BASE_URL}/api/profile`, JSON.stringify({ password: data.password }), {
    headers: authHeaders(data.token),
  });
}