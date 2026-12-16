import { test as base, expect } from '@playwright/test';
import { Shop } from '../pages/Shop.js';

// Playwright's built-in page/context fixtures create a fresh browser session per test.
export const test = base.extend({
  shop: async ({ page }, use) => {
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1' && ['4190', '4191'].includes(url.port)) return route.continue();
      return route.abort('blockedbyclient');
    });
    await use(new Shop(page));
  },
});

export { expect };

export const account = Object.freeze({ email: 'demo@example.test', password: 'DemoOnly!123' });
