import { test, expect, account } from '../../fixtures/test.js';

test('INJECTED FAILURE: generated stale search test id needs accessible-role repair', async ({ page, shop }) => {
  test.skip(process.env.QE_INJECT_FAILURE !== 'stale-locator', 'Requires QE_INJECT_FAILURE=stale-locator');
  await shop.open({ locator: 'renamed-search' });
  await shop.login(account.email, account.password);
  await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeVisible();
  await page.getByTestId('search-input').fill('Orbit', { timeout: 2_000 });
  await expect(shop.product('Orbit Mug')).toBeVisible();
});
