import { test, expect } from '../../fixtures/test.js';

test.describe.configure({ retries: 0, timeout: 15000 });

test("S1: Successful login with valid credentials [1]", async ({ page, shop }) => {
  await shop.open({});
  await shop.login("demo@example.test", "DemoOnly!123");
  await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeVisible();
});

test("S2: Login attempt with invalid credentials [2]", async ({ page, shop }) => {
  await shop.open({});
  await shop.login("demo@example.test", "InvalidSynthetic!");
  await expect(page.getByRole('alert')).toHaveText("Invalid email or password.");
  await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeHidden();
});

test("S4: Add product to cart [3]", async ({ page, shop }) => {
  await shop.open({});
  await shop.login("demo@example.test", "DemoOnly!123");
  await shop.addProduct("Aurora Backpack");
  await shop.openCart();
  await expect(page.getByTestId("cart-aurora-backpack")).toBeVisible();
  await expect(page.getByTestId('cart-total')).toHaveText("$39.99");
});

test("S6: Check cart arithmetic with multiple products [4]", async ({ page, shop }) => {
  await shop.open({});
  await shop.login("demo@example.test", "DemoOnly!123");
  await shop.addProduct("Aurora Backpack");
  await shop.addProduct("Orbit Mug");
  await shop.openCart();
  await expect(page.getByTestId('cart-total')).toHaveText("$52.49");
});
