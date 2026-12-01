import { describe, it, expect } from 'vitest';
import { normalize } from '../../src/utils/normalize.js';

describe('normalize', () => {
  it('прибирає пробіли на краях і переводить у малі літери', () => {
    expect(normalize('  User@Mail.COM ')).toBe('user@mail.com');
  });

  it('не змінює пробіли всередині рядка', () => {
    expect(normalize('Some Name')).toBe('some name');
  });

  it('для порожнього рядка повертає порожній рядок', () => {
    expect(normalize('')).toBe('');
  });

  it.each([null, undefined, 5, true, {}, []])('для не рядка %s повертає порожній рядок', (value) => {
    expect(normalize(value)).toBe('');
  });
});