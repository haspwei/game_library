import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createTransport: vi.fn(),
  createTestAccount: vi.fn(),
  getTestMessageUrl: vi.fn(),
}));

// Справжня пошта не використовується, відправник підмінений
vi.mock('nodemailer', () => ({ default: mocks }));
vi.mock('dotenv/config', () => ({}));

const SMTP_KEYS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM'];
const ORIGINAL_ENV = Object.fromEntries(SMTP_KEYS.map((key) => [key, process.env[key]]));

const LETTER = {
  to: 'alice@example.com',
  username: 'alice',
  link: 'https://example.com/reset-password?token=abc',
};

const TEST_ACCOUNT = {
  user: 'ethereal-user',
  pass: 'ethereal-pass',
  smtp: { host: 'smtp.ethereal.email', port: 587, secure: false },
};

// Сервіс завантажується заново, бо відправник зберігається в самому модулі
async function loadService(env = {}) {
  vi.resetModules();
  for (const key of SMTP_KEYS) delete process.env[key];
  Object.assign(process.env, env);
  return import('../../src/services/emailService.js');
}

beforeEach(() => {
  mocks.createTransport.mockReset();
  mocks.createTestAccount.mockReset();
  mocks.getTestMessageUrl.mockReset();
  mocks.getTestMessageUrl.mockReturnValue('https://ethereal.example/message/1');
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const key of SMTP_KEYS) {
    if (ORIGINAL_ENV[key] === undefined) delete process.env[key];
    else process.env[key] = ORIGINAL_ENV[key];
  }
});

describe('лист для скидання пароля', () => {
  it('надсилається через налаштований SMTP-сервер з посиланням і нікнеймом', async () => {
    const sendMail = vi.fn().mockResolvedValue({});
    mocks.createTransport.mockReturnValue({ sendMail });
    const { sendPasswordResetEmail } = await loadService({
      SMTP_HOST: 'smtp.example.com',
      SMTP_USER: 'sender',
      SMTP_PASSWORD: 'secret',
      SMTP_FROM: 'Games <no-reply@example.com>',
    });

    await sendPasswordResetEmail(LETTER);

    expect(mocks.createTestAccount).not.toHaveBeenCalled();
    expect(mocks.createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.com',
      port: 587,
      secure: false,
      auth: { user: 'sender', pass: 'secret' },
    });

    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe(LETTER.to);
    expect(mail.from).toBe('Games <no-reply@example.com>');
    expect(mail.subject).toBe('Reset your Midnight Games password');
    expect(mail.text).toContain(LETTER.link);
    expect(mail.text).toContain('alice');
    expect(mail.html).toContain(`href="${LETTER.link}"`);
  });

  it('на порту 465 використовує захищене з\'єднання, а без логіна не передає авторизацію', async () => {
    mocks.createTransport.mockReturnValue({ sendMail: vi.fn().mockResolvedValue({}) });
    const { sendPasswordResetEmail } = await loadService({ SMTP_HOST: 'smtp.example.com', SMTP_PORT: '465' });

    await sendPasswordResetEmail(LETTER);

    expect(mocks.createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.com',
      port: 465,
      secure: true,
      auth: undefined,
    });
  });

  it('без SMTP-сервера використовує тестову пошту й пише в журнал посилання на лист', async () => {
    const sendMail = vi.fn().mockResolvedValue({});
    mocks.createTestAccount.mockResolvedValue(TEST_ACCOUNT);
    mocks.createTransport.mockReturnValue({ sendMail });
    const { sendPasswordResetEmail } = await loadService();

    await sendPasswordResetEmail(LETTER);

    expect(sendMail.mock.calls[0][0].from).toContain('ethereal-user');
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('https://ethereal.example/message/1'));
  });

  it('створює відправника один раз для кількох листів', async () => {
    mocks.createTestAccount.mockResolvedValue(TEST_ACCOUNT);
    mocks.createTransport.mockReturnValue({ sendMail: vi.fn().mockResolvedValue({}) });
    const { sendPasswordResetEmail } = await loadService();

    await sendPasswordResetEmail(LETTER);
    await sendPasswordResetEmail(LETTER);

    expect(mocks.createTestAccount).toHaveBeenCalledTimes(1);
  });

  it('після невдалого створення відправника наступний лист пробує знову', async () => {
    mocks.createTestAccount
      .mockRejectedValueOnce(new Error('network is down'))
      .mockResolvedValue(TEST_ACCOUNT);
    mocks.createTransport.mockReturnValue({ sendMail: vi.fn().mockResolvedValue({}) });
    const { sendPasswordResetEmail } = await loadService();

    await expect(sendPasswordResetEmail(LETTER)).rejects.toThrow('network is down');
    await expect(sendPasswordResetEmail(LETTER)).resolves.toBeUndefined();

    expect(mocks.createTestAccount).toHaveBeenCalledTimes(2);
  });

  it('передає помилку відправлення тому, хто викликав, щоб він її обробив', async () => {
    mocks.createTransport.mockReturnValue({ sendMail: vi.fn().mockRejectedValue(new Error('SMTP is unavailable')) });
    const { sendPasswordResetEmail } = await loadService({ SMTP_HOST: 'smtp.example.com' });

    await expect(sendPasswordResetEmail(LETTER)).rejects.toThrow('SMTP is unavailable');
  });
});