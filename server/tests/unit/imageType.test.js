import { describe, it, expect } from 'vitest';
import { detectImageType } from '../../src/utils/imageType.js';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe('detectImageType', () => {
  it('розпізнає JPEG за першими трьома байтами', () => {
    expect(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]))).toBe('jpg');
  });

  it('розпізнає PNG за повним підписом', () => {
    expect(detectImageType(Buffer.from([...PNG_SIGNATURE, 0x00, 0x00]))).toBe('png');
  });

  it('розпізнає PNG, що складається лише з підпису', () => {
    expect(detectImageType(Buffer.from(PNG_SIGNATURE))).toBe('png');
  });

  it('не вважає зображенням GIF', () => {
    expect(detectImageType(Buffer.from('GIF89a', 'ascii'))).toBeNull();
  });

  it('не вважає зображенням звичайний текст', () => {
    expect(detectImageType(Buffer.from('just some text', 'utf8'))).toBeNull();
  });

  it('не вважає зображенням HTML зі скриптом', () => {
    expect(detectImageType(Buffer.from('<script>alert(1)</script>', 'utf8'))).toBeNull();
  });

  it('для порожнього буфера повертає null', () => {
    expect(detectImageType(Buffer.alloc(0))).toBeNull();
  });

  it('для надто короткого JPEG повертає null', () => {
    expect(detectImageType(Buffer.from([0xff, 0xd8]))).toBeNull();
  });

  it('для обрізаного підпису PNG повертає null', () => {
    expect(detectImageType(Buffer.from(PNG_SIGNATURE.slice(0, 7)))).toBeNull();
  });

  it('для підпису PNG з однією помилкою повертає null', () => {
    const broken = [...PNG_SIGNATURE];
    broken[7] = 0x0b;

    expect(detectImageType(Buffer.from(broken))).toBeNull();
  });
});