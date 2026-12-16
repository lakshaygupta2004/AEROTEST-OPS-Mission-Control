import { z } from 'zod';

export const products = ['Aurora Backpack', 'Orbit Mug', 'Comet Notebook'];
const text = z.string().trim().min(1).max(240);
const product = z.enum(products);
export const scenarioSchema = z.object({
  scenarios: z.array(z.object({ id: z.string().regex(/^S[1-9][0-9]?$/), kind: z.enum(['happy', 'negative', 'edge']), title: text, expected: text }).strict()).min(3).max(8),
}).strict().superRefine((value, ctx) => {
  if (new Set(value.scenarios.map(s => s.id)).size !== value.scenarios.length) ctx.addIssue({ code: 'custom', message: 'Scenario IDs must be unique' });
  for (const kind of ['happy', 'negative', 'edge']) if (!value.scenarios.some(s => s.kind === kind)) ctx.addIssue({ code: 'custom', message: `Missing ${kind} scenario` });
});
export const reviewerEditsSchema = z.object({ edits: z.array(z.object({ id: z.string().regex(/^S[1-9][0-9]?$/), title: text.optional(), expected: text.optional() }).strict().refine(edit => edit.title !== undefined || edit.expected !== undefined, 'An edit must change title or expected')).min(1).max(8), reason: text }).strict();

export const appCapabilities = 'Implemented app contract: login with demo@example.test / DemoOnly!123 shows the Products heading in the same app (no homepage redirect). InvalidSynthetic! shows "Invalid email or password.". Search products is a case-insensitive trimmed substring filter. Catalog has exactly Aurora Backpack $39.99, Orbit Mug $12.50, Comet Notebook $7.25. Add to cart increments quantity; allowed quantity is 1 through 10 per product, NOT 3. Maximum quantity is 10 per product; there is NO cart-full state, global cart-capacity limit, stock limit, checkout, payment, shipping, discount, registration or password reset. Removing the last item yields $0.00. Logout clears the cart and shows Login. Plan only requirements supported by these capabilities AND the supplied synthetic story intents. Do not invent product or business requirements. For an edge use unmatched search or an empty cart, not a fabricated capacity rule.';

const step = z.discriminatedUnion('action', [
  z.object({ action: z.literal('open'), fault: z.enum(['none', 'wrong-total']).default('none'), locator: z.enum(['normal', 'renamed-search']).default('normal') }).strict(),
  z.object({ action: z.literal('login'), user: z.literal('demo@example.test'), password: z.enum(['DemoOnly!123', 'InvalidSynthetic!']) }).strict(),
  z.object({ action: z.literal('search'), term: z.string().max(80), locator: z.enum(['search-role', 'search-input', 'catalog-search']).default('search-role') }).strict(),
  z.object({ action: z.literal('addProduct'), name: product }).strict(),
  z.object({ action: z.literal('openCart') }).strict(),
  z.object({ action: z.literal('setQuantity'), name: product, quantity: z.number().int().min(0).max(10) }).strict(),
  z.object({ action: z.literal('removeProduct'), name: product }).strict(),
  z.object({ action: z.literal('logout') }).strict(),
  z.object({ action: z.literal('assert'), target: z.enum(['products-heading', 'login-error', 'cart-total', 'product', 'cart-item', 'login-button', 'search-role']), name: product.optional(), assertion: z.enum(['visible', 'hidden', 'text', 'value']), expected: text }).strict(),
]);
export const planSchema = z.object({ tests: z.array(z.object({ scenarioId: z.string().regex(/^S[1-9][0-9]?$/), title: text, steps: z.array(step).min(2).max(20) }).strict()).min(1).max(8) }).strict().superRefine((value, ctx) => {
  for (const [testIndex, test] of value.tests.entries()) {
    const testPath = ['tests', testIndex, 'steps'];
    if (test.steps[0].action !== 'open') ctx.addIssue({ code: 'custom', path: [...testPath, 0], message: 'Each test must start with open' });
    if (!test.steps.some(s => s.action === 'assert')) ctx.addIssue({ code: 'custom', path: testPath, message: 'Each test needs an assertion' });
    for (const [stepIndex, s] of test.steps.entries()) {
      if (s.action !== 'assert') continue;
      const stepPath = [...testPath, stepIndex];
      if (['product', 'cart-item'].includes(s.target) !== Boolean(s.name)) ctx.addIssue({ code: 'custom', path: [...stepPath, 'name'], message: 'Product assertions require exactly one known product name' });
      if (s.assertion === 'value' && s.target !== 'search-role') ctx.addIssue({ code: 'custom', path: [...stepPath, 'target'], message: 'Value assertions only support search-role' });
      if (['visible', 'hidden'].includes(s.assertion) && s.expected !== s.assertion) ctx.addIssue({ code: 'custom', path: [...stepPath, 'expected'], message: 'Visibility expectation must be explicit visible/hidden' });
    }
  }
});
const enumField = values => ({ type: 'string', enum: values });
const boundedText = { type: 'string', minLength: 1, maxLength: 240 };
const strictObject = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const actionObject = (action, fields = {}) => strictObject({ action: enumField([action]), ...fields });
const namedTargets = ['product', 'cart-item'];
const unnamedTargets = ['products-heading', 'login-error', 'cart-total', 'login-button', 'search-role'];
const assertionVariants = ['visible', 'hidden', 'text'].flatMap(assertion => [false, true].map(named => actionObject('assert', {
  target: enumField(named ? namedTargets : unnamedTargets),
  ...(named ? { name: enumField(products) } : {}),
  assertion: enumField([assertion]),
  expected: assertion === 'text' ? boundedText : enumField([assertion]),
})));
export const candidateResponseFormat = {
  type: 'json_schema',
  json_schema: {
    name: 'synthetic_test_plan', strict: true,
    schema: strictObject({ tests: { type: 'array', minItems: 1, maxItems: 8, items: strictObject({
      scenarioId: { type: 'string', pattern: '^S[1-9][0-9]?$' }, title: boundedText,
      steps: { type: 'array', minItems: 2, maxItems: 20, items: { anyOf: [
        actionObject('open', { fault: enumField(['none', 'wrong-total']), locator: enumField(['normal', 'renamed-search']) }),
        actionObject('login', { user: enumField(['demo@example.test']), password: enumField(['DemoOnly!123', 'InvalidSynthetic!']) }),
        actionObject('search', { term: { type: 'string', maxLength: 80 }, locator: enumField(['search-role', 'search-input', 'catalog-search']) }),
        actionObject('addProduct', { name: enumField(products) }), actionObject('openCart'),
        actionObject('setQuantity', { name: enumField(products), quantity: { type: 'integer', minimum: 0, maximum: 10 } }),
        actionObject('removeProduct', { name: enumField(products) }), actionObject('logout'),
        ...assertionVariants,
        actionObject('assert', { target: enumField(['search-role']), assertion: enumField(['value']), expected: boundedText }),
      ] } },
    }) } }),
  },
};
export const candidateExamples = {
  tests: [{ scenarioId: 'S1', title: 'Example syntax only; author every approved scenario separately', steps: [
    { action: 'open', fault: 'none', locator: 'normal' },
    { action: 'login', user: 'demo@example.test', password: 'DemoOnly!123' },
    { action: 'assert', target: 'products-heading', assertion: 'visible', expected: 'visible' },
    { action: 'addProduct', name: 'Aurora Backpack' }, { action: 'openCart' },
    { action: 'assert', target: 'cart-item', name: 'Aurora Backpack', assertion: 'visible', expected: 'visible' },
    { action: 'assert', target: 'cart-total', assertion: 'text', expected: '$39.99' },
  ] }],
};

