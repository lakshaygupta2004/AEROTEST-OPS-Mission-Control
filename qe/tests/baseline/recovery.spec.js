import { test, expect, account } from '../../fixtures/test.js';

test('bounded explicit recovery: one unavailable response then one successful attempt', async ({ page, shop, baseURL }) => {
  let unavailable = 0;
  await page.route(`${baseURL}/`, route => {
    unavailable += 1;
    return route.fulfill({ status: 503, contentType: 'text/html', body: '<h1>Synthetic service temporarily unavailable</h1>' });
  }, { times: 1 });
  const response = await page.goto('/');
  expect(response.status()).toBe(503);
  await expect(page.getByRole('heading', { name: 'Synthetic service temporarily unavailable' })).toBeVisible();
  expect(unavailable).toBe(1);
  // This is the single deliberate recovery attempt, not a test-runner retry.
  await shop.open();
  await shop.login(account.email, account.password);
  await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeVisible();
  expect(unavailable).toBe(1);
});
