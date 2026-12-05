import { test, expect } from '@playwright/test';
import { PASSWORD, login, logout, navLink, register, uniqueUsername } from './helpers.js';

test.describe('гість', () => {
  test('бачить каталог і шукає гру за назвою', async ({ page }) => {
    await page.goto('/catalog');
    await expect(page.getByRole('heading', { level: 1, name: 'Catalog' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Celeste/ }).first()).toBeVisible();

    await page.getByRole('searchbox', { name: 'Search games' }).fill('Hades');

    await expect(page.getByRole('link', { name: /Hades/ }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Celeste/ })).toHaveCount(0);
  });

  test('не потрапляє на сторінки авторизованих і адміністратора', async ({ page }) => {
    await page.goto('/library');
    await expect(page).toHaveURL('/');

    await page.goto('/admin/games/new');
    await expect(page).toHaveURL('/');
  });

  test('отримує помилку при неправильному паролі й лишається гостем', async ({ page }) => {
    await page.goto('/');
    await login(page, 'nobody@example.com', 'Wrong12345');

    await expect(page.locator('form.auth-form').getByRole('alert')).toBeVisible();
    await expect(page.locator('.navbar-actions .user-button')).toHaveCount(0);
  });
});

test.describe('користувач', () => {
  test('проходить шлях від реєстрації до рекомендацій і повторного входу', async ({ page }) => {
    const username = uniqueUsername();

    await test.step('реєструється', async () => {
      await register(page, username);
    });

    await test.step('знаходить гру в каталозі й відкриває її сторінку', async () => {
      await navLink(page, 'Catalog').click();
      await page.getByRole('searchbox', { name: 'Search games' }).fill('Hades');
      await page.getByRole('link', { name: /Hades/ }).first().click();

      await expect(page).toHaveURL(/\/games\/\d+/);
      await expect(page.getByRole('heading', { level: 1, name: 'Hades' })).toBeVisible();
    });

    await test.step('додає гру до бібліотеки зі статусом Playing', async () => {
      // На сторінці гри є й швидкі кнопки додавання на картках схожих ігор,
      // тому пошук обмежено рядком бібліотеки
      await page
        .locator('.library-state-row')
        .getByRole('button', { name: 'Add to library' })
        .click();

      const modal = page.locator('.tag-modal');
      await modal.locator('#library-status').selectOption('IN_PROGRESS');
      await modal.getByRole('button', { name: 'Add to library' }).click();

      await expect(page.getByRole('button', { name: 'Edit library entry' })).toBeVisible();
      await expect(page.locator('.library-status')).toHaveText('Playing');
    });

    await test.step('оцінює гру на 8 балів', async () => {
      await page.getByRole('button', { name: 'Rate 8 out of 10' }).click();
      await expect(page.locator('.rating-value')).toHaveText('8 / 10');
    });

    await test.step('бачить гру у своїй бібліотеці', async () => {
      await navLink(page, 'My library').click();

      await expect(page).toHaveURL('/library');
      await expect(page.getByLabel('Status of Hades')).toHaveValue('IN_PROGRESS');
    });

    await test.step('отримує рекомендацію схожої гри', async () => {
      await navLink(page, 'Recommendations').click();

      await expect(page.getByRole('heading', { level: 1, name: 'Recommendations' })).toBeVisible();
      await expect(page.getByRole('link', { name: /Disco Elysium/ }).first()).toBeVisible();
    });

    await test.step('виходить і входить знову', async () => {
      await logout(page);
      await login(page, `${username}@example.com`, PASSWORD);

      await expect(page.locator('.navbar-actions .user-button')).toContainText(username);
    });
  });
});