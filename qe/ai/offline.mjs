export function offlineProposal() {
  return { scenarios: [
    { id: 'S1', kind: 'happy', title: 'Search and add Aurora Backpack', expected: 'A signed-in synthetic user can search and add Aurora Backpack; cart total is $39.99.' },
    { id: 'S2', kind: 'negative', title: 'Reject invalid synthetic password', expected: 'Invalid email or password. is displayed for the invalid synthetic password.' },
    { id: 'S3', kind: 'edge', title: 'Empty cart after removing its last product', expected: 'Removing the only product leaves the cart total at $0.00.' },
  ] };
}
export function offlinePlan(proposal, variant = 'normal') {
  const open = () => ({ action: 'open', fault: variant === 'wrong-total' ? 'wrong-total' : 'none', locator: variant === 'missing-locator' ? 'renamed-search' : 'normal' });
  const login = () => ({ action: 'login', user: 'demo@example.test', password: 'DemoOnly!123' });
  const total = expected => ({ action: 'assert', target: 'cart-total', assertion: 'text', expected });
  return { tests: proposal.scenarios.map(s => ({ scenarioId: s.id, title: s.title, steps: s.kind === 'happy' ? [
    open(), login(), { action: 'search', term: 'Aurora', locator: variant === 'missing-locator' ? 'search-input' : 'search-role' },
    { action: 'assert', target: 'product', name: 'Aurora Backpack', assertion: 'visible', expected: 'visible' },
    { action: 'addProduct', name: 'Aurora Backpack' }, { action: 'openCart' }, total('$39.99'),
  ] : s.kind === 'negative' ? [
    open(), { action: 'login', user: 'demo@example.test', password: 'InvalidSynthetic!' },
    { action: 'assert', target: 'login-error', assertion: 'text', expected: 'Invalid email or password.' },
  ] : [open(), login(), { action: 'addProduct', name: 'Orbit Mug' }, { action: 'openCart' }, { action: 'removeProduct', name: 'Orbit Mug' }, total('$0.00')] })) };
}
