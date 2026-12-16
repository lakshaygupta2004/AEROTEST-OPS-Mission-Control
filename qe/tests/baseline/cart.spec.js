import { test, expect, account } from '../../fixtures/test.js';

test.beforeEach(async ({ shop }) => {
  await shop.open();
  await shop.login(account.email, account.password);
});

test('each isolated session starts with an empty cart', async ({ page, shop }) => {
  await shop.openCart();
  await expect(page.getByText('Your cart is empty.', { exact: true })).toBeVisible();
  await expect(shop.cartTotal).toHaveText('$0.00');
});

test('adding the same product twice merges quantities', async ({ page, shop }) => {
  await shop.addProduct('Orbit Mug');
  await shop.addProduct('Orbit Mug');
  await shop.openCart();
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(page.getByRole('spinbutton', { name: 'Quantity for Orbit Mug' })).toHaveValue('2');
  await expect(shop.cartTotal).toHaveText('$25.00');
});

test('quantity endpoints one and ten calculate exact cent totals', async ({ shop }) => {
  await shop.addProduct('Aurora Backpack');
  await shop.openCart();
  await shop.setQuantity('Aurora Backpack', 10);
  await expect(shop.cartTotal).toHaveText('$399.90');
  await shop.setQuantity('Aurora Backpack', 1);
  await expect(shop.cartTotal).toHaveText('$39.99');
});

for (const quantity of [0, -1, 11, 1.5, '']) {
  test(`invalid quantity ${JSON.stringify(quantity)} preserves the prior total`, async ({ page, shop }) => {
    await shop.addProduct('Comet Notebook');
    await shop.openCart();
    await shop.setQuantity('Comet Notebook', quantity);
    await expect(page.getByRole('alert')).toHaveText('Quantity must be a whole number from 1 to 10.');
    await expect(shop.cartTotal).toHaveText('$7.25');
    await page.reload();
    await shop.openCart();
    await expect(page.getByRole('spinbutton', { name: 'Quantity for Comet Notebook' })).toHaveValue('1');
  });
}

test('adding beyond ten is rejected without changing the cart', async ({ page, shop }) => {
  for (let count = 0; count < 10; count += 1) await shop.addProduct('Orbit Mug');
  await shop.addProduct('Orbit Mug');
  await expect(page.getByRole('alert')).toHaveText('Maximum quantity is 10 per product.');
  await shop.openCart();
  await expect(page.getByRole('spinbutton', { name: 'Quantity for Orbit Mug' })).toHaveValue('10');
  await expect(shop.cartTotal).toHaveText('$125.00');
});

test('removing the final item resets the total and empty state', async ({ page, shop }) => {
  await shop.addProduct('Aurora Backpack');
  await shop.openCart();
  await shop.removeProduct('Aurora Backpack');
  await expect(page.getByRole('article')).toHaveCount(0);
  await expect(page.getByText('Your cart is empty.', { exact: true })).toBeVisible();
  await expect(shop.cartTotal).toHaveText('$0.00');
});

test('cart and authentication survive a reload within this session', async ({ page, shop }) => {
  await shop.addProduct('Comet Notebook');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeVisible();
  await shop.openCart();
  await expect(page.getByRole('spinbutton', { name: 'Quantity for Comet Notebook' })).toHaveValue('1');
  await expect(shop.cartTotal).toHaveText('$7.25');
});

test('separate browser contexts cannot share login, cart, or fault flags', async ({ browser, baseURL, shop }) => {
  await shop.open({ fault: 'wrong-total', locator: 'renamed-search' });
  await shop.addProduct('Orbit Mug');
  const isolated = await browser.newContext({ baseURL });
  try {
    const otherPage = await isolated.newPage();
    await otherPage.goto('/');
    await expect(otherPage.getByRole('heading', { name: 'Login', exact: true })).toBeVisible();
    expect(await otherPage.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }))).toEqual({ local: 0, session: 0 });
  } finally {
    await isolated.close();
  }
});
