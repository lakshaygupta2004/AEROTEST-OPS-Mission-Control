import { expect } from '@playwright/test';

export class Shop {
  constructor(page) {
    this.page = page;
    this.searchInput = page.getByRole('textbox', { name: 'Search products', exact: true });
    this.cartTotal = page.getByTestId('cart-total');
  }

  async open({ fault, locator } = {}) {
    const query = new URLSearchParams();
    if (fault) query.set('fault', fault);
    if (locator) query.set('locator', locator);
    await this.page.goto(`/${query.size ? `?${query}` : ''}`);
    await expect(this.page.getByRole('heading', { name: 'Synthetic Orbit Shop', exact: true })).toBeVisible();
  }

  async login(username, password) {
    await this.page.getByRole('textbox', { name: 'Email', exact: true }).fill(username);
    await this.page.getByLabel('Password', { exact: true }).fill(password);
    await this.page.getByRole('button', { name: 'Login', exact: true }).click();
  }

  async search(term) {
    await this.searchInput.fill(term);
  }

  product(name) {
    return this.page.getByRole('article').filter({ has: this.page.getByRole('heading', { name, exact: true }) });
  }

  async addProduct(name) {
    await this.product(name).getByRole('button', { name: 'Add to cart', exact: true }).click();
  }

  async openCart() {
    await this.page.getByRole('button', { name: 'Cart', exact: true }).click();
    await expect(this.page.getByRole('heading', { name: 'Your cart', exact: true })).toBeVisible();
  }

  async setQuantity(name, quantity) {
    const input = this.page.getByRole('spinbutton', { name: `Quantity for ${name}`, exact: true });
    await input.fill(String(quantity));
    await input.press('Tab');
  }

  async removeProduct(name) {
    await this.page.getByRole('button', { name: `Remove ${name}`, exact: true }).click();
  }

  async logout() {
    await this.page.getByRole('button', { name: 'Logout', exact: true }).click();
    await expect(this.page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible();
  }
}
