import { describe, it, expect } from 'vitest';
import {
  MIN_POINTS,
  MAX_POINTS,
  isValidPoints,
  toHalfPoints,
  fromHalfPoints,
} from '../../src/utils/ratingScale.js';

describe('isValidPoints', () => {
  it.each([0.5, 1, 5.5, 7.5, 10])('приймає допустиму оцінку %s', (value) => {
    expect(isValidPoints(value)).toBe(true);
  });

  it.each([0, 0.4, 0.75, 10.5, 11, -1])('відхиляє значення поза шкалою або з іншим кроком %s', (value) => {
    expect(isValidPoints(value)).toBe(false);
  });

  it.each([NaN, Infinity, '5', null, undefined, [], {}])('відхиляє не число %s', (value) => {
    expect(isValidPoints(value)).toBe(false);
  });

  it('межі шкали збігаються з очікуваними', () => {
    expect(MIN_POINTS).toBe(0.5);
    expect(MAX_POINTS).toBe(10);
  });
});

describe('перетворення половинок балу', () => {
  it('перетворює бали в значення для бази', () => {
    expect(toHalfPoints(0.5)).toBe(1);
    expect(toHalfPoints(7.5)).toBe(15);
    expect(toHalfPoints(10)).toBe(20);
  });

  it('перетворює значення з бази в бали', () => {
    expect(fromHalfPoints(1)).toBe(0.5);
    expect(fromHalfPoints(15)).toBe(7.5);
    expect(fromHalfPoints(20)).toBe(10);
  });

  it('обернене перетворення повертає початкове значення', () => {
    for (let points = MIN_POINTS; points <= MAX_POINTS; points += 0.5) {
      expect(fromHalfPoints(toHalfPoints(points))).toBe(points);
    }
  });
});