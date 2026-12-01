import { describe, it, expect } from 'vitest';
import { parseId } from '../../src/utils/parseId.js';

describe('parseId', () => {
  it('приймає додатне число', () => {
    expect(parseId(7)).toBe(7);
  });

  it('приймає рядок із цифрами', () => {
    expect(parseId('42')).toBe(42);
  });

  it('приймає найбільший id колонки Int', () => {
    expect(parseId('2147483647')).toBe(2147483647);
  });

  it('відхиляє значення більше за межу Int', () => {
    expect(parseId('2147483648')).toBeNull();
  });

  it.each([0, '0', -1, '-1'])('відхиляє нуль і від\'ємні значення %s', (value) => {
    expect(parseId(value)).toBeNull();
  });

  it.each([1.5, '1.5', 'abc', '12abc', ' 5', '', NaN, Infinity])('відхиляє нецілі та некоректні значення %s', (value) => {
    expect(parseId(value)).toBeNull();
  });

  it.each([null, undefined, [], {}, true])('відхиляє значення іншого типу %s', (value) => {
    expect(parseId(value)).toBeNull();
  });
});