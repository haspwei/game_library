import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
];

// Сторінка не повинна прокручуватись вбік: різниця в один піксель допускається через округлення
async function expectNoHorizontalScroll(page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

for (const viewport of VIEWPORTS) {
  test.describe(`екран ${viewport.name} ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('головна, каталог і сторінка гри вміщуються в екран', async ({ page }) => {
      const shot = (pageName) => page.screenshot({ path: `tests/e2e/screenshots/${viewport.name}-${pageName}.png` });

      await page.goto('/');
      await page.waitForLoadState('networkidle');
      await expectNoHorizontalScroll(page);
      await shot('home');

      await page.goto('/catalog');
      await expect(page.getByRole('link', { name: /Hades/ }).first()).toBeVisible();
      await expectNoHorizontalScroll(page);
      await shot('catalog');

      await page.getByRole('link', { name: /Hades/ }).first().click();
      await expect(page.getByRole('heading', { level: 1, name: 'Hades' })).toBeVisible();
      await expectNoHorizontalScroll(page);
      await shot('game');
    });

    test('навігація відповідає розміру екрана', async ({ page }) => {
      await page.goto('/');

      const menuButton = page.getByRole('button', { name: 'Open menu' });
      const catalogLink = page.locator('.navbar-links').getByRole('link', { name: 'Catalog' });

      if (viewport.width > 960) {
        await expect(catalogLink).toBeVisible();
        await expect(menuButton).toBeHidden();
      } else {
        await expect(menuButton).toBeVisible();
        await expect(catalogLink).toBeHidden();
      }
    });
  });
}