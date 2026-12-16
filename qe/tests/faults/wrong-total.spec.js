import { test, expect, account } from '../../fixtures/test.js';

test('INJECTED FAILURE: wrong cart total is detected by an independent expected price', async ({ shop }) => {
  test.skip(process.env.QE_INJECT_FAILURE !== 'wrong-total', 'Requires QE_INJECT_FAILURE=wrong-total');
  await shop.open({ fault: 'wrong-total' });
  await shop.login(account.email, account.password);
  await shop.addProduct('Aurora Backpack');
  await shop.openCart();
  await expect(shop.cartTotal).toHaveText('$39.99');
});
