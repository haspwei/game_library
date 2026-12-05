import { expect } from '@playwright/test';

export const PASSWORD = 'Password12345';

// Унікальний нікнейм, щоб повторні запуски не конфліктували
export function uniqueUsername() {
  return `user${Date.now().toString(36)}`;
}

// Кнопки входу й реєстрації в шапці
function authButton(page, name) {
  return page.locator('.navbar-actions').getByRole('button', { name });
}

// Форма у вікні входу й реєстрації. Кнопки з такими самими назвами є й на головній сторінці,
// тому пошук обмежено формою
function authForm(page) {
  return page.locator('form.auth-form');
}

// Реєструє нового користувача через вікно реєстрації
export async function register(page, username) {
  await page.goto('/');
  await authButton(page, 'Register').click();
  await page.locator('#register-username').fill(username);
  await page.locator('#register-email').fill(`${username}@example.com`);
  await page.locator('#register-password').fill(PASSWORD);
  await page.locator('#register-confirm').fill(PASSWORD);
  await authForm(page).getByRole('button', { name: 'Create account' }).click();
  await expect(page.locator('.navbar-actions .user-button')).toContainText(username);
}

// Входить через вікно входу
export async function login(page, email, password = PASSWORD) {
  await authButton(page, 'Log In').click();
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await authForm(page).getByRole('button', { name: 'Log In' }).click();
}

// Виходить з акаунта через меню користувача
export async function logout(page) {
  await page.locator('.navbar-actions .user-button').click();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(authButton(page, 'Log In')).toBeVisible();
}

// Посилання в основній навігації шапки
export function navLink(page, name) {
  return page.locator('.navbar-links').getByRole('link', { name });
}