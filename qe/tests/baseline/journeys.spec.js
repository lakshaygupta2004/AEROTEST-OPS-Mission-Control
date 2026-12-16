import { test, expect, account } from '../../fixtures/test.js';

test('Full E2E journey: login, search, add selected product, verify cart', async ({ page, shop }) => {
  await shop.open();
  await shop.login(account.email, account.password);
  await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeVisible();
  await shop.search('Aurora');
  await expect(page.getByRole('article')).toHaveCount(1);
  await shop.addProduct('Aurora Backpack');
  await expect(page.getByRole('status')).toHaveText('Aurora Backpack added to cart.');
  await shop.openCart();
  await expect(page.getByRole('heading', { name: 'Aurora Backpack', exact: true })).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'Quantity for Aurora Backpack' })).toHaveValue('1');
  await expect(shop.cartTotal).toHaveText('$39.99');
});

test('Full E2E journey: multiple products, adjust quantity, remove, verify total', async ({ page, shop }) => {
  await shop.open();
  await shop.login(account.email, account.password);
  await shop.addProduct('Aurora Backpack');
  await shop.addProduct('Orbit Mug');
  await shop.addProduct('Comet Notebook');
  await shop.openCart();
  await expect(shop.cartTotal).toHaveText('$59.74');
  await shop.setQuantity('Orbit Mug', 3);
  await expect(shop.cartTotal).toHaveText('$84.74');
  await shop.removeProduct('Aurora Backpack');
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page.getByTestId('cart-orbit-mug').getByTestId('line-total')).toHaveText('$37.50');
  await expect(shop.cartTotal).toHaveText('$44.75');
});

test('Full E2E journey: recover invalid login and empty search, add product, logout', async ({ page, shop }) => {
  await shop.open();
  await shop.login(account.email, 'Incorrect');
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password.');
  await shop.login(account.email, account.password);
  await shop.search('No matching seed');
  await expect(page.getByRole('status')).toHaveText('No products found.');
  await shop.search('Comet');
  await shop.addProduct('Comet Notebook');
  await shop.openCart();
  await expect(shop.cartTotal).toHaveText('$7.25');
  await shop.logout();
  await expect(page.getByRole('button', { name: 'Cart', exact: true })).toHaveCount(0);
});
