import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { api, bearer, closeDatabase, createGame, createUser, prisma, resetDatabase } from './helpers.js';

let alice;

beforeEach(async () => {
  await resetDatabase();
  alice = await createUser({ username: 'alice' });
});

afterAll(closeDatabase);

describe('рекомендації', () => {
  it('радять схожі ігри за жанрами, найближчі першими, і не радять ігри з бібліотеки', async () => {
    const owned = await createGame({ title: 'Owned RPG', genres: ['RPG'], platforms: ['PC'] });
    const sameGenreAndPlatform = await createGame({ title: 'Close match', genres: ['RPG'], platforms: ['PC'], rating: 9 });
    const sameGenreOtherPlatform = await createGame({ title: 'Other platform', genres: ['RPG'], platforms: ['Console'], rating: 9 });
    await createGame({ title: 'Puzzle game', genres: ['Puzzle'], platforms: ['Mobile'], rating: 9 });

    await prisma.libraryEntry.create({ data: { userId: alice.user.id, gameId: owned.id, status: 'COMPLETED' } });

    const res = await api().get('/api/library/recommendations').set(bearer(alice.token));

    expect(res.status).toBe(200);
    expect(res.body.libraryEmpty).toBe(false);
    expect(res.body.items.map((item) => item.id)).toEqual([sameGenreAndPlatform.id, sameGenreOtherPlatform.id]);
    expect(res.body.items[0].reason).toBeDefined();
  });

  it('для кожного користувача рекомендації свої', async () => {
    const bob = await createUser({ username: 'bob' });
    const rpg = await createGame({ title: 'RPG', genres: ['RPG'], platforms: ['PC'] });
    const puzzle = await createGame({ title: 'Puzzle', genres: ['Puzzle'], platforms: ['PC'] });
    const otherRpg = await createGame({ title: 'Another RPG', genres: ['RPG'], platforms: ['PC'] });
    const otherPuzzle = await createGame({ title: 'Another puzzle', genres: ['Puzzle'], platforms: ['PC'] });

    await prisma.libraryEntry.create({ data: { userId: alice.user.id, gameId: rpg.id, status: 'COMPLETED' } });
    await prisma.libraryEntry.create({ data: { userId: bob.user.id, gameId: puzzle.id, status: 'COMPLETED' } });

    const forAlice = await api().get('/api/library/recommendations').set(bearer(alice.token));
    const forBob = await api().get('/api/library/recommendations').set(bearer(bob.token));

    expect(forAlice.body.items.map((item) => item.id)).toEqual([otherRpg.id]);
    expect(forBob.body.items.map((item) => item.id)).toEqual([otherPuzzle.id]);
  });
});