export const diagnosisSchema = z.object({ classification: z.enum(['app-defect', 'test-script', 'environment-data', 'uncertain']), confidence: z.number().min(0).max(1), evidence: z.array(z.string().min(1).max(120)).min(1).max(12), reason: text, recommendedAction: text }).strict();
export const repairSchema = z.object({ testIndex: z.number().int().min(0).max(7), stepIndex: z.number().int().min(0).max(19), from: z.literal('search-input'), to: z.literal('search-role'), evidence: z.array(z.string().min(1).max(120)).min(1).max(6), reason: text }).strict();

export const schemaInstructions = {
  proposal: 'Return {scenarios:[{id:"S1",kind:"happy|negative|edge",title:string,expected:nonempty string}]}. Include all three kinds; 3-8 unique IDs. Synthetic shop only.',
  candidate: `Return {tests:[{scenarioId:"S1",title:string,steps:[]}]}. Cover each approved scenario once. Start each with {action:"open",fault:"none|wrong-total",locator:"normal|renamed-search"}. Steps allowed: login(user:"demo@example.test",password:"DemoOnly!123|InvalidSynthetic!"), search(term:string,locator:"search-role|search-input|catalog-search"), addProduct(name), openCart(), setQuantity(name,quantity:0..10), removeProduct(name), logout(), assert(target:"products-heading|login-error|cart-total|product|cart-item|login-button|search-role",assertion:"visible|hidden|text|value",expected:nonempty string,name:only for product/cart-item). Each step is an object with action and the indicated fields, no others. CRITICAL: assertion:"visible" requires expected:"visible" literally, NEVER Products or a product name. assertion:"hidden" requires expected:"hidden" literally. To check error text, use assertion:"text", expected:"Invalid email or password.". Targets product and cart-item REQUIRE a separate name field with the exact product name; all other targets MUST OMIT name. Negative login must assert the error text and that products-heading is hidden. Cover ALL effects in each approved expected statement; do not merge or replace approved IDs. Products: Aurora Backpack 39.99, Orbit Mug 12.50, Comet Notebook 7.25. Cart total text is "$39.99" style. Login error text is "Invalid email or password.". At least one assertion per test; 2-20 steps, max8 tests. No JS, selectors, files, networking or subprocess actions.`,
  diagnosis: 'Return {classification:"app-defect|test-script|environment-data|uncertain",confidence:0..1,evidence:[exact supplied evidence IDs],reason:short string,recommendedAction:short string}. Use this root-cause taxonomy: app-defect requires observed incorrect application behavior, for example cart arithmetic contradicted by independently observed item prices/quantities. A timeout alone is NOT proof of an app defect. test-script means an obsolete or incorrect test action/locator: a failed fill targeting one test ID while its call-correlated frame snapshot shows the intended accessible textbox with another test ID is a locator mismatch in the test, not proof of broken app behavior. environment-data requires direct evidence of browser launch, connection, or synthetic data availability failure; generic timeout is insufficient. uncertain means evidence cannot distinguish these causes. Match trace errors to DOM using action.callId, action.methodEvidence, action.domEvidenceId, and DOM.relatedCallId; unrelated passing-test DOM is not evidence for a failed call. For locator mismatch cite BOTH the trace-error ID and its action.domEvidenceId. For arithmetic cite the failed assertion and independent DOM cart evidence. Multiple report/trace wrappers of the same timed-out call are one failure, not several independent app defects. Decide from supplied facts only; do not assume an injected variant or expected label. Keep reason/recommendedAction under240 characters. No modifications.',
  repair: 'Return {testIndex:integer,stepIndex:integer,from:"search-input",to:"search-role",evidence:[exact supplied IDs],reason:short string}. Only replace a failed old search testid with the observed accessible Search products textbox. Do not change data, assertions, or app. Never claim applied.',
};
