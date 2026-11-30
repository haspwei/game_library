import nodemailer from 'nodemailer';
import config from '../config/index.js';

let transportPromise = null;

// Створює відправника листів. З SMTP_HOST це реальний сервер, без нього
// автоматично створюється тестовий акаунт Ethereal, листи з якого нікуди не доходять
async function createTransport() {
  const { host, port, user, password, from } = config.smtp;

  if (host) {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user ? { user, pass: password } : undefined,
    });
    return { transporter, from: from || user, isTest: false };
  }

  const account = await nodemailer.createTestAccount();
  const transporter = nodemailer.createTransport({
    host: account.smtp.host,
    port: account.smtp.port,
    secure: account.smtp.secure,
    auth: { user: account.user, pass: account.pass },
  });
  return { transporter, from: from || `Midnight Games <${account.user}>`, isTest: true };
}

// Відправник створюється один раз. Якщо створення не вдалось, наступний лист спробує знову
function getTransport() {
  if (!transportPromise) {
    transportPromise = createTransport().catch((error) => {
      transportPromise = null;
      throw error;
    });
  }
  return transportPromise;
}

// Надсилає лист із посиланням для скидання пароля.
// Нікнейм містить лише літери, цифри та символи _ . -, тому безпечний для вставки в HTML
export async function sendPasswordResetEmail({ to, username, link }) {
  const { transporter, from, isTest } = await getTransport();
  const minutes = config.resetTtlMinutes;

  const text = [
    `Hello, ${username}!`,
    '',
    'We received a request to reset the password for your Midnight Games account.',
    `Open this link to choose a new password. It works once and expires in ${minutes} minutes:`,
    link,
    '',
    'If you did not request this, you can ignore this email. Your password stays the same.',
  ].join('\n');

  const html = `
    <p>Hello, ${username}!</p>
    <p>We received a request to reset the password for your Midnight Games account.</p>
    <p>
      <a href="${link}">Choose a new password</a><br />
      The link works once and expires in ${minutes} minutes.
    </p>
    <p>If you did not request this, you can ignore this email. Your password stays the same.</p>
  `;

  const info = await transporter.sendMail({
    from,
    to,
    subject: 'Reset your Midnight Games password',
    text,
    html,
  });

  if (isTest) {
    console.log(`[mail] Test mode. Open the letter: ${nodemailer.getTestMessageUrl(info)}`);
    console.log(`[mail] Reset link: ${link}`);
  } else {
    console.log(`[mail] Reset email accepted by ${config.smtp.host} for ${to}`);
  }
}