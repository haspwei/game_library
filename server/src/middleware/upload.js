import multer from 'multer';
import { detectImageType } from '../utils/imageType.js';

const MB = 1024 * 1024;
const MAX_AVATAR_BYTES = 2 * MB;
const MAX_COVER_BYTES = 5 * MB;

// Найбільший розмір текстового поля форми, наприклад JSON з даними гри
const MAX_FIELD_BYTES = 100 * 1024;

// Створює обробник одного файлу в полі field. Файл читається в пам'ять і на диск
// потрапляє лише після перевірки, тому відхилені файли не залишають слідів.
// Після успіху в req.file лежить буфер, а в req.file.ext розширення, визначене за вмістом.
// Якщо файл не обов'язковий і його немає, запит іде далі без req.file.
// Запити не у форматі multipart multer пропускає без змін
function createImageUpload({ field, maxBytes, maxFields, required }) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: maxFields, fieldSize: MAX_FIELD_BYTES },
  });

  return function handleUpload(req, res, next) {
    upload.single(field)(req, res, (error) => {
      if (error) {
        if (error.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: `Image must be at most ${maxBytes / MB} MB` });
        }
        // Усі інші помилки розбору означають пошкоджений або неправильний запит
        return res.status(400).json({ error: 'Could not read the uploaded file' });
      }

      if (!req.file) {
        if (required) return res.status(400).json({ error: 'Choose an image first' });
        return next();
      }

      const extension = detectImageType(req.file.buffer);
      if (!extension) {
        return res.status(400).json({ error: 'Only JPG and PNG images are allowed' });
      }

      req.file.ext = extension;
      next();
    });
  };
}

// Поле avatar, обов'язкове
export const uploadAvatar = createImageUpload({
  field: 'avatar',
  maxBytes: MAX_AVATAR_BYTES,
  maxFields: 5,
  required: true,
});

// Поле cover, необов'язкове. Разом з файлом приходить текстове поле data
export const uploadCover = createImageUpload({
  field: 'cover',
  maxBytes: MAX_COVER_BYTES,
  maxFields: 3,
  required: false,
});