export const products = Object.freeze([
  Object.freeze({ id: 'aurora-backpack', name: 'Aurora Backpack', cents: 3999 }),
  Object.freeze({ id: 'orbit-mug', name: 'Orbit Mug', cents: 1250 }),
  Object.freeze({ id: 'comet-notebook', name: 'Comet Notebook', cents: 725 }),
]);

export const money = cents => `$${(cents / 100).toFixed(2)}`;
