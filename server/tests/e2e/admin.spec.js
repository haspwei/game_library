import { test, expect } from '@playwright/test';
import { login, navLink, register, uniqueUsername } from './helpers.js';

test.describe('керування каталогом', () => {
  test('адміністратор додає гру, і вона з\'являється в каталозі', async ({ page }) => {
    await page.goto('/');
    await login(page, 'admin@example.com');
    await expect(page.locator('.navbar-actions .user-button')).toContainText('admin');

    await navLink(page, 'Add game').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Add game' })).toBeVisible();

    await page.locator('#game-title').fill('E2E Test Game');
    await page.locator('#game-genres').fill('Action');
    await page.locator('#game-genres').press('Enter');
    await page.locator('#game-platforms').fill('PC');
    await page.locator('#game-platforms').press('Enter');
    await page.getByRole('button', { name: 'Add game' }).click();

    await expect(page).toHaveURL(/\/games\/\d+/);
    await expect(page.getByRole('heading', { level: 1, name: 'E2E Test Game' })).toBeVisible();

    await navLink(page, 'Catalog').click();
    await page.getByRole('searchbox', { name: 'Search games' }).fill('E2E Test');
    await expect(page.getByRole('link', { name: /E2E Test Game/ }).first()).toBeVisible();
  });

  test('звичайний користувач не бачить керування каталогом і не відкриє його за адресою', async ({ page }) => {
    await register(page, uniqueUsername());

    await expect(navLink(page, 'Add game')).toHaveCount(0);

    await page.goto('/admin/games/new');
    await expect(page).toHaveURL('/');
  });
});