import { test, expect, account } from '../../fixtures/test.js';

test.beforeEach(async ({ shop }) => { await shop.open(); });

test('unauthenticated visitors cannot access catalog or cart controls', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Products', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cart', exact: true })).toHaveCount(0);
});

test('valid synthetic credentials open the catalog', async ({ page, shop }) => {
  await shop.login(account.email, account.password);
  await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(3);
});

test('wrong password is rejected without exposing catalog', async ({ page, shop }) => {
  await shop.login(account.email, 'NotThePassword');
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password.');
  await expect(page.getByRole('article')).toHaveCount(0);
});

test('unknown email is rejected', async ({ page, shop }) => {
  await shop.login('unknown@example.test', account.password);
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password.');
});

test('empty credentials show required-field feedback', async ({ page, shop }) => {
  await shop.login('', '');
  await expect(page.getByRole('alert')).toHaveText('Email and password are required.');
});

test('password remains case-sensitive', async ({ page, shop }) => {
  await shop.login(account.email, account.password.toLowerCase());
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password.');
});

test('logout clears authentication and cart across reload', async ({ page, shop }) => {
  await shop.login(account.email, account.password);
  await shop.addProduct('Orbit Mug');
  await shop.logout();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible();
  await shop.login(account.email, account.password);
  await shop.openCart();
  await expect(page.getByText('Your cart is empty.', { exact: true })).toBeVisible();
  await expect(shop.cartTotal).toHaveText('$0.00');
});
