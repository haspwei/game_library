// Відповідь на запит до неіснуючої адреси
export function notFound(req, res) {
  res.status(404).json({ error: 'Not found' });
}

// Обробка всіх необроблених помилок, включно з асинхронними контролерами
// (Express 5 передає їх сюди сам, try/catch у контролерах не потрібен).
// Помилки розбору тіла запиту мають свої відповіді, решта дає 500.
// Деталі пишемо лише в консоль сервера, користувач бачить загальне повідомлення.
// Четвертий параметр обов'язковий: за ним Express розпізнає обробник помилок
export function errorHandler(err, req, res, _next) {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large' });
  }

  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
}