import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { planSchema } from './schemas.mjs';
import { checkSafe } from './safety.mjs';

const quote = value => JSON.stringify(value);
const id = name => name.toLowerCase().replaceAll(' ', '-');
function locator(step) {
  switch (step.target) {
    case 'products-heading': return `page.getByRole('heading', { name: 'Products', exact: true })`;
    case 'login-error': return `page.getByRole('alert')`;
    case 'cart-total': return `page.getByTestId('cart-total')`;
    case 'product': return `page.getByTestId(${quote('product-' + id(step.name))})`;
    case 'cart-item': return `page.getByTestId(${quote('cart-' + id(step.name))})`;
    case 'login-button': return `page.getByRole('button', { name: 'Login', exact: true })`;
    case 'search-role': return `page.getByRole('textbox', { name: 'Search products', exact: true })`;
    default: throw new Error('Unsupported assertion locator');
  }
}
function renderStep(step) {
  switch (step.action) {
    case 'open': return `await shop.open(${quote({ fault: step.fault === 'none' ? undefined : step.fault, locator: step.locator === 'normal' ? undefined : step.locator })});`;
    case 'login': return `await shop.login(${quote(step.user)}, ${quote(step.password)});`;
    case 'search': return step.locator === 'search-role' ? `await shop.search(${quote(step.term)});` : `await page.getByTestId(${quote(step.locator)}).fill(${quote(step.term)});`;
    case 'addProduct': return `await shop.addProduct(${quote(step.name)});`;
    case 'openCart': return 'await shop.openCart();';
    case 'setQuantity': return `await shop.setQuantity(${quote(step.name)}, ${step.quantity});`;
    case 'removeProduct': return `await shop.removeProduct(${quote(step.name)});`;
    case 'logout': return 'await shop.logout();';
    case 'assert': {
      const subject = locator(step);
      if (step.assertion === 'visible') return `await expect(${subject}).toBeVisible();`;
      if (step.assertion === 'hidden') return `await expect(${subject}).toBeHidden();`;
      if (step.assertion === 'text') return `await expect(${subject}).toHaveText(${quote(step.expected)});`;
      if (step.assertion === 'value') return `await expect(${subject}).toHaveValue(${quote(step.expected)});`;
      throw new Error('Unsupported assertion');
    }
    default: throw new Error('Unsupported action');
  }
}
export function validatePlan(raw, scenarioIds) {
  const plan = planSchema.parse(checkSafe(raw));
  if (scenarioIds) {
    const actual = plan.tests.map(t => t.scenarioId);
    if (actual.length !== scenarioIds.length || new Set(actual).size !== actual.length || scenarioIds.some(id => !actual.includes(id))) throw new Error('Test plan must cover each approved scenario exactly once');
  }
  return plan;
}
export function render(raw) {
  const plan = validatePlan(raw);
  const lines = ["import { test, expect } from '../../fixtures/test.js';", '', 'test.describe.configure({ retries: 0, timeout: 15000 });', ''];
  for (const [index, test] of plan.tests.entries()) {
    lines.push(`test(${quote(`${test.scenarioId}: ${test.title} [${index + 1}]`)}, async ({ page, shop }) => {`);
    for (const step of test.steps) lines.push('  ' + renderStep(step));
    lines.push('});', '');
  }
  return lines.join('\n');
}
export function validateCode(file, rawPlan) {
  const expected = render(rawPlan);
  // Exact canonical regeneration is a stronger structural whitelist than accepting arbitrary JS ASTs.
  if (fs.readFileSync(file, 'utf8') !== expected) throw new Error('Candidate code violates the canonical structural whitelist');
  const checked = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8', windowsHide: true, timeout: 10000 });
  if (checked.error || checked.status !== 0) throw new Error('Generated candidate syntax validation failed');
  return { syntax: true, structuralWhitelist: true, assertions: true, selectors: true };
}
export function exactDiff(before, after, oldName = 'approved.spec.js', newName = 'repair.spec.js') {
  const a = before.split('\n'), b = after.split('\n');
  let start = 0; while (start < a.length && start < b.length && a[start] === b[start]) start++;
  if (start === a.length && start === b.length) throw new Error('Repair produces no change');
  let endA = a.length, endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  return [`--- ${oldName}`, `+++ ${newName}`, `@@ -${start + 1},${endA - start} +${start + 1},${endB - start} @@`, ...a.slice(start, endA).map(l => '-' + l), ...b.slice(start, endB).map(l => '+' + l), ''].join('\n');
}
