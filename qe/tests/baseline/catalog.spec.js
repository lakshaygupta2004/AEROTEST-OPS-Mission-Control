import { test, expect, account } from '../../fixtures/test.js';

test.beforeEach(async ({ shop }) => {
  await shop.open();
  await shop.login(account.email, account.password);
});

test('catalog contains exactly the seeded products and USD prices', async ({ page, shop }) => {
  await expect(page.getByRole('article')).toHaveCount(3);
  for (const [name, price] of [['Aurora Backpack', '$39.99'], ['Orbit Mug', '$12.50'], ['Comet Notebook', '$7.25']]) {
    await expect(shop.product(name).getByText(price, { exact: true })).toBeVisible();
    await expect(shop.product(name).getByRole('button', { name: 'Add to cart' })).toBeEnabled();
  }
});

test('partial search returns only matching products', async ({ page, shop }) => {
  await shop.search('Back');
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(shop.product('Aurora Backpack')).toBeVisible();
});

test('search ignores case and surrounding whitespace', async ({ page, shop }) => {
  await shop.search('  oRbIt  ');
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(shop.product('Orbit Mug')).toBeVisible();
});

test('unmatched search reports an empty result set', async ({ page, shop }) => {
  await shop.search('Unseeded Product');
  await expect(page.getByRole('article')).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('No products found.');
});

test('clearing search restores all products', async ({ page, shop }) => {
  await shop.search('Comet');
  await expect(page.getByRole('article')).toHaveCount(1);
  await shop.search('');
  await expect(page.getByRole('article')).toHaveCount(3);
});

test('whitespace-only search includes every seeded product', async ({ page, shop }) => {
  await shop.search('   ');
  await expect(page.getByRole('article')).toHaveCount(3);
});

test('search text is treated as literal text rather than markup', async ({ page, shop }) => {
  await shop.search('<h2>Unseeded</h2>');
  await expect(page.getByRole('status')).toHaveText('No products found.');
  await expect(page.getByRole('heading', { name: 'Unseeded', exact: true })).toHaveCount(0);
});

test('accessible search survives the deliberately renamed test id', async ({ page, shop }) => {
  await shop.open({ locator: 'renamed-search' });
  await expect(page.getByTestId('search-input')).toHaveCount(0);
  await expect(page.getByTestId('catalog-search')).toBeVisible();
  await shop.search('Orbit');
  await expect(shop.product('Orbit Mug')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.reload();
  await expect(page.getByTestId('catalog-search')).toBeVisible();
});
