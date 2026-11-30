// Тип зображення за першими байтами файлу. Розширенню й заголовку Content-Type
// довіряти не можна, їх задає клієнт. Повертає 'jpg', 'png' або null
export function detectImageType(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }

  const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buffer.length >= pngSignature.length && pngSignature.every((byte, i) => buffer[i] === byte)) {
    return 'png';
  }

  return null;
